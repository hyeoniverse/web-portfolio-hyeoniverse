import { NextResponse } from "next/server";
import { currentSourceLang } from "@/lib/api/sourceTranslate";
import { jsonError, jsonServerError } from "@/lib/api/response";
import { revalidatePath } from "next/cache";
import { titleTooLong, POST_TITLE_MAX } from "@/lib/postConstants";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensurePostCategory } from "@/lib/api/validateCategory";
import { replaceRelatedWorks } from "@/lib/api/relatedWorks";
import { requirePostAccess, policyBlocked } from "@/lib/api/requirePostAccess";
import { getPopularPostIds } from "@/lib/popularity";
import { fetchAutoCoverImage, extractKeywordsFromPost, shouldAutoAssignCover } from "@/lib/autoCoverImage";
import { POST_COLUMNS, staleAutoTranslationPatch } from "@/lib/api/autoTranslationMark";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/* 발행/수정/삭제 후 공개 페이지 캐시를 즉시 무효화 — page 의 revalidate=60(ISR) 을 기다리지 않고 바로 반영.
   목록(/posts)·홈(/)·해당 상세(/posts/[slug])·태그 페이지 전체를 revalidate. 태그 페이지는 미리 그려 캐시한다(#913) —
   어느 태그가 바뀌었는지(이전 태그 포함) 따지지 않고 태그 경로 전체를 다시 그리게 한다. */
function revalidatePublicPosts(slug?: string | null) {
  revalidatePath("/posts");
  revalidatePath("/");
  if (slug) revalidatePath(`/posts/${slug}`);
  revalidatePath("/posts/tags/[tag]", "page");
}

// GET /api/posts/[id] — 단일 포스트 (admin 전용 — 비공개/휴지통 포함 raw 조회).
// 공개 페이지는 slug 기반(getPostBySlug)으로 조회. id 기반 직접 접근은 admin preview/editor 에서만 사용.
export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  /* 조회 범위는 posts_admin_select 정책이 정하고, 그 조건은 편집 권한과 같은 can_edit_post 다.
     그래서 접근 확인도 같은 규칙으로 한다 — 없는 글은 404, 권한이 없는 글은 403 이 된다.
     (세션 클라이언트로만 판정하면 둘 다 0행이라 있는 글에도 "없음" 이라고 답하게 된다) */
  const { supabase, error: accessError } = await requirePostAccess("posts", id);
  if (accessError) return accessError;

  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) return policyBlocked();

  return NextResponse.json(data);
}

// PATCH /api/posts/[id] — 포스트 수정 (admin only)
export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  /* 인증만으로는 부족하다 — author(레벨 1)는 자기 글만 고칠 수 있어야 한다.
     여기서 받은 세션 클라이언트로 이어서 쓰므로 실제 UPDATE 도 정책의 검사를 받는다. */
  const { supabase, error: accessError } = await requirePostAccess("posts", id);
  if (accessError) return accessError;

  const body = await request.json();

  // 제목 길이 제한 (UI·DB 와 동일 상한)
  if (titleTooLong(body.title) || titleTooLong(body.title_en)) {
    return jsonError(`title exceeds ${POST_TITLE_MAX} characters`, 400, { code: "POST_TITLE_TOO_LONG", params: { max: POST_TITLE_MAX } });
  }

  // 낙관적 동시성 제어 — 에디터가 로드 시점 version 을 baseVersion 으로 보냄. 컬럼이 아니므로 분리.
  const baseVersion = typeof body.baseVersion === "number" ? body.baseVersion : null;
  delete body.baseVersion;
  // 연관 작업물은 posts 의 칸이 아니라 관계 테이블에 있다 — 글을 고친 뒤 따로 바꾼다
  const relatedWorkIds = body.related_work_ids;
  delete body.related_work_ids;
  const saveRelatedWorks = async () => {
    if (!Array.isArray(relatedWorkIds)) return;
    const { error } = await replaceRelatedWorks(supabase, id, relatedWorkIds);
    if (error) console.error("[api] PATCH /api/posts/[id] related works:", error.message); // 글은 저장됐다
  };

  // 카테고리 직접 입력 시 자동 등록 (기존 목록에 없으면)
  // 저장값으로 정규화 — 같은 이름이 다른 대분류에도 있으면 "대분류/소분류" 경로가 된다
  if (body.category) {
    body.category = await ensurePostCategory(body.category as string);
  }

  /* 발행 자동 cover 배정: 비공개 → 공개로 **처음 바뀔 때만**, cover_image 가 비어 있으면
     키워드 기반으로 Unsplash/Pexels 검색해서 cover_image 자동 채움.
     예전엔 이미 공개된 글도 커버가 비면 저장할 때마다 다시 채워, 커버를 지우고 저장해도 새 사진이 계속 들어왔다.
     공개된 글에서 비운 커버는 사용자가 고른 상태로 둔다(공유 카드는 제목 카드가 대신한다). */
  if (body.published === true) {
    const { data: cur } = await supabase
      .from("posts")
      .select("cover_image, tags, category, title, title_en, published")
      .eq("id", id)
      .maybeSingle();

    if (shouldAutoAssignCover({ incomingCover: body.cover_image, current: cur })) {
      try {
        const merged = {
          tags: (body.tags as string[]) ?? cur?.tags ?? [],
          category: (body.category as string) ?? cur?.category ?? "",
          title: (body.title as string) ?? cur?.title ?? "",
          title_en: (body.title_en as string) ?? cur?.title_en ?? "",
        };
        const kws = extractKeywordsFromPost(merged);
        const url = await fetchAutoCoverImage({ keywords: kws });
        if (url) body.cover_image = url;
      } catch { /* graceful — 자동 배정 실패는 발행 자체를 막지 않음 */ }
    }
  }

  /* 원문이 바뀌었으면 자동 번역해 둔 반대 언어 칸을 비운다 — 다음 방문 때 새 원문으로 다시 번역된다 */
  /* 원문 칸을 고쳐 저장하면 그 글의 원문 언어는 지금 기본 언어다(#1425) */
  if (POST_COLUMNS.ko.some((c) => c in body)) {
    const sourceLang = await currentSourceLang();
    if (sourceLang) body.source_lang = sourceLang;
  }
  if ([...POST_COLUMNS.ko, ...POST_COLUMNS.en].some((c) => c in body)) {
    const { data: cur } = await createAdminClient().from("posts").select("*").eq("id", id).maybeSingle();
    Object.assign(body, staleAutoTranslationPatch(cur, body, POST_COLUMNS));
  }

  // baseVersion 이 있으면 조건부 갱신(버전 일치할 때만) + version 증가.
  if (baseVersion !== null) {
    const { data, error } = await supabase
      .from("posts")
      // updated_at 명시 갱신 — 자동저장 복원이 "마지막 저장보다 새 draft 만" 되돌리도록 신뢰 가능한 저장시각 필요.
      .update({ ...body, version: baseVersion + 1, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("version", baseVersion)
      .select()
      .single();

    if (error) {
      // 0행 갱신(PGRST116) = 없거나 version 불일치. 현재 version 확인해 충돌/404 구분.
      if (error.code === "PGRST116") {
        const { data: cur } = await supabase.from("posts").select("version").eq("id", id).maybeSingle();
        if (cur) {
          return NextResponse.json({ error: "version_conflict", currentVersion: cur.version }, { status: 409 });
        }
        return policyBlocked();   // 존재·권한은 requirePostAccess 가 확인했다
      }
      return jsonServerError(error, "PATCH /api/posts/[id]");
    }
    await saveRelatedWorks();
    revalidatePublicPosts(data?.slug);
    return NextResponse.json(data);
  }

  const { data, error } = await supabase
    .from("posts")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    // 0행 갱신 = 정책이 막은 것이다. 존재와 권한은 requirePostAccess 가 이미 확인했다.
    if (error.code === "PGRST116") return policyBlocked();
    return jsonServerError(error, "PATCH /api/posts/[id]");
  }

  await saveRelatedWorks();
  revalidatePublicPosts(data?.slug);
  return NextResponse.json(data);
}

// DELETE /api/posts/[id] — 휴지통으로 이동 (소프트 삭제, admin only)
// 인기글 (score top 5 — lib/popularity) 은 90일, 일반은 30일 후 자동 영구삭제
export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const { supabase, error: accessError } = await requirePostAccess("posts", id);
  if (accessError) return accessError;

  /* 인기글 판정은 사이트 전체를 훑는 계산이라 요청자 시야로 좁히면 안 된다 —
     저자 세션으로 읽으면 자기 글만 집계돼 보존 기간이 달라진다. 여기만 service_role 을 쓴다. */
  const popularIds = await getPopularPostIds(createAdminClient(), 5);
  const isPopular = popularIds.has(id);
  const retentionDays = isPopular ? 90 : 30;
  const purgeAfter = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase
    .from("posts")
    .update({
      deleted_at: new Date().toISOString(),
      purge_after: purgeAfter,
      published: false,
    })
    .eq("id", id);

  if (error) {
    return jsonServerError(error, "DELETE /api/posts/[id]");
  }

  revalidatePublicPosts();
  return NextResponse.json({ success: true, retentionDays });
}

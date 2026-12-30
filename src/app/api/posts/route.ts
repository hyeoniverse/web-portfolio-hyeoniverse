import { NextResponse } from "next/server";
import { currentSourceLang } from "@/lib/api/sourceTranslate";
import { jsonError, jsonServerError } from "@/lib/api/response";
import { QUERY_PARAM } from "@/constants";
import { revalidatePath } from "next/cache";
import { titleTooLong, POST_TITLE_MAX } from "@/lib/postConstants";
import { createClient } from "@/lib/supabase/server";
import { ensurePostCategory, expandPostCategoryFilters } from "@/lib/api/validateCategory";
import { requireAuth } from "@/lib/api/requireAuth";
import { replaceRelatedWorks } from "@/lib/api/relatedWorks";
import { applySearchQuery } from "@/lib/api/applySearchQuery";
import { ADMIN_LIST_COLS } from "@/lib/api/adminPostList";
import { fetchPublishCounts } from "@/lib/api/publishCounts";
import type { SyntaxMode } from "@/lib/searchQuery";
import type { PostFormData } from "@/types/post";
import { mulberry32 } from "@/utils/seededRandom";

// GET /api/posts — 목록 조회
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get(QUERY_PARAM.page) ?? "1");
  const limit = parseInt(searchParams.get(QUERY_PARAM.limit) ?? "12");
  const tag = searchParams.get(QUERY_PARAM.tag);
  // 다중 태그 CSV — tags=a,b,c → 모두 포함된 게시물만 (교집합)
  const tagsParam = searchParams.get("tags");
  const category = searchParams.get(QUERY_PARAM.category);
  const search = searchParams.get("search");
  const searchType = searchParams.get("searchType") ?? "title"; // title | all
  const slug = searchParams.get("slug");
  const showAll = searchParams.get("all") === "true"; // admin용
  const showTrash = searchParams.get("trash") === "true"; // 휴지통

  /* 비공개 / 휴지통 조회도 세션 클라이언트로 한다. 무엇이 보이는지는 posts_admin_select
     정책이 정한다 — owner/admin 은 전부, 저자는 자기 글. 예전에는 여기서 service_role 로
     RLS 를 우회하고 "인증만 통과하면 전부" 였다(?all=true 노출 사고의 형태). */
  let supabase = await createClient();
  if (showAll || showTrash) {
    const auth = await requireAuth();
    if (auth.error) return auth.error;
    supabase = auth.supabase;
  }

  /* 관리 목록 제목에 쓰는 전체 · 발행 개수. all=true 를 쓰는 다른 화면은 필요 없으므로 달라고 할 때만 센다.
     목록 조회와 나란히 돌도록 여기서 시작하고 응답을 만들 때 기다린다 */
  const countsPromise = showAll && searchParams.get("counts") === "true"
    ? fetchPublishCounts(supabase, "posts")
    : undefined;

  const sort = searchParams.get(QUERY_PARAM.sort) ?? "newest";
  // popular 정렬의 역방향 지원 — sortDir=asc 면 score 작은 순(비인기순)
  const sortDir = searchParams.get("sortDir") === "asc" ? "asc" : "desc";

  // 다중 태그 — tags=a,b,c → overlaps 로 하나라도 포함 매치 (PG &&, 합집합/OR)
  const tagList = tagsParam
    ? tagsParam.split(",").map((t) => t.trim()).filter(Boolean)
    : tag
      ? [tag]
      : [];
  // 다중 카테고리 (OR/합집합) — category=a,b,c → 각 확장값(부모→자식 포함) union 후 .in
  const categoryList = category
    ? category.split(",").map((c) => c.trim()).filter(Boolean)
    : [];
  const expandedCategoryValues = categoryList.length > 0
    ? await expandPostCategoryFilters(categoryList)
    : [];
  const pinned = searchParams.get("pinned");
  const seriesId = searchParams.get("series_id");
  const author = searchParams.get("author"); // author id — author_ids 배열에 포함된 게시물만
  // 날짜 — YYYY-MM-DD 하루(한국 시간 0시~다음 날 0시). 형식이 틀리면 무시한다
  const dateParam = searchParams.get(QUERY_PARAM.date);
  const dateRange = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && !Number.isNaN(Date.parse(`${dateParam}T00:00:00+09:00`))
    ? {
        from: new Date(`${dateParam}T00:00:00+09:00`).toISOString(),
        to: new Date(Date.parse(`${dateParam}T00:00:00+09:00`) + 86_400_000).toISOString(),
      }
    : null;

  // 필터 술어를 한 곳에 모아 page 쿼리와 facet 집계 쿼리가 동일 조건을 공유.
  // (PostgREST 빌더는 mutable 이라 clone 불가 → 새 빌더마다 적용)
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const applyFilters = (q: any): any => {
    if (showTrash) q = q.not("deleted_at", "is", null);
    else if (!showAll) q = q.eq("published", true).is("deleted_at", null);
    else q = q.is("deleted_at", null);

    if (tagList.length > 0) q = q.overlaps("tags", tagList);
    if (expandedCategoryValues.length > 0) q = q.in("category", expandedCategoryValues);
    if (slug) q = q.eq("slug", slug);
    if (pinned === "true") q = q.eq("is_pinned", true);
    else if (pinned === "false") q = q.eq("is_pinned", false);
    if (seriesId) q = q.eq("series_id", seriesId);
    if (author) q = q.contains("author_ids", [author]); // PG 배열 포함(cs) — author_ids 에 이 저자 포함
    if (dateRange) q = q.gte("created_at", dateRange.from).lt("created_at", dateRange.to);
    if (search) {
      const mode = (searchParams.get("syntaxMode") === "regex" ? "regex" : "prefix") as SyntaxMode;
      const columns = searchType === "all"
        ? ["title", "title_en", "content", "content_en"]
        : searchType === "content"
          ? ["content", "content_en"]
          : ["title", "title_en"];
      q = applySearchQuery(q, { search, mode, columns });
    }
    return q;
  };
  /* eslint-enable @typescript-eslint/no-explicit-any */

  // 현재 필터에 매칭되는 "전체" 글(페이지 아님)의 태그 빈도 — faceted 사이드바 태그용
  const computeTagFacet = (
    rows: Array<{ tags?: string[] | null }>,
  ): Array<{ tag: string; count: number }> => {
    const m = new Map<string, number>();
    for (const r of rows) for (const t of r.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1);
    return Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }));
  };

  /* admin 목록(메인·휴지통)은 제목·메타만 쓰고 본문을 렌더하지 않는다 — content/content_en(글당 수십 KB)을 뺀다.
     공개는 읽기 시간 계산에 content 가 필요하므로(usePostCard) * 를 유지한다.
     휴지통의 본문 검색은 이 경로에 search·searchType 을 붙여 서버가 거른다(아래 applyFilters 는 select 와
     상관없이 content 로 거른다). 미리보기는 id 로 한 편을 따로 불러온다.
     content 둘만 빼고 나머지 컬럼은 전부 명시해 admin 이 필드를 잃지 않게 한다. */
  const listCols = (showAll || showTrash) ? ADMIN_LIST_COLS : "*";
  const listSelect = `${listCols}, series:series_id(title, title_en)`;

  let query = applyFilters(
    supabase.from("posts").select(listSelect, { count: "exact" }),
  );

  // 시리즈 필터링 시에는 series_order ASC 우선 (시리즈 안의 순서대로 보이도록)
  // — 동률은 사용자가 선택한 sort 로 폴백
  if (seriesId) {
    query = query.order("series_order", { ascending: true, nullsFirst: false });
  }

  if (sort === "oldest") {
    query = query.order("created_at", { ascending: true });
  } else if (sort === "title") {
    query = query.order("title", { ascending: sortDir !== "desc" });
  } else if (sort === "author") {
    // 저자별 — author_ids 배열을 요소순으로 정렬(같은 저자끼리 묶임). 동률은 최신순 tie-break.
    query = query
      .order("author_ids", { ascending: sortDir !== "desc", nullsFirst: false })
      .order("created_at", { ascending: false });
  } else if (sort === "random") {
    // random — 서버에서 정렬은 created_at desc 로 뽑고 JS 가 시드 기반으로 셔플
    query = query.order("created_at", { ascending: false });
  } else if (sort === "views") {
    query = query
      .order("view_count", { ascending: sortDir === "asc" })
      .order("created_at", { ascending: false });
  } else if (sort === "likes") {
    // tied like_count 인 post 들이 매 응답마다 다른 순서 → 페이징 시 중복/누락 가능 → created_at 으로 stable tie-break
    query = query
      .order("like_count", { ascending: sortDir === "asc" })
      .order("created_at", { ascending: false });
  } else if (sort !== "popular" && sort !== "comments") {
    query = query.order("created_at", { ascending: false });
  }

  // popular / comments: 둘 다 comments(count) join 후 JS 정렬
  // — 시리즈 필터링 중엔 series_order 가 이미 우선 적용 (위에서 처리)
  if ((sort === "popular" || sort === "comments") && !seriesId) {
    const selectWithComments = (query as unknown as { select: (cols: string, opts: { count: "exact" }) => unknown })
      .select(`${listCols}, series:series_id(title, title_en), comments(count)`, { count: "exact" });
    const { data: rawData, count: totalCount, error: popError } = (await selectWithComments) as {
      data: Array<Record<string, unknown> & { view_count: number; like_count: number; comments?: Array<{ count: number }> }> | null;
      count: number | null;
      error: { message: string } | null;
    };

    if (popError) {
      return jsonServerError(popError, "GET /api/posts");
    }

    const scored = (rawData ?? []).map((p) => {
      const commentCount = Array.isArray(p.comments) ? (p.comments[0]?.count ?? 0) : 0;
      const score = sort === "comments"
        ? commentCount
        : p.view_count + p.like_count * 3 + commentCount * 5;
      return { ...p, _score: score, comments: undefined };
    });
    scored.sort((a, b) => sortDir === "asc" ? a._score - b._score : b._score - a._score);

    const from = (page - 1) * limit;
    const paged = scored.slice(from, from + limit).map(({ _score, ...rest }) => rest);

    return NextResponse.json({
      posts: paged,
      total: totalCount ?? 0,
      page,
      totalPages: Math.ceil((totalCount ?? 0) / limit),
      facets: computeTagFacet((rawData ?? []) as Array<{ tags?: string[] | null }>),
      counts: await countsPromise,
    });
  }

  // random 정렬 — 전체 fetch 후 seed 기반 셔플 + 페이지 슬라이스
  if (sort === "random") {
    const { data: rawData, count: totalCount, error: rndError } = await query;
    if (rndError) {
      return jsonServerError(rndError, "GET /api/posts");
    }
    const seedStr = searchParams.get("seed") ?? "0";
    const seed = parseInt(seedStr, 10) || 1;
    const all = (rawData ?? []) as unknown[];
    // 시드 셔플 — 같은 seed 로 다시 부르면 같은 순서가 나온다(페이지네이션 일관성).
    const rand = mulberry32(seed);
    const shuffled = [...all];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const fromR = (page - 1) * limit;
    return NextResponse.json({
      posts: shuffled.slice(fromR, fromR + limit),
      total: totalCount ?? all.length,
      page,
      totalPages: Math.ceil((totalCount ?? all.length) / limit),
      facets: computeTagFacet((rawData ?? []) as Array<{ tags?: string[] | null }>),
      counts: await countsPromise,
    });
  }

  const from = (page - 1) * limit;
  query = query.range(from, from + limit - 1);

  const { data, count, error } = await query;

  if (error) {
    return jsonServerError(error, "GET /api/posts");
  }

  // faceted 사이드바 태그 — 공개 목록에서만, 같은 필터로 tags 만 집계(range 없이 전체 매칭셋)
  let facets: Array<{ tag: string; count: number }> = [];
  if (!showAll && !showTrash) {
    const { data: facetRows } = await applyFilters(supabase.from("posts").select("tags"));
    facets = computeTagFacet((facetRows ?? []) as Array<{ tags?: string[] | null }>);
  }

  const res = NextResponse.json({
    posts: data,
    total: count ?? 0,
    page,
    totalPages: Math.ceil((count ?? 0) / limit),
    facets,
    counts: await countsPromise,
  });
  // 공개 목록은 짧은 TTL + stale-while-revalidate
  if (!showAll && !showTrash) {
    res.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  }
  return res;
}

// POST /api/posts — 새 포스트 생성 (admin only)
export async function POST(request: Request) {
  const { supabase, error: authError } = await requireAuth();
  if (authError) return authError;

  /* 연관 작업물은 posts 의 칸이 아니라 관계 테이블에 있다. 편집기는 떠나면서 요청을 하나만 보낼 수 있어 글과 함께 싣는다 */
  const { related_work_ids: relatedWorkIds, ...body }: PostFormData & { id?: string } = await request.json();

  // 초안(draft)은 제목·슬러그 같은 필수값이 없어도 저장되도록 임의 기본값을 채운다.
  const isDraft = body.published === false;
  const titleWasEmpty = !(body.title ?? "").trim();
  if (isDraft && titleWasEmpty) body.title = "제목 없음";

  // slug 자동 생성 (제목 기반)
  if (!body.slug) {
    body.slug = (body.title ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]+/g, "-")
      .replace(/^-|-$/g, "");
  }
  // 무제목 초안(제목을 기본값으로 채웠거나 slug 가 비면) — 여러 초안이 slug 충돌하지 않도록 유니크 placeholder
  if (isDraft && (titleWasEmpty || !body.slug)) {
    body.slug = `untitled-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }

  // 카테고리 직접 입력 시 자동 등록 (기존 목록에 없으면)
  // 저장값으로 정규화 — 같은 이름이 다른 대분류에도 있으면 "대분류/소분류" 경로가 된다
  if (body.category) {
    body.category = await ensurePostCategory(body.category as string);
  }

  // 제목 길이 제한 (UI·DB 와 동일 상한)
  if (titleTooLong(body.title) || titleTooLong(body.title_en)) {
    return jsonError(`title exceeds ${POST_TITLE_MAX} characters`, 400, { code: "POST_TITLE_TOO_LONG", params: { max: POST_TITLE_MAX } });
  }

  /* 생성도 세션 클라이언트로 — posts_admin_insert(is_member) 를 통과해야 들어간다. */
  /* 원문 칸(ko)이 어느 언어로 쓰였는지(#1425) — 지금 기본 언어 */
  const sourceLang = await currentSourceLang();
  if (sourceLang) body.source_lang = sourceLang;
  const { data, error } = await supabase.from("posts").insert(body).select().single();

  if (error) {
    /* 편집기는 새 글의 id 를 정해 보낸다. 그 id 가 이미 있으면 다른 탭이 같은 초안을 먼저 저장한 것이라 저장 충돌로 답한다 */
    if (error.code === "23505" && body.id) {
      const { data: existing } = await supabase.from("posts").select("version").eq("id", body.id).maybeSingle();
      if (existing) return NextResponse.json({ error: "version_conflict", currentVersion: existing.version }, { status: 409 });
    }
    return jsonServerError(error, "POST /api/posts");
  }

  if (relatedWorkIds?.length) {
    const { error: relatedError } = await replaceRelatedWorks(supabase, data.id, relatedWorkIds);
    if (relatedError) console.error("[api] POST /api/posts related works:", relatedError.message); // 글은 저장됐다
  }

  // 발행 상태로 생성되면 공개 목록/홈 캐시 즉시 무효화
  if (data?.published) {
    revalidatePath("/posts");
    revalidatePath("/");
    if (data.slug) revalidatePath(`/posts/${data.slug}`);
    revalidatePath("/posts/tags/[tag]", "page");
  }

  return NextResponse.json(data, { status: 201 });
}

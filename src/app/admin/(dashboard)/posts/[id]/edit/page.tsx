"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import PostEditor from "@/components/posts/PostEditor";
import AdminNotFound from "@/components/admin/AdminNotFound";
import { SkeletonBlock, SkeletonLine } from "@/components/ui/Skeleton";
import { adminEditorStyles as es } from "@/components/admin/AdminEditorShell";
import EditorSkeleton from "@/components/admin/AdminEditorShell/EditorSkeleton";
import { useLenis } from "@/providers/LenisProvider";
import type { Post } from "@/types/post";
import { useLanguage } from "@/providers/LanguageProvider";
import { errorText } from "@/lib/apiError";
import { useSiteConfig } from "@/providers/SiteConfigProvider";
import { ensureSourceLang } from "@/lib/sourceTranslateClient";

/* 실패 응답 본문은 그대로 두고 그릴 때 화면 언어 문구로 바꾼다 — 효과 안에서 번역하면 번역 함수가 바뀔 때마다 다시 불러와야 한다 */
type LoadFailure = { status: number; body: unknown };

export default function EditPostPage() {
  const { t } = useLanguage();
  const params = useParams();
  const id = params.id as string;
  const [post, setPost] = useState<Post | null>(null);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const { setInfinite } = useLenis();
  const defaultLanguage = useSiteConfig().metadata.defaultLanguage;

  useEffect(() => {
    setInfinite(false);
  }, [setInfinite]);

  useEffect(() => {
    /* 응답 코드를 구분해야 한다. 예전에는 본문만 보고 id 가 없으면 전부 "찾을 수 없습니다" 로
       그렸는데, 권한이 없어 403 이 온 경우까지 없는 글처럼 보였다. */
    (async () => {
      try {
        const load = () => fetch(`/api/posts/${id}`).then(async (r) => ({ res: r, body: await r.json().catch(() => ({})) }));
        let { res, body } = await load();
        /* 원문 칸이 지금 기본 언어가 아니면 이 글만 번역해 덮어쓰고 다시 불러온다(#1425) */
        if (res.ok && body?.id && await ensureSourceLang("post", body as Post, defaultLanguage, t)) ({ res, body } = await load());
        if (!res.ok || !body?.id) {
          setFailure({ status: res.status, body });
        } else {
          setPost(body as Post);
        }
      } catch {
        setFailure({ status: 0, body: null });
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 글을 처음 불러올 때와 다시 시도할 때만(언어 · 문구가 바뀌어도 다시 부르지 않는다)
  }, [id, attempt]);

  if (loading) return <PostEditorSkeleton />;

  if (!post || !post.id) {
    const denied = failure?.status === 403;
    /* 연결이 끊겼거나 서버가 실패했다 — 글이 없는 것이 아니니 다시 불러올 수 있게 한다 */
    if (failure && (failure.status === 0 || failure.status >= 500)) {
      return (
        <AdminNotFound
          variant="error"
          title={t("admin.posts.editor.loadFailedTitle")}
          onRetry={() => { setLoading(true); setFailure(null); setAttempt((n) => n + 1); }}
          backHref="/admin/posts"
          backLabel={t("admin.posts.editor.backToList")}
        />
      );
    }
    return (
      <AdminNotFound
        variant={denied ? "denied" : "notFound"}
        title={denied ? t("admin.posts.editor.deniedTitle") : t("admin.posts.editor.notFoundTitle")}
        description={errorText(failure?.body, t, "") || undefined}
        backHref="/admin/posts"
        backLabel={t("admin.posts.editor.backToList")}
      />
    );
  }

  return <PostEditor post={post} />;
}

/* 본문 자리 — 도구 막대 두 줄과 글 몇 줄 */
function PostEditorSkeleton() {
  return (
    <EditorSkeleton>
      <div className={es.head}>
        <SkeletonBlock height={64} />
        <SkeletonLine width="60%" />
        <SkeletonLine width="90%" />
        <SkeletonLine width="75%" />
        <SkeletonLine width="85%" />
      </div>
    </EditorSkeleton>
  );
}

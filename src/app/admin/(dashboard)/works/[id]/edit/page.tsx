"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import WorkEditor from "@/components/works/WorkEditor";
import AdminNotFound from "@/components/admin/AdminNotFound";
import { SkeletonBlock, SkeletonLine } from "@/components/ui/Skeleton";
import { adminEditorStyles as es } from "@/components/admin/AdminEditorShell";
import EditorSkeleton from "@/components/admin/AdminEditorShell/EditorSkeleton";
import { useLenis } from "@/providers/LenisProvider";
import type { Work } from "@/types/work";
import wStyles from "@/components/works/WorkEditor.module.css";
import { useLanguage } from "@/providers/LanguageProvider";
import { errorText } from "@/lib/apiError";
import { useSiteConfig } from "@/providers/SiteConfigProvider";
import { ensureSourceLang } from "@/lib/sourceTranslateClient";

/* 부제목 · 역할과 첫 장면 · 섹션 자리 */
function WorkEditorSkeleton() {
  return (
    <EditorSkeleton titleLabel>
      <div className={es.row}>
        <SkeletonBlock height={60} />
        <SkeletonBlock height={60} />
      </div>
      <div className={wStyles.section}>
        <SkeletonLine width={80} />
        <SkeletonBlock width={96} height={72} />
        <SkeletonLine width={80} />
        <SkeletonBlock height={104} />
      </div>
    </EditorSkeleton>
  );
}

/* 실패 응답 본문은 그대로 두고 그릴 때 화면 언어 문구로 바꾼다 — 효과 안에서 번역하면 번역 함수가 바뀔 때마다 다시 불러와야 한다 */
type LoadFailure = { status: number; body: unknown };

export default function EditWorkPage() {
  const { t } = useLanguage();
  const params = useParams();
  const [work, setWork] = useState<Work | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  const { setInfinite } = useLenis();
  const defaultLanguage = useSiteConfig().metadata.defaultLanguage;

  useEffect(() => {
    setInfinite(false);
  }, [setInfinite]);

  useEffect(() => {
    /* 응답 코드를 구분한다 — 권한이 없어 403 이 온 경우를 "없는 작품" 으로 그리면 안 된다. */
    (async () => {
      try {
        const load = () => fetch(`/api/works/${params.id}`).then(async (r) => ({ res: r, body: await r.json().catch(() => ({})) }));
        let { res, body } = await load();
        /* 원문 칸이 지금 기본 언어가 아니면 이 작업물만 번역해 덮어쓰고 다시 불러온다(#1425) */
        if (res.ok && body?.id && await ensureSourceLang("work", body as Work, defaultLanguage, t)) ({ res, body } = await load());
        if (!res.ok || !body?.id) {
          setFailure({ status: res.status, body });
        } else {
          setWork(body as Work);
        }
      } catch {
        setFailure({ status: 0, body: null });
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 작업물을 처음 불러올 때와 다시 시도할 때만
  }, [params.id, attempt]);

  if (loading) {
    return <WorkEditorSkeleton />;
  }

  if (failure || !work) {
    const denied = failure?.status === 403;
    /* 연결이 끊겼거나 서버가 실패했다 — 작업물이 없는 것이 아니니 다시 불러올 수 있게 한다 */
    if (failure && (failure.status === 0 || failure.status >= 500)) {
      return (
        <AdminNotFound
          variant="error"
          title={t("admin.works.editor.loadFailedTitle")}
          onRetry={() => { setLoading(true); setFailure(null); setAttempt((n) => n + 1); }}
          backHref="/admin/works"
          backLabel={t("admin.works.editor.backToList")}
        />
      );
    }
    return (
      <AdminNotFound
        variant={denied ? "denied" : "notFound"}
        title={denied ? t("admin.works.editor.deniedTitle") : t("admin.works.editor.notFoundTitle")}
        description={errorText(failure?.body, t, "") || undefined}
        backHref="/admin/works"
        backLabel={t("admin.works.editor.backToList")}
      />
    );
  }

  return <WorkEditor work={work} />;
}

"use client";

import { blogHref } from "@/lib/siteHosts";
import { authoringLangOf } from "@/lib/siteLanguage";
import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useSyncRef } from "@/hooks/useSyncRef";
import { useNewDraftId } from "@/hooks/useNewDraftId";
import { useNewPostLeaveSave } from "@/hooks/useNewPostLeaveSave";
import { useShallowStable } from "@/hooks/useShallowStable";
import { useFocusOnceWhenReady } from "@/hooks/useFocusOnceWhenReady";
import type { UploadResponse } from "@/types";
import { PREVIEW_KEY } from "@/constants";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ExternalLink, AlertTriangle, FilePlus } from "@/components/icons";
import { mdToRichHtml } from "./mdToRichHtml";
import { restoreSavedForm } from "@/utils/restoreSavedForm";
import { useLanguage } from "@/providers/LanguageProvider";
import { useSiteConfig } from "@/providers/SiteConfigProvider";
import type { SiteConfigData } from "@/config/site.config";
import { validateContentSecurity } from "@/utils/contentSecurity";
import { showToast } from "@/stores/toastStore";
import { focusFirstMissingField } from "@/utils/focusFirstMissing";
import { stripHtml } from "@/utils/htmlUtils";
import type { Post, PostFormData, PostMetaForm, Series } from "@/types/post";

import { useCategories, type BilingualCategory } from "@/hooks/useCategories";
import { findCategoryNode, toCategoryOptions, canonicalCategory } from "@/lib/categoryTree";
import Checkbox from "@/components/ui/Checkbox";
import Select from "@/components/ui/Select";

import AdminEditorShell, {
  adminEditorStyles as es,
} from "@/components/admin/AdminEditorShell";
import { useRevisions } from "@/hooks/useRevisions";
import { useEditorAutoSave } from "@/hooks/useEditorAutoSave";
import { useEditorLeaveGuard } from "@/hooks/useEditorLeaveGuard";
import { useEditorDraft, draftKey } from "@/hooks/useEditorDraft";
import { useServiceStatus } from "@/hooks/useServiceStatus";
import { useEditorTranslation } from "@/hooks/useEditorTranslation";
import { PostEditorCoverField, PostEditorSeoFields, PostGithubField, PostRelatedWorksField, PostSeriesField } from "./postEditor/PostEditorOptionalFields";
import { ExtraEmpty, ExtraSummary, type ExtraItem } from "@/components/works/workEditor/ExtraInfoViews";
import AiSummaryField from "@/components/admin/AiSummaryField/AiSummaryField";

/** 본문 아래 추가 정보 카드 */
type PostExtraKey = "authors" | "github" | "series" | "works";
import { usePostRevisions } from "./postEditor/usePostRevisions";
import { useTemplateInsert } from "./postEditor/useTemplateInsert";
import SeoChecklist from "@/components/admin/SeoChecklist";

import CoverBanner from "@/components/admin/CoverBanner";

import { generateSlug, validateSlug } from "@/utils/postSlug";
import { POST_TITLE_MAX } from "@/lib/postConstants";
import { useModalStore } from "@/stores/modalStore";
import { ModalConfirm } from "@/components/ui/ModalTemplates";
import SaveConflictDialog from "./SaveConflictDialog";
import { usePostPresence } from "@/hooks/usePostPresence";
import { useTagInput } from "@/hooks/useTagInput";
import { usePostSeries } from "@/hooks/usePostSeries";
import ShortcutsModalContent from "./ShortcutsModal";
import styles from "./PostEditor.module.css";
import "./PostEditor.global.css";
import "@/components/admin/seoFlash.css";
import { flashSeoField, clearSeoFlash } from "@/components/admin/seoFlash";

/** 제목 글자 수는 상한(POST_TITLE_MAX)에 가까워질 때만 보인다 */
const TITLE_COUNT_FROM = 100;

/** 아무것도 쓰지 않은 본문 — 썼다가 다 지우면 빈 문단 하나가 남는다 */
const BLANK_BODY = /^\s*(<p(\s[^<>]*)?>(<br\s*\/?>)?<\/p>\s*)?$/;

/** 폼에서 본문 두 필드를 뺀다 */
function omitContent({ content: _content, content_en: _contentEn, ...meta }: PostFormData): PostMetaForm {
  return meta;
}

const Editor = dynamic(() => import("./PlateEditor"), {
  ssr: false,
  loading: () => (
    <div className={styles.editorSkeletonFrame} aria-hidden>
      <div className={styles.editorSkeletonToolbar}>
        {/* 둘째 줄은 도구 막대가 두 줄인 너비에서만 */}
        {[0, 1].map((row) => (
          <div key={row} className={styles.editorSkeletonTools}>
            <div className={styles.editorSkeletonBar} style={{ width: 112 }} />
            <div className={styles.editorSkeletonBar} style={{ width: 56 }} />
            <div className={styles.editorSkeletonBar} style={{ width: 56 }} />
          </div>
        ))}
      </div>
      <div className={styles.editorSkeleton}>
        <div className={styles.editorSkeletonBar} style={{ width: "60%" }} />
        <div className={styles.editorSkeletonBar} style={{ width: "90%" }} />
        <div className={styles.editorSkeletonBar} style={{ width: "75%" }} />
        <div className={styles.editorSkeletonBar} style={{ width: "85%" }} />
        <div className={styles.editorSkeletonBar} style={{ width: "40%" }} />
      </div>
    </div>
  ),
});

const ImagePanel = dynamic(
  () => import("./PlateEditor").then((m) => ({ default: m.ImagePanel })),
  { ssr: false },
);

import type { PlateEditorHandle } from "./PlateEditor";
import { useEditorImages } from "./plate/useEditorImages";
import { isVideoMedia, _postLinkCategory, _postLinkTags, _postLinkExcludeId } from "./plate/utils";

interface PostEditorProps {
  post?: Post;
}

import Pressable from "@/components/ui/Pressable";
import AuthorAvatar from "@/components/ui/AuthorAvatar";
import { reportAiResponse } from "@/lib/ai/notifyFailures";
import { CodedError, errorFromBody, errorText, errorTextWithLinks } from "@/lib/apiError";
import { sendAction, sendActions } from "@/lib/sendAction";
import { pickFiles } from "@/lib/pickFiles";
import InputBlocker from "@/components/ui/InputBlocker";
import SummaryCompareModal, { type SummaryPair } from "@/components/admin/SummaryCompare/SummaryCompareModal";
import { loadSummaryOptions } from "@/components/admin/AiSummaryField/summaryOptionsStore";
import type { SummaryOptions } from "@/lib/ai/summary";

/** Revision detail panel — lang 별 라벨/필드 로컬라이즈 + 해당 lang KO|EN 값만 노출. */
function postSnapshotMeta(s: PostFormData, seriesList: { id: string; title: string }[], authorNames: Map<string, string>, lang: "ko" | "en"): import("@/components/admin/AdminEditorShell/types").RevisionMetaGroup[] {
  const isKo = lang === "ko";
  const L = (ko: string, en: string) => (isKo ? ko : en);
  const seriesTitle = seriesList.find((x) => x.id === s.series_id)?.title || "";
  const tagNotesCount = Object.keys(s.tag_notes ?? {}).length;
  return [
    {
      label: L("기본", "Basic"),
      fields: {
        Slug: s.slug || "",
        [L("작성자", "Authors")]: (s.author_ids ?? []).map((id) => authorNames.get(id) || id).join(", "),
        [L("언어", "Language")]: s.language || "",
      },
    },
    {
      label: L("미디어", "Media"),
      secondary: true,
      fields: {
        [L("아이콘", "Icon")]: s.icon || "",
        [L("커버 이미지", "Cover Image")]: s.cover_image || "",
      },
    },
    {
      label: L("분류", "Categories"),
      fields: {
        [L("카테고리", "Category")]: s.category || "",
        [L("태그", "Tags")]: (s.tags ?? []).join(", "),
        [L("태그 노트", "Tag Notes")]: tagNotesCount > 0 ? L(`${tagNotesCount}개`, `${tagNotesCount}`) : "",
      },
    },
    {
      label: L("시리즈", "Series"),
      secondary: true,
      fields: {
        [L("시리즈", "Series")]: seriesTitle,
        [L("시리즈 순서", "Series Order")]: s.series_id ? String(s.series_order ?? 0) : "",
      },
    },
    {
      label: L("연결", "Links"),
      secondary: true,
      fields: {
        "GitHub URL": s.github_url || "",
        [L("관련 프로젝트", "Related Works")]: s.related_work_ids?.length ? L(`${s.related_work_ids.length}개`, `${s.related_work_ids.length}`) : "",
      },
    },
    {
      label: L("발행", "Publishing"),
      secondary: true,
      fields: {
        [L("게시", "Published")]: s.published ? L("예", "Yes") : "",
        [L("고정", "Pinned")]: s.is_pinned ? L("예", "Yes") : "",
        [L("예약 발행", "Scheduled")]: s.scheduled_at || "",
      },
    },
  ];
}

export default function PostEditor({ post }: PostEditorProps) {
  const router = useRouter();
  const { t, language } = useLanguage();
  const config = useSiteConfig();
  const mediaLimits = (config.media as Record<string, unknown>)?.limits as Record<string, number> | undefined;
  const isEdit = !!post;
  const newDraft = useNewDraftId("post", !isEdit, (id) => router.replace(`/admin/posts/${id}/edit`));
  const categories = useCategories();
  const serviceStatus = useServiceStatus();
  // 카테고리 ko 또는 en 값으로 매칭 — 2단계 트리 전체(대분류/소분류)에서 탐색
  const findCat = useCallback((val: string): BilingualCategory | undefined =>
    findCategoryNode(categories, val) ?? undefined, [categories]);
  // 선택 가능한(= Select 옵션에 뜨는) 카테고리는 leaf 뿐. 대분류(children 보유)는 배정 대상 아님.
  const isManagedCat = useCallback((val: string) => {
    const c = findCat(val);
    return !!c && !(c.children?.length);
  }, [findCat]);
  // posts.category 기본값·fallback 은 항상 leaf 여야 함 (대분류 값 저장 방지) — 첫 선택지의 저장값
  const firstLeafKo = useMemo(() => toCategoryOptions(categories, "ko")[0]?.value ?? "", [categories]);

  const POST_FIELD_KEYS = ["title", "content", "excerpt"];

  const postFieldMapper = useCallback(
    (lang: "ko" | "en") => {
      const isToEn = lang === "en";
      return [
        { key: "title", sourceKey: isToEn ? "title" : "title_en", targetKey: isToEn ? "title_en" : "title" },
        { key: "content", sourceKey: isToEn ? "content" : "content_en", targetKey: isToEn ? "content_en" : "content" },
        { key: "excerpt", sourceKey: isToEn ? "excerpt" : "excerpt_en", targetKey: isToEn ? "excerpt_en" : "excerpt" },
      ];
    },
    [],
  );

  // draft(localStorage)의 미저장 커버 값을 mount 시 동기 읽어 초기값에 반영 — 새로고침 때 DB 커버가 먼저 떴다가
  // draft 커버로 교체되는 flash + 위치(cover_position/zoom) 초기화 방지. (전체 draft 복원은 useEditorDraft 가 fetch 후 별도 처리)
  const [draftCover] = useState<{ cover_image?: string; cover_position?: number; cover_zoom?: number } | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(draftKey("post", post?.id ?? newDraft.id));
      if (!raw) return null;
      const d = JSON.parse(raw) as Partial<PostFormData>;
      return { cover_image: d.cover_image, cover_position: d.cover_position, cover_zoom: d.cover_zoom };
    } catch { return null; }
  });

  const [form, setForm] = useState<PostFormData>({
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    // 레거시 md 글은 로드 시 richtext 로 1회 변환 후 richtext 로 고정 (토글 제거)
    content: post?.content_type === "markdown" ? mdToRichHtml(post?.content ?? "") : (post?.content ?? ""),
    content_type: "richtext",
    excerpt: post?.excerpt ?? "",
    cover_image: draftCover?.cover_image ?? post?.cover_image ?? "",
    cover_position: draftCover?.cover_position ?? post?.cover_position ?? 50,
    cover_zoom: draftCover?.cover_zoom ?? post?.cover_zoom ?? 1,
    icon: post?.icon ?? "",
    tags: post?.tags ?? [],
    tag_notes: post?.tag_notes ?? {},
    category: post?.category || "",
    is_pinned: post?.is_pinned ?? false,
    published: post?.published ?? false,
    language: post?.language ?? "ko",
    title_en: post?.title_en ?? "",
    content_en: post?.content_type === "markdown" ? mdToRichHtml(post?.content_en ?? "") : (post?.content_en ?? ""),
    excerpt_en: post?.excerpt_en ?? "",
    series_id: post?.series_id ?? null,
    series_order: post?.series_order ?? 0,
    github_url: post?.github_url ?? "",
    scheduled_at: post?.scheduled_at ?? null,
    related_work_ids: [],
    author_ids: post?.author_ids ?? [],
  });

  /* 본문만 바뀐 렌더에서는 같은 객체를 돌려준다 — 본문과 상관없는 섹션의 의존성으로 쓴다(#877) */
  const metaForm = useShallowStable(omitContent(form));

  // 직접 입력 모드 — 사용자가 "직접 입력" 선택 시 활성화. form.category 가 비어도 input 유지
  const [categoryCustomMode, setCategoryCustomMode] = useState(false);

  /** 연결된 works 목록 — 편집기 진입 시 한 번 fetch */
  const [allWorks, setAllWorks] = useState<Array<{ id: string; title: string; year: string; image: string; published: boolean; categories_ko?: string[] }>>([]);
  useEffect(() => {
    fetch("/api/works?all=true&limit=200")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.works)) setAllWorks(d.works);
      })
      .catch(() => {});
  }, []);

  // 새 글 (post.id 없음) 은 async fetch 없음 → 즉시 ready. 기존 글은 fetch 완료 시 true.
  const [initialLoadsReady, setInitialLoadsReady] = useState(!post?.id);

  // 현재 로그인 사용자를 에디터 작성자 칩에 항상 표시 (설정 authors 가 비어도). /api/admin/authors/context 로 채움.
  const [currentUserAuthor, setCurrentUserAuthor] = useState<{ id: string; name: string; avatar: string } | null>(null);
  // 히스토리 메타의 작성자 표시용 id→이름 맵 (설정 authors + 현재 로그인 사용자).
  const authorNameById = useMemo(() => {
    const m = new Map<string, string>();
    ((config.authors ?? []) as Array<{ id: string; name?: string }>).forEach((a) => { if (a.id) m.set(a.id, a.name || a.id); });
    if (currentUserAuthor) m.set(currentUserAuthor.id, currentUserAuthor.name || currentUserAuthor.id);
    return m;
  }, [config.authors, currentUserAuthor]);

  // Auto-correct ONLY when category is empty — 직접 입력한 커스텀 카테고리/모드는 유지
  useEffect(() => {
    if (categories.length === 0) return;
    if (categoryCustomMode) return;
    if (!form.category) {
      const fallback = categories.find((c) => c.ko === "기타")?.ko ?? firstLeafKo;
      setForm((prev) => ({ ...prev, category: fallback }));
    }
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps

  const { openModal, closeModal } = useModalStore();
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [generatingSummary, setRegeneratingSummary] = useState(false);
  /* 저장된 AI 요약 — 편집기 칸에 보인다. 다시 만들어 고른 뒤 여기만 바꾸면 된다(폼 값이 아니라 서버가 저장) */
  const [savedSummary, setSavedSummary] = useState<{ ko: string; en: string }>({ ko: post?.summary_ko ?? "", en: post?.summary_en ?? "" });
  const [status, setStatusRaw] = useState("");
  const [statusType, setStatusType] = useState<"info" | "success">("info");
  const [statusTimestamp, setStatusTimestamp] = useState<number | undefined>(undefined);
  const setStatus = useCallback((s: string) => { setStatusRaw(s); setStatusTimestamp(undefined); }, []);
  const [error, setError] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  const {
    editorLang,
    translating,
    handleEditorLangChange,
    handleRetranslate,
  } = useEditorTranslation({
    form: form as unknown as Record<string, unknown>,
    t,
    i18nPrefix: "admin.posts.editor",
    fieldMapper: postFieldMapper,
    allFieldKeys: POST_FIELD_KEYS,
    onUpdate: (patch) => setForm((prev) => ({ ...prev, ...patch })),
    onStatus: (msg, type) => { setStatus(msg); setStatusType(type); },
    onError: setError,
    // 콘텐츠 작성 기본 언어로 편집 시작 (en 기본이면 영문 탭부터)
    initialLang: authoringLangOf(config.metadata.defaultLanguage),
  });

  /* 편집 화면 문구는 관리자 화면 언어를 따른다. 예전에는 편집 중인 글의 언어 탭(KO/EN)을 따라, 영어 화면에서
     한국어 글을 고치면 라벨·단추가 한국어로 나왔다. 글의 언어는 KO/EN 탭이 보여 준다. */
  const te = useCallback((key: string) => t(`admin.posts.editor.${key}`), [t]);

  /** SEO 체크리스트 항목 클릭 → 해당 필드로 스크롤 + 포커스 + 상호작용 전까지 blink. */
  // 컴포넌트 unmount 시 blink 리스너 정리
  useEffect(() => () => clearSeoFlash(), []);

  /* SEO 칸은 모두 사이드바(제목만 본문 위)에 늘 펼쳐져 있어 바로 데려간다 — 예전엔 접힌 "선택 입력"을 먼저 펼쳤다 */
  const handleSeoItemClick = useCallback((id: "title" | "slug" | "excerpt" | "cover" | "category" | "tags") => {
    const el = document.querySelector<HTMLElement>(`[data-seo="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const input = el.querySelector<HTMLElement>("input, textarea, select, button");
    input?.focus({ preventScroll: true });
    // 이동한 필드를 상호작용 전까지 blink
    flashSeoField(el);
  }, []);

  // 에디터 ref + 첨부 이미지
  const plateRef = useRef<PlateEditorHandle>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const [editorImages, setEditorImages] = useEditorImages();
  // 초기 로드 후 이미지 목록 동기화 (에디터 준비될 때까지 polling)
  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const poll = setInterval(() => {
      attempts++;
      const imgs = plateRef.current?.getImages();
      if (!cancelled && imgs !== undefined) {
        setEditorImages(imgs);
        // 이미지가 있거나 충분히 시도했으면 중단
        if (imgs.length > 0 || attempts >= 10) clearInterval(poll);
      }
    }, 300);
    return () => { cancelled = true; clearInterval(poll); };
  }, [editorLang, form.content_type, setEditorImages]);
  const [slugManual, setSlugManual] = useState(isEdit);
  // 커버 배너의 페이지 이모지/아이콘 — form.icon 으로 저장(DB posts.icon)
  const initialFormRef = useRef(form);
  // 최신 form 스냅샷 — 이벤트 핸들러가 stale closure 없이 현재 값을 읽게.
  const formRef = useRef(form);
  useSyncRef(formRef, form);
  // 수동 저장/발행이 끝났으면 이탈저장(draft) 을 발동하지 않음 — 발행글을 draft 로 되돌리는 사고 방지.
  const finalizedRef = useRef(false);
  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initialFormRef.current),
    [form],
  );

  // 새 글도 저장 전부터 id 가 있어 리비전을 남긴다. 어떤 id 를 쓸지 정해지기 전에는 비워 둔다
  const entityId = post?.id ?? (newDraft.ready ? newDraft.id : undefined);
  const { revisions: dbRevisions, loaded: revisionsLoaded, latestSnapshot, saveRevision, loadRevisionSnapshot, deleteRevision } = useRevisions<PostFormData>({
    entityType: "post",
    entityId,
  });
  // 새 글이면 초안 확인이 끝난 뒤 제목 칸에 한 번 포커스를 준다(#897)
  useFocusOnceWhenReady(titleInputRef, !isEdit && newDraft.ready && revisionsLoaded);

  // 교차 기기 최신 로딩 — 서버 최신 리비전이 마지막 저장본(updated_at)보다 실제로 더 나중일 때만 복원.
  // updated_at 은 저장 시 명시 갱신되고 저장 시 옛 revision 은 dismiss 되므로, 저장본보다 오래된
  // stale 리비전이 내용을 되돌리는 사고를 이 가드가 막는다. (편집 중이면 useEditorDraft 가 추가로 차단.)
  const serverDraft = useMemo(() => {
    if (!latestSnapshot || !post) return null; // 새 글의 초안은 localStorage 에서만 잇는다
    const savedContentAt = post.updated_at ? new Date(post.updated_at).getTime() : 0;
    if (latestSnapshot.savedAt <= savedContentAt) return null;
    return latestSnapshot;
  }, [latestSnapshot, post]);

  // draft 복원 모달은 제거 — autosave 가 background 에서 조용히 동작.
  // 사용자가 복원하고 싶으면 revision history 패널에서 명시적으로 비교/복원.
  // (Notion / Linear / Vercel admin 등 현대 에디터 표준 패턴)

  useEffect(() => {
    if (!slugManual && form.title) {
      setForm((prev) => ({ ...prev, slug: generateSlug(prev.title) }));
    }
  }, [form.title, slugManual]);

  // status 메시지는 다음 액션까지 유지

  /* ── Auto-save ── */
  const savedIdRef = useRef<string | undefined>(post?.id);
  /* 한 번이라도 저장돼 id 가 생겼는지 — 렌더 중에 ref 를 읽지 않으려고 상태로 따로 든다(AI 요약 칸의 다시 만들기) */
  const [hasSavedId, setHasSavedId] = useState(!!post?.id);
  useEffect(() => { if (post?.id) savedIdRef.current = post.id; }, [post?.id]);
  const savedId = savedIdRef; // backward-compat — handleSave 가 .current 로 접근
  // 낙관적 동시성 — 로드 시점 version. undefined 면(마이그레이션 전) 버전 체크 생략 → 기존 저장 유지.
  const baseVersionRef = useRef<number | undefined>(post?.version);
  // presence — 같은 글을 다른 기기/탭에서 편집 중이면 소프트 경고
  const presenceOthers = usePostPresence(post?.id, isEdit);

  /* 저장하지 않고 떠나려 하면 묻는다 — 뒤로 가기·사이트 안 링크·새로고침·탭 닫기 */
  const askLeave = (go: () => void) => openModal(
    <ModalConfirm desc={t("admin.common.leaveConfirm")} confirmText={t("admin.common.leaveConfirmAction")} danger onConfirm={go} />,
    { width: "min(90vw, 480px)" },
  );
  useEditorLeaveGuard({ form, dirty: isDirty, busy: saving, ask: askLeave, fallback: "/admin/posts" });

  const onAutoSaved = useCallback(() => {
    setStatus(te("autoSaved"));
    setStatusType("success");
  }, [te, setStatus]);
  const onAutoSaveFailed = useCallback(() => {
    setStatus(te("autoSaveFailed"));
    setStatusType("info");
  }, [te, setStatus]);

  const { markBaseline } = useEditorAutoSave<PostFormData>({
    entityType: "post",
    entityId,
    snapshot: form,
    getTitle: () => form.title || form.title_en || "(untitled)",
    saveRevision,
    ignoredKeys: ["scheduled_at"],
    block: saving || translating,
    onSaved: onAutoSaved,
    onSaveFailed: onAutoSaveFailed,
    // 마지막 편집 후 3초 멈추면 저장 — 60초는 사실상 자동저장이 아니라 특수블록 넣고 확인하면 아직 저장 전이었다.
    // debounce 라 연속 타이핑 중엔 저장 안 하고 멈출 때마다 저장(과도하지 않음).
    debounceMs: 3000,
  });

  // 글자 단위 continuous draft (localStorage) — mount 시 silent restore.
  // Revision (DB save point) 와 분리: draft 는 "예상치 못한 종료 복구" 용, revision 은 "돌아갈 수 있는 save point".
  const { clearDraft } = useEditorDraft<PostFormData>({
    entityType: "post",
    entityId,
    baseSavedAt: post?.updated_at ? new Date(post.updated_at).getTime() : undefined,
    snapshot: form,
    // 로컬 로드 완료 → localStorage 복원 + baseline. 서버 로드 완료 → 서버(cross-device) 복원(단 미편집 시).
    ready: initialLoadsReady && (isEdit || newDraft.ready),
    serverReady: revisionsLoaded,
    applyDraft: (draft) => {
      setForm((prev) => restoreSavedForm(prev, draft));
      // restored 가 baseline 이 되도록 — 즉시 autosave 가 또 fire 하는 거 방지
      requestAnimationFrame(markBaseline);
    },
    ignoredKeys: ["scheduled_at"],
    // 서버(cross-device) 자동복원 — 다른 기기/브라우저에서 이어 쓰기. serverDraft 는 위에서
    // savedAt>updated_at 가드를 통과한 리비전만(= 저장본보다 실제로 더 나중). 로드 후 미편집(pristine)일
    // 때만 적용되므로 지금 작업분을 덮지 않는다. localStorage(같은 기기 백업)는 그대로 유지.
    serverDraft,
  });

  // related_work_ids fetch 완료 시 baseline 정합화 + draft restore 활성화
  useEffect(() => {
    if (!post?.id) return;
    let cancelled = false;
    fetch(`/api/admin/posts/${post.id}/related-works`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (Array.isArray(d?.items)) {
          setForm((prev) => ({ ...prev, related_work_ids: d.items.map((w: { id: string }) => w.id) }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        requestAnimationFrame(() => {
          markBaseline();
          // initial loads 완료 → draft restore 가능
          setInitialLoadsReady(true);
        });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  // 현재 로그인 사용자를 작성자 칩으로 항상 표시(설정 무관) + 새 글이면 author_ids 에 자동 지정.
  // 공동 작성자는 아래 칩(현재 사용자 + 설정 authors)에서 추가. author_ids 가 이미 있으면 건드리지 않음.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/authors/context")
      .then((r) => (r.ok ? r.json() : null))
      .then((ctx: { email?: string | null; authorId?: string | null; myName?: string | null; myAvatar?: string | null; ownerName?: string | null; ownerAvatar?: string | null } | null) => {
        if (cancelled || !ctx) return;
        const authors = (config.authors ?? []) as Array<{ id: string; email?: string }>;
        const email = ctx.email?.toLowerCase() ?? null;
        // 서버가 준 authorId 를 우선 신뢰(클라 config.authors 유무와 무관). 없으면 email 매칭.
        const myId =
          (typeof ctx.authorId === "string" && ctx.authorId ? ctx.authorId : null) ||
          (email ? authors.find((a) => a.email?.toLowerCase() === email)?.id ?? null : null);
        if (!myId) return;
        setCurrentUserAuthor({
          id: myId,
          name: ctx.myName || ctx.ownerName || email || myId,
          avatar: ctx.myAvatar || ctx.ownerAvatar || "",
        });
        if (!post?.id) {
          setForm((prev) => (prev.author_ids && prev.author_ids.length > 0 ? prev : { ...prev, author_ids: [myId] }));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  /* 새 글을 발행하지 않고 떠나면 미발행 글로 저장한다. 빈 글은 만들지 않고, 직접 저장하는 중이거나 저장을 끝냈으면
     보내지 않는다 — 발행한 글이 미발행으로 돌아간다 */
  const { settled: leaveSaveSettled } = useNewPostLeaveSave({
    enabled: !isEdit,
    id: newDraft.id,
    getBody: () => {
      if (!newDraft.ready || saving || finalizedRef.current) return null;
      const meaningful = [form.title, form.title_en, stripHtml(form.content || ""), stripHtml(form.content_en || "")]
        .some((text) => text.trim());
      return meaningful ? { ...form } : null;
    },
    savedId,
    version: baseVersionRef,
    onSaved: () => setHasSavedId(true),
    release: newDraft.release,
    hold: newDraft.hold,
  });

  const updateField = useCallback(
    <K extends keyof PostFormData>(key: K, value: PostFormData[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setStatus("");
      setError("");
      setShowErrors(false);
    },
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );
  // 현재 글 메타를 PostLinkMenu([[])에 공유 — "연관 게시물" 스코어링
  useEffect(() => { _postLinkCategory.current = form.category || ""; }, [form.category]);
  useEffect(() => { _postLinkTags.current = form.tags || []; }, [form.tags]);
  useEffect(() => { _postLinkExcludeId.current = post?.id || ""; }, [post?.id]);

  const updateTags = useCallback((tags: string[]) => updateField("tags", tags), [updateField]);
  const tag = useTagInput(form.tags, updateTags);
  // 태그 추가 시 site.config 의 tagDescriptions 프리셋 자동 채움 (ko 만, en 은 빈값)
  // 기존 태그 autocomplete suggestions — 모든 post 의 distinct tag
  const [allTagSuggestions, setAllTagSuggestions] = useState<string[]>([]);
  /* 태그 설명 프리셋 — 모든 페이지에 싣는 사이트 설정에서는 빠져 있어 태그 목록과 함께 받는다(#944) */
  const [tagDescriptions, setTagDescriptions] = useState<SiteConfigData["tagDescriptions"]>({});
  useEffect(() => {
    fetch("/api/admin/tags")
      .then((r) => (r.ok ? r.json() : { tags: [] }))
      .then((d) => {
        setAllTagSuggestions(d.tags ?? []);
        setTagDescriptions(d.descriptions ?? {});
      })
      .catch(() => setAllTagSuggestions([]));
  }, []);

  const { seriesList, seriesPosts, setSeriesPosts, seriesPostsLoading, refetchSeries, reloadSeriesPosts } = usePostSeries(
    form.series_id,
    isEdit,
    post?.id,
    (order) => updateField("series_order", order),
  );

  /* 시리즈 안 다른 글의 바뀐 순서는 들고 있다가 이 글을 저장할 때 보낸다. 예전에는 바로 보내서, 저장하지 않고
     나가면 이 글과 다른 글의 번호가 겹쳤다(#873). 다른 시리즈로 바꾸면 이전 시리즈의 것은 버린다 */
  const pendingSeriesOrderRef = useRef<{ seriesId: string | null; orders: Map<string, number> }>({ seriesId: null, orders: new Map() });
  const queueSeriesOrder = useCallback((updates: { id: string; sort_order: number }[]) => {
    const seriesId = form.series_id ?? null;
    if (pendingSeriesOrderRef.current.seriesId !== seriesId) pendingSeriesOrderRef.current = { seriesId, orders: new Map() };
    for (const u of updates) pendingSeriesOrderRef.current.orders.set(u.id, u.sort_order);
  }, [form.series_id]);

  const [seriesSelectMode, setSeriesSelectMode] = useState<"existing" | "custom">("existing");

  const handleSeriesCreated = useCallback(async (saved?: Series) => {
    await refetchSeries();
    if (saved?.id) {
      updateField("series_id", saved.id);
      if (saved.category) updateField("category", saved.category);
    }
    setSeriesSelectMode("existing");
  }, [refetchSeries, updateField]);

  const handleImageUpload = useCallback(async (file: File): Promise<string> => {
    // 동영상 — 서버 body 한도(배포 시 ~4.5MB)를 우회하려 Storage 직접 업로드.
    // 제한 초과 시 브라우저에서 압축 후 업로드 (진행 모달 포함).
    if (file.type.startsWith("video/")) {
      const { runVideoUpload } = await import("@/components/posts/plate/MediaUploadModal");
      return runVideoUpload(file, mediaLimits, t("editor.videoUploadTitle"));
    }

    const { compressImage, validateFileSize } = await import("@/lib/compressImage");

    // 보안 + 형식별 크기 제한 검증 (설정 값 사용). 압축 가능 이미지는 일단 통과.
    const sizeError = validateFileSize(file, mediaLimits);
    if (sizeError) throw sizeError;

    // 이미지는 압축 파이프라인 적용.
    const payload = await compressImage(file);

    // 압축 후에도 한도 초과면 reject (예: 최저 품질로도 limit 못 맞춤)
    const postError = validateFileSize(payload, mediaLimits, { skipCompressibleBypass: true });
    if (postError) throw postError;

    const formData = new FormData();
    formData.append("file", payload);

    const res = await fetch("/api/upload", { method: "POST", body: formData });
    // 빈/비JSON 응답(413·게이트웨이 오류 등)에서도 의미 있는 에러를 던지도록 방어적 파싱
    const data: UploadResponse = await res.json().catch(() => ({}));

    // 거절 사유는 코드로 싣는다 — 오류 창(uploadErrorText)이 화면 언어 문구로 바꾼다
    if (!res.ok) throw errorFromBody(data, res.status);
    if (!data.url) throw new CodedError("Upload response has no URL");
    return data.url;
  }, [mediaLimits, t]);

  const handleCoverUpload = useCallback(() => {
    pickFiles({ accept: "image/*,video/mp4,video/webm,video/quicktime" }, async ([file]) => {
      try {
        updateField("cover_image", await handleImageUpload(file));
      } catch (err) {
        /* 예전에는 잡지 않아 실패해도 아무 표시가 없었다. 사유는 화면 언어로(#862) */
        showToast(errorText(err, t, t("admin.common.uploadFailed")), "error");
      }
    });
  }, [handleImageUpload, updateField, t]);

  const handleSave = useCallback(
    /* stay: 저장한 뒤 목록으로 나가지 않고 편집을 이어 간다 — 상단 상태 칩의 발행 전환(#1116) */
    async (publish?: boolean, { stay = false }: { stay?: boolean } = {}) => {
      const willPublish = publish !== undefined ? publish : form.published;

      if (willPublish) {
        const missing: Array<{ label: string; field: string }> = [];
        // KO/EN 중 한 쪽만 title+content 둘 다 채워져 있으면 통과. 다른 쪽은 비어있거나 일부만 채워져있어도 OK.
        const koComplete = !!(form.title.trim() && form.content.trim());
        const enComplete = !!(form.title_en.trim() && form.content_en.trim());

        if (!form.slug.trim()) {
          missing.push({ label: te("slug"), field: "slug" });
        }
        if (!form.category.trim()) missing.push({ label: te("category"), field: "category" });

        if (!koComplete && !enComplete) {
          // 어느 쪽도 완성 안 됨 — 부분 입력된 쪽의 missing 필드 표시, 양쪽 다 비어있으면 KO 기준
          const koStarted = !!(form.title.trim() || form.content.trim());
          const enStarted = !!(form.title_en.trim() || form.content_en.trim());

          if (!koStarted && !enStarted) {
            missing.push({ label: te("title"), field: "title" });
            missing.push({ label: te("content"), field: "content" });
          } else {
            if (koStarted) {
              if (!form.title.trim()) missing.push({ label: `${te("title")} (KO)`, field: "title" });
              if (!form.content.trim()) missing.push({ label: `${te("content")} (KO)`, field: "content" });
            }
            if (enStarted) {
              if (!form.title_en.trim()) missing.push({ label: `${te("title")} (EN)`, field: "title" });
              if (!form.content_en.trim()) missing.push({ label: `${te("content")} (EN)`, field: "content" });
            }
          }
        }

        if (missing.length > 0) {
          const msg = `${missing.map((m) => m.label).join(" · ")} ${te("requiredFields")}`;
          setError(msg);
          setShowErrors(true);
          showToast(msg, "error", 3500);
          focusFirstMissingField(missing[0].field);
          return;
        }

        const slugError = validateSlug(form.slug);
        if (slugError) {
          setError(`[Slug] ${te(`slugError.${slugError}`)}`);
          setShowErrors(true);
          return;
        }

        const security = validateContentSecurity(form.content + form.content_en);
        if (!security.safe) {
          setError(`${te("securityWarning")}: ${security.warnings.join(", ")}`);
          return;
        }

        // scheduled_at 이 이미 과거면 — confirm dialog. 확인 시 scheduled_at clear + 즉시 publish 진행
        if (form.scheduled_at && new Date(form.scheduled_at).getTime() <= Date.now()) {
          openModal(
            <ModalConfirm
              desc={te("scheduledPastConfirm")}
              confirmText={te("publishNow")}
              onConfirm={async () => {
                updateField("scheduled_at", null);
                // 새 form 값으로 retry — state 업데이트 후 다음 tick
                setTimeout(() => handleSave(publish, { stay }), 0);
              }}
            />,
            { id: "scheduled-past-confirm", header: { title: te("scheduledAt") } },
          );
          return;
        }
      }

      setSaving(true);
      setError("");
      setStatus("");
      await leaveSaveSettled(); // 탭을 가렸을 때 시작한 저장이 남아 있으면 기다린다 — 글이 둘 생기지 않게

      // posts 테이블에는 related_work_ids 컬럼이 없음 — 분리해서 별도 endpoint로 sync.
      const { related_work_ids, ...postBody } = form;
      const isPatch = !!savedId.current;
      const body = {
        ...postBody,
        published: willPublish,
        // 기존 글 수정 + version 로드됨(마이그레이션 후)일 때만 낙관적 버전 체크
        ...(isPatch && typeof baseVersionRef.current === "number" ? { baseVersion: baseVersionRef.current } : {}),
        // 새 글은 저장 전부터 쓰던 id 로 만든다 — 그동안의 리비전이 이 글의 것이 된다
        ...(isPatch ? {} : { id: newDraft.id }),
      };

      try {
        const url = savedId.current
          ? `/api/posts/${savedId.current}`
          : "/api/posts";
        const method = savedId.current ? "PATCH" : "POST";

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        const data = await res.json();

        // 저장 충돌 — 다른 기기/탭에서 먼저 저장됨. 덮어쓰기/최신 불러오기/취소 선택.
        if (res.status === 409 && data.error === "version_conflict") {
          setSaving(false);
          // 새 글인데 충돌했으면 다른 탭이 같은 초안을 먼저 저장한 것이다
          const conflictId = savedId.current ?? newDraft.id;
          const loadLatest = async () => {
            closeModal("post-save-conflict");
            /* 이 탭의 초안과 리비전이 방금 불러올 최신 글을 덮지 않게 한다. 리비전은 히스토리에 남아 되돌릴 수 있다 */
            finalizedRef.current = true;
            markBaseline();
            clearDraft();
            if (!isEdit) newDraft.release();
            await fetch(`/api/revisions`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ entity_type: "post", entity_id: conflictId, dismissed: true }),
            }).catch(() => {});
            if (isEdit) window.location.reload();
            else router.push(`/admin/posts/${conflictId}/edit`);
          };
          openModal(
            <SaveConflictDialog
              language={language}
              onCancel={() => closeModal("post-save-conflict")}
              onReload={() => void loadLatest()}
              onOverwrite={() => {
                closeModal("post-save-conflict");
                savedId.current = conflictId;
                if (typeof data.currentVersion === "number") baseVersionRef.current = data.currentVersion;
                handleSave(publish, { stay }); // 최신 version 으로 재시도 → 덮어쓰기
              }}
            />,
            { id: "post-save-conflict", header: { title: language === "ko" ? "저장 충돌" : "Save conflict" }, width: "400px" },
          );
          return;
        }

        if (!res.ok) {
          /* "왜" 는 코드로 온다(본인 글만·세션 갱신 필요·제목 길이 등) — 화면 언어 문구로(#862) */
          setError(errorText(data, t, te("saveFailed")));
          return;
        }

        // 저장 성공 — 반환된 version 으로 base 갱신 (연속 저장/이 세션 유지 대비)
        if (typeof data.version === "number") baseVersionRef.current = data.version;

        if (!savedId.current) { savedId.current = data.id; setHasSavedId(true); }
        // 수동 저장 성공 → 이탈저장(draft) 발동 차단 (발행글이 draft 로 되돌아가는 것 방지).
        finalizedRef.current = true;

        // 관계 동기화 — 별도 endpoint. 글은 이미 저장됐으므로 실패해도 저장은 끝내고 알린다(#868)
        if (savedId.current && related_work_ids) {
          await sendAction(`/api/admin/posts/${savedId.current}/related-works`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ workIds: related_work_ids }),
          }, t, te("relatedWorksFailed"));
        }

        // 시리즈 안 다른 글의 순서 — 이 글을 저장한 뒤에 보낸다(#873). 실패하면 알리고 서버 순서로 다시 받는다
        const pendingOrder = pendingSeriesOrderRef.current;
        if (pendingOrder.orders.size > 0 && pendingOrder.seriesId === (form.series_id ?? null)) {
          const updates = [...pendingOrder.orders];
          pendingSeriesOrderRef.current = { seriesId: pendingOrder.seriesId, orders: new Map() };
          const saved = await sendActions(
            updates.map(([id, order]) => ({
              input: `/api/posts/${id}`,
              init: { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ series_order: order }) },
            })),
            t, t("admin.common.reorderFailed"),
          );
          if (saved < updates.length) reloadSeriesPosts();
        }

        // 발행 시 AI 요약 자동 생성 (fire-and-forget)
        if (willPublish && savedId.current) {
          /* 기다리지 않지만 실패는 알린다 — 조용히 버리면 키가 만료돼도 요약이 왜 안 생기는지 모른다 */
          fetch(`/api/posts/${savedId.current}/ai-summary`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) })
            .then((res) => reportAiResponse(res, t, t("admin.aiHealth.feature.summary"), { background: true }))
            .catch(() => {});
        }

        const savedSlug = data.slug || form.slug;

        if (!isEdit && publish && savedSlug) {
          window.open(blogHref(`/posts/${savedSlug}`), "_blank");
        }

        // 다음 새 글은 새 id 로 시작한다
        if (!isEdit) newDraft.release();
        // 이 저장으로 대체된 autosave revision 을 dismiss → 다음 진입 시 저장본이
        // 옛 autosave 로 되돌아가지 않게(서버 복원은 non-dismissed 최신만 대상).
        fetch(`/api/revisions`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entity_type: "post", entity_id: savedId.current, dismissed: true }),
        }).catch(() => {});
        // 저장한 내용이 기준이다 — 목록으로 나갈 때 저장 전 상태를 리비전으로 또 남기지 않게
        markBaseline();
        // 실제 save 성공 — localStorage draft 정리 (DB 가 진실의 원천)
        clearDraft();
        if (stay) {
          /* 저장한 값이 새 기준이다 — 그대로 두면 저장했는데도 "고친 내용이 있다" 로 남아 나갈 때 다시 묻는다 */
          initialFormRef.current = { ...form, published: willPublish };
          setForm((prev) => ({ ...prev, published: willPublish }));
          requestAnimationFrame(() => markBaseline());
          setStatus(t(willPublish ? "admin.common.nowPublished" : "admin.common.nowUnpublished"));
          setStatusType("success");
          return;
        }
        router.push("/admin/posts");
      } catch {
        setError(te("networkError"));
      } finally {
        setSaving(false);
      }
    },
    [form, router, te, isEdit, markBaseline, newDraft.id] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleDelete = useCallback(async () => {
    if (!post) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      router.push("/admin/posts");
    } catch {
      setError(te("deleteFailed"));
      setDeleting(false);
    }
  }, [post, router, te]);

  const handlePreview = useCallback(() => {
    sessionStorage.setItem(PREVIEW_KEY.post, JSON.stringify(form));
    window.open("/admin/posts/preview", "_blank");
  }, [form]);

  const { handleRestoreRevision, handleLoadRevisionDetail, handleDeleteRevision, handleRevert } =
    usePostRevisions({
      setForm,
      revisions: { revisions: dbRevisions, loadRevisionSnapshot, deleteRevision },
      markBaseline,
      seriesList,
      snapshotMeta: postSnapshotMeta,
      initialFormRef,
      authorNameById,
      te,
      setStatus,
      setStatusType,
      setStatusTimestamp,
    });

  /* options — 편집기 AI 요약 칸의 팝오버에서 고른 값. 머리 막대의 요약 단추는 지난번 값(브라우저에 남은 것)으로 */
  const handleGenerateSummary = useCallback(async (options?: SummaryOptions) => {
    const id = savedId.current ?? post?.id;
    if (!id) return;
    setRegeneratingSummary(true);
    try {
      /* 저장하지 않고 만든다 — 이미 요약이 있으면 현재 것과 나란히 보여 주고 고른 쪽만 저장한다 */
      const res = await fetch(`/api/posts/${id}/ai-summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true, apply: false, options: options ?? loadSummaryOptions() ?? undefined }),
      });
      /* 공급자마다의 원인(키 만료·한도 등)은 토스트로 — 설정 › 서비스의 AI 상태 패널에도 남는다 */
      const data = (await reportAiResponse(res, t, t("admin.aiHealth.feature.summary"))) as { summary_ko?: string; summary_en?: string; current?: SummaryPair } | null;
      if (!res.ok) {
        setError(res.status === 503 ? te("summaryNoKey") : errorTextWithLinks(data, t, te("summaryFailed")));
        return;
      }
      const next: SummaryPair = { ko: data?.summary_ko ?? "", en: data?.summary_en ?? "" };
      const current = data?.current;
      const save = async (pair: SummaryPair) => {
        const ok = await sendAction(`/api/posts/${id}/ai-summary`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ summary_ko: pair.ko, summary_en: pair.en }) }, t, te("summaryFailed"));
        if (ok) { setSavedSummary(pair); setStatus(te("generateSummaryDone")); setStatusType("success"); }
      };
      if (current && (current.ko || current.en)) {
        openModal(<SummaryCompareModal current={current} next={next} onPick={(p) => void save(p)} />, { header: { title: t("admin.summaryCompare.title") }, width: "min(92vw, 720px)" });
        return;
      }
      await save(next);
    } catch {
      setError(te("summaryFailed"));
    } finally {
      setRegeneratingSummary(false);
    }
  }, [post?.id, te, t, openModal]); // eslint-disable-line react-hooks/exhaustive-deps

  const shellLabels = useMemo(
    () => ({
      delete: te("delete"),
      deleting: te("deleting"),
      deleteConfirm: te("deleteConfirm"),
      deleteConfirmInput: te("deleteConfirmInput"),
      deleteCancel: te("deleteCancel"),
      preview: te("preview"),
      view: te("viewPost"),
      saving: te("saving"),
      saveDraft: te("saveDraft"),
      saveDraftShort: te("saveDraftShort"),
      update: te("update"),
      publish: te("publish"),
      revert: te("revert"),
      revisionHistory: te("revisionHistory"),
      restore: te("restore"),
      retranslate: te("retranslate"),
      retranslateAll: te("retranslateAll"),
      retranslateDisabled: te("retranslateDisabled"),
      generateSummary: te("generateSummary"),
      generateSummaryDisabled: te("generateSummaryDisabled"),
      scheduledAt: te("scheduledAt"),
      scheduledHint: te("scheduledHint"),
      scheduledClear: te("scheduledClear"),
      publishScheduled: te("publishScheduled"),
      publishOptions: te("publishOptions"),
    }),
    [te]
  );

  const retranslateOptions = useMemo(
    () => [
      { key: "title", label: te("title") },
      { key: "excerpt", label: te("excerpt") },
      { key: "content", label: te("content") },
    ],
    [te]
  );

  const handleInsertTemplate = useTemplateInsert({ editorLang, formRef, updateField, te });

  const titleKey = editorLang === "ko" ? "title" : "title_en";
  const contentKey = editorLang === "ko" ? "content" : "content_en";
  const excerptKey = editorLang === "ko" ? "excerpt" : "excerpt_en";

  // 작성자 칩 = 현재 로그인 사용자(항상 표시, 설정 authors 비어도) + 설정 authors(중복 제거).
  const authorChips = useMemo(() => {
    const configAuthors = (config.authors ?? []) as Array<{ id: string; name: string; avatar?: string }>;
    return currentUserAuthor
      ? [currentUserAuthor, ...configAuthors.filter((a) => a.id !== currentUserAuthor.id)]
      : configAuthors;
  }, [config.authors, currentUserAuthor]);

  const koStarted = !!(form.title.trim() || form.content.trim());
  const enStarted = !!(form.title_en.trim() || form.content_en.trim());
  const titleFieldError = showErrors && (
    (editorLang === "ko" && koStarted && !form.title.trim()) ||
    (editorLang === "en" && enStarted && !form.title_en.trim())
  );
  const contentFieldError = showErrors && (
    (editorLang === "ko" && koStarted && !form.content.trim()) ||
    (editorLang === "en" && enStarted && !form.content_en.trim())
  );

  /* 제목 칸 높이 — field-sizing 을 모르는 브라우저(파이어폭스)에서는 줄 수만큼 직접 맞춘다 */
  const currentTitle = form[titleKey];
  useLayoutEffect(() => {
    const el = titleInputRef.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    const fit = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 1}px`; };
    fit();
    /* 폰에서는 제목을 고칠 때만 여러 줄로 펼쳐진다 */
    el.addEventListener("focus", fit);
    el.addEventListener("blur", fit);
    window.addEventListener("resize", fit);
    return () => {
      el.removeEventListener("focus", fit);
      el.removeEventListener("blur", fit);
      window.removeEventListener("resize", fit);
    };
  }, [currentTitle]);

  /* 본문과 상관없는 섹션은 JSX 를 메모해 두고, 쓰는 값이 바뀔 때만 다시 만든다(#877). 본문을 칠 때마다 폼이 바뀌어
     편집 화면 전체를 다시 그렸다. 폼 값은 본문을 뺀 metaForm 으로 읽어, 본문만 바뀐 렌더에서는 의존성이 그대로다 */
  const metaSection = useMemo(() => (
    <div className={styles.meta}>
      {/* title + slug + 예약 발행 — 컴팩트 그룹 (gap 작게) */}
      <div className={styles.titleGroup}>
        <div className={es.field} data-seo="title" data-required="title">
          <textarea
            ref={titleInputRef}
            className={`${es.titleInput} ${styles.titleInput}${titleFieldError ? ` ${es.titleInputError}` : ""}`}
            rows={1}
            value={metaForm[titleKey]}
            /* 제목은 한 줄 값이다 — 붙여 넣은 줄바꿈은 빈칸으로 바꾼다 */
            onChange={(e) => updateField(titleKey, e.target.value.replace(/\s*\n\s*/g, " "))}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault(); }}
            placeholder={te("titlePlaceholder")}
            aria-label={te("title")}
            aria-required
            aria-invalid={titleFieldError || undefined}
            aria-describedby={titleFieldError ? "post-title-error" : undefined}
            maxLength={POST_TITLE_MAX}
          />
          {(titleFieldError || metaForm[titleKey].length >= TITLE_COUNT_FROM) && (
            <div className={styles.titleNote}>
              {titleFieldError && <span id="post-title-error" className={styles.fieldError}>{te("titleRequired")}</span>}
              {metaForm[titleKey].length >= TITLE_COUNT_FROM && (
                <span className={`${styles.titleCount}${metaForm[titleKey].length >= POST_TITLE_MAX ? ` ${styles.fieldError}` : ""}`}>
                  {metaForm[titleKey].length}/{POST_TITLE_MAX}
                </span>
              )}
            </div>
          )}
        </div>

      </div>

      {/* AI 요약 — 글 머리에 보이는 요약 상자라 본문 위에 둔다(작업물 편집기와 같다). 요약(excerpt)과 다른 값이고,
          손으로 쓰지 않고 다시 만들기로만 바뀐다. 저장한 글에서만 만들 수 있어 그 전에는 두지 않는다 */}
      {(isEdit || hasSavedId) && (
      <div className={es.field}>
        <AiSummaryField
          value={editorLang === "ko" ? savedSummary.ko : savedSummary.en}
          lang={editorLang}
          onRegenerate={serviceStatus.aiSummary ? handleGenerateSummary : undefined}
          busy={generatingSummary}
          unavailable={!serviceStatus.loading && !serviceStatus.aiSummary ? te("generateSummaryDisabled") : undefined}
        />
      </div>
      )}

    </div>
  ), [
    metaForm, te, titleFieldError, titleKey, updateField,
    editorLang, savedSummary, isEdit, hasSavedId, serviceStatus.aiSummary, serviceStatus.loading, handleGenerateSummary, generatingSummary,
  ]);

  /* 상단 고정 — 속성 패널 맨 위에 선다 */
  const pinToggle = useMemo(() => (
    <Checkbox
      checked={metaForm.is_pinned}
      onChange={(v) => updateField("is_pinned", v)}
      shape="square"
      label={te("pinLabel")}
    />
  ), [metaForm.is_pinned, te, updateField]);

  /* 속성 패널 — 검색 · 공유에 쓰이는 칸만(SEO 점검 항목: 주소 · 분류 · 요약 · 태그 · 커버). 본문 옆 열(넓은 화면) 또는 서랍(좁은 화면).
     그 밖(고정 · 작성자 · 시리즈 · 관련 프로젝트 · AI 요약 · GitHub)은 본문 아래 extraSection */
  const propertiesSection = useMemo(() => (
    <div className={styles.properties}>
      {/* 상단 고정 — 목록 노출 설정이라 속성 패널 맨 위에 */}
      {pinToggle}

      {/* 커버 — 목록 · 공유의 얼굴이라 속성 맨 위(slug 위)에 */}
      <PostEditorCoverField form={metaForm} updateField={updateField} te={te} onCoverUpload={handleCoverUpload} />

        <div className={es.row}>
          <div className={es.field} style={{ gridColumn: "1 / -1" }} data-seo="slug" data-required="slug">
            <div style={{ display: "flex", alignItems: "baseline", gap: "var(--spacing-8)" }}>
              <label className={`${es.fieldLabel} ${es.fieldLabelRequired}${showErrors && (!metaForm.slug.trim() || validateSlug(metaForm.slug)) ? ` ${es.fieldLabelError}` : ""}`}>{te("slug")}</label>
              {metaForm.slug.trim() && validateSlug(metaForm.slug) && (
                <span className={styles.slugHint}>{te(`slugError.${validateSlug(metaForm.slug)}`)}</span>
              )}
            </div>
            <input
              className={`${es.fieldInput}${showErrors && (!metaForm.slug.trim() || validateSlug(metaForm.slug)) ? ` ${es.fieldInputError}` : ""}`}
              type="text"
              value={metaForm.slug}
              onChange={(e) => {
                setSlugManual(true);
                updateField("slug", e.target.value);
              }}
              placeholder="post-url-slug"
            />
          </div>
        </div>

        {/* slug 아래 — 카테고리 (필수 입력) */}
        <div className={es.row}>
          <div className={es.field} style={{ gridColumn: "1 / -1" }} data-seo="category" data-required="category">
            <label className={`${es.fieldLabel} ${es.fieldLabelRequired}${showErrors && !metaForm.category.trim() ? ` ${es.fieldLabelError}` : ""}`}>{te("category")}</label>
            {(() => {
              const matched = isManagedCat(metaForm.category);
              const isCustom = categoryCustomMode || (!!metaForm.category && !matched);
              const selectValue = isCustom ? "__custom__" : (matched ? canonicalCategory(categories, metaForm.category) : firstLeafKo);
              return (
                <>
                  <Select
                    /* 속성 패널 폭을 다 쓴다 — 다른 칸(slug)과 끝을 맞춘다 */
                    width="full"
                    value={selectValue}
                    options={[
                      { value: "__custom__", label: te("customCategory") },
                      ...toCategoryOptions(categories, language === "ko" ? "ko" : "en"),
                    ]}
                    onChange={(v) => {
                      if (v === "__custom__") {
                        setCategoryCustomMode(true);
                        updateField("category", "");
                      } else {
                        setCategoryCustomMode(false);
                        updateField("category", v);
                      }
                    }}
                  />
                  {isCustom && (
                    <input
                      className={es.fieldInput}
                      type="text"
                      value={metaForm.category}
                      onChange={(e) => updateField("category", e.target.value)}
                      placeholder={te("category")}
                      style={{ marginTop: "var(--spacing-8)" }}
                      autoFocus
                    />
                  )}
                </>
              );
            })()}
          </div>
        </div>

      <PostEditorSeoFields
        form={metaForm}
        setForm={setForm}
        updateField={updateField}
        te={te}
        tagDescriptions={tagDescriptions}
        allTagSuggestions={allTagSuggestions}
        excerptKey={excerptKey}
        tag={tag}
      />
    </div>
  ), [
    allTagSuggestions, categories, categoryCustomMode, excerptKey, firstLeafKo, handleCoverUpload,
    isManagedCat, language, metaForm, pinToggle, setForm, showErrors, tag, tagDescriptions, te, updateField,
  ]);

  /* 본문 아래 "추가 정보" — 작업물 편집기와 같은 요약 카드(ExtraSummary). 카드를 누르면 그 편집기가 아래에 펼쳐진다.
     검색 · 공유에 쓰이지 않는 글 속성: 작성자 · GitHub · 시리즈 · 관련 프로젝트 (AI 요약은 본문 위 metaSection) */
  /* 작성자 (복수 선택) — site.config authors 에서 선택. 비면 리더뷰에서 기본 작성자 표시 */
  const authorsField = (
        <div className={es.row}>
          <div className={es.field} style={{ gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
              <label className={es.fieldLabel}>{language === "en" ? "Authors" : "작성자"}</label>
              <a href="/admin/settings?tab=account" target="_blank" rel="noopener noreferrer" className={styles.manageLink}>
                {language === "en" ? "Manage authors" : "작성자 관리"}
                <ExternalLink size={12} />
              </a>
            </div>
            <div className={styles.authorSelect}>
              {authorChips.length > 0 ? (
                authorChips.map((a, i) => {
                  const ids = metaForm.author_ids ?? [];
                  const actualSelected = ids.includes(a.id);
                  // 미할당(빈 배열)이면 기본 작성자(첫 항목)를 선택된 것처럼 표시 — 리더뷰 fallback 과 일치
                  const showSelected = actualSelected || (ids.length === 0 && i === 0);
                  return (
                    <Pressable
                      key={a.id}
                      className={`${styles.authorChip}${showSelected ? ` ${styles.authorChipSelected}` : ""}`}
                      onClick={() => {
                        const atLeastOne = language === "en"
                          ? "At least one author is required."
                          : "작성자는 최소 한 명이 필요합니다.";
                        if (actualSelected) {
                          const next = ids.filter((x) => x !== a.id);
                          if (next.length === 0) {
                            // 마지막 작성자 해제 → 유효 작성자 0 방지 (리더뷰는 기본 작성자로 fallback)
                            showToast(atLeastOne, "info");
                            return;
                          }
                          updateField("author_ids", next);
                        } else if (showSelected) {
                          // ids 빈 상태에서 fallback 표시된 기본 작성자 해제 시도 — 유효 작성자 0 이 되므로 차단
                          showToast(atLeastOne, "info");
                        } else {
                          updateField("author_ids", [...ids, a.id]);
                        }
                      }}
                    >
                      <AuthorAvatar value={a.avatar} name={a.name} size={22} className={styles.authorChipAvatar} />
                      <span>{a.name}</span>
                    </Pressable>
                  );
                })
              ) : (
                <span className={styles.authorEmpty}>
                  {language === "en" ? "Add authors in settings." : "설정에서 작성자를 추가하세요."}
                </span>
              )}
            </div>
          </div>
        </div>
  );

  const extraItems = useMemo<ExtraItem<PostExtraKey>[]>(() => {
    const empty = <ExtraEmpty>{te("extraEmpty")}</ExtraEmpty>;
    const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return u; } };
    const ids = metaForm.author_ids ?? [];
    // 미할당이면 기본 작성자(첫 칩)가 리더뷰에 나온다 — 편집 칩과 같은 규칙
    const authors = ids.length ? authorChips.filter((a) => ids.includes(a.id)) : authorChips.slice(0, 1);
    const seriesRow = seriesList.find((x) => x.id === metaForm.series_id);
    const works = allWorks.filter((w) => (metaForm.related_work_ids ?? []).includes(w.id));
    return [
      {
        key: "authors",
        title: te("authors"),
        count: authors.length,
        preview: authors.length === 0 ? empty : (
          <>
            {authors.slice(0, 4).map((a) => (
              <span key={a.id} className={styles.extraPreviewChip}>
                <AuthorAvatar value={a.avatar} name={a.name} size={18} className={styles.extraPreviewAvatar} />
                <span className={styles.extraPreviewChipText}>{a.name}</span>
              </span>
            ))}
          </>
        ),
        body: authorsField,
      },
      {
        key: "github",
        title: te("github"),
        count: metaForm.github_url?.trim() ? 1 : 0,
        preview: metaForm.github_url?.trim() ? <span className={styles.extraPreviewChip}><span className={styles.extraPreviewChipText}>{host(metaForm.github_url)}</span></span> : empty,
        body: <PostGithubField form={metaForm} updateField={updateField} />,
      },
      {
        key: "series",
        title: te("series"),
        count: seriesRow ? 1 : 0,
        preview: !seriesRow ? empty : (
          <>
            <span className={styles.extraPreviewLine}>{seriesRow.title}</span>
            <span className={styles.extraPreviewChip}>{te("seriesPosition").replace("{{n}}", String(metaForm.series_order || 1))}</span>
          </>
        ),
        body: (
          <PostSeriesField
            form={metaForm}
            updateField={updateField}
            te={te}
            categories={categories}
            post={post}
            series={{ seriesList, seriesPosts, setSeriesPosts, seriesPostsLoading }}
            onReorderSeriesPosts={queueSeriesOrder}
            seriesSelectMode={seriesSelectMode}
            setSeriesSelectMode={setSeriesSelectMode}
            onSeriesCreated={handleSeriesCreated}
          />
        ),
      },
      {
        key: "works",
        title: te("relatedWorks"),
        count: works.length,
        preview: works.length === 0 ? empty : <>{works.slice(0, 3).map((w) => <span key={w.id} className={styles.extraPreviewLine}>{w.title}</span>)}</>,
        body: <PostRelatedWorksField form={metaForm} updateField={updateField} te={te} allWorks={allWorks} />,
      },
    ];
  // eslint-disable-next-line react-hooks/exhaustive-deps -- authorsField 는 아래 값들로만 바뀐다
  }, [
    hasSavedId, allWorks, authorChips, categories, language, metaForm, post, queueSeriesOrder,
    seriesList, seriesPosts, seriesPostsLoading, seriesSelectMode, setSeriesPosts, te, editorLang, generatingSummary,
    handleGenerateSummary, handleSeriesCreated, isEdit, savedSummary, serviceStatus.aiSummary, serviceStatus.loading,
    updateField,
  ]);
  const [extraOpenKey, setExtraOpenKey] = useState<PostExtraKey | null>(null);

  const handleShowShortcuts = () => openModal(<ShortcutsModalContent />, { id: "shortcuts-help", header: { title: te("shortcutsGuide") }, closeButton: true });

  const imagesSection = useMemo(() => (
    <div className={styles.attachedImagesSection}>
      <ImagePanel
        images={editorImages}
        onSelect={(path) => plateRef.current?.selectImageAt(path)}
        onReorder={(from, to) => plateRef.current?.reorderImage(from, to)}
        onRemove={(path) => plateRef.current?.removeImage(path)}
        onImageUpload={async (file) => {
          const url = await handleImageUpload(file);
          plateRef.current?.insertImageByUrl(url);
          requestAnimationFrame(() => {
            const imgs = plateRef.current?.getImages();
            if (imgs) setEditorImages(imgs);
          });
          return url;
        }}
        onVideoUpload={async (file) => {
          const url = await handleImageUpload(file);
          plateRef.current?.insertMediaByUrl(url);
          requestAnimationFrame(() => {
            const imgs = plateRef.current?.getImages();
            if (imgs) setEditorImages(imgs);
          });
          return url;
        }}
        onBulkInsert={(items) => {
          // 선택 항목을 본문에 복제 삽입 (이미 첨부된 이미지여도 같은 걸 또 추가)
          for (const it of items) {
            if (isVideoMedia(it.mediaType, it.url)) plateRef.current?.insertMediaByUrl(it.url);
            else plateRef.current?.insertImageByUrl(it.url);
          }
          requestAnimationFrame(() => {
            const imgs = plateRef.current?.getImages();
            if (imgs) setEditorImages(imgs);
          });
        }}
        onReinsert={(url, mediaType) => {
          if (isVideoMedia(mediaType, url)) plateRef.current?.insertMediaByUrl(url);
          else plateRef.current?.insertImageByUrl(url);
        }}
        onRemoveDetached={(url) => {
          plateRef.current?.removeDetached(url);
          requestAnimationFrame(() => {
            const imgs = plateRef.current?.getImages();
            if (imgs) setEditorImages(imgs);
          });
        }}
      />
    </div>
  ), [editorImages, handleImageUpload, setEditorImages]);

  /* 속성 패널 — 칸 아래에 SEO 점검. 제목 항목은 본문 위로 가야 해, 앞을 가리는 서랍(좁은 화면)을 닫고 옮긴다.
     메모해 두지 않으면 본문을 칠 때마다 셸이 패널 관찰자를 다시 단다 */
  const sidebar = useMemo(() => function renderSidebar(closeDrawer: () => void) {
    return (
      <>
        {propertiesSection}
        <SeoChecklist
          inline
          className={styles.seoSection}
          data={{
            title: metaForm[titleKey] || metaForm.title,
            slug: metaForm.slug,
            excerpt: metaForm[excerptKey] || metaForm.excerpt,
            cover: metaForm.cover_image,
            autoCover: true,
            category: metaForm.category,
            tagsCount: metaForm.tags?.length ?? 0,
          }}
          onItemClick={(id) => { if (id === "title") closeDrawer(); handleSeoItemClick(id); }}
        />
      </>
    );
  }, [excerptKey, handleSeoItemClick, metaForm, propertiesSection, titleKey]);

  /* 커버 배너 + 페이지 이모지 — 커버가 있으면 topBar 위 최상단(전역 nav 바로 아래), 없으면 제목 위 작은 단추 */
  const hasCover = !!metaForm.cover_image.trim();
  /* 템플릿은 빈 글을 시작할 때만 권한다 — 쓰기 시작한 뒤에는 ⋯ 메뉴에 있다 */
  const bodyBlank = BLANK_BODY.test(form[contentKey]);
  const coverBanner = useMemo(() => (
    <CoverBanner
      compact
      cover={metaForm.cover_image}
      onCoverChange={(url) => updateField("cover_image", url)}
      onUpload={handleCoverUpload}
      emoji={metaForm.icon || null}
      onEmojiChange={(e) => updateField("icon", e ?? "")}
      position={metaForm.cover_position}
      zoom={metaForm.cover_zoom}
      onPositionChange={(n) => updateField("cover_position", n)}
      onZoomChange={(n) => updateField("cover_zoom", n)}
      extraAction={bodyBlank ? { label: te("insertTemplate"), icon: <FilePlus size={14} strokeWidth={2} />, onClick: handleInsertTemplate } : undefined}
    />
  ), [bodyBlank, handleInsertTemplate, te, handleCoverUpload, metaForm.cover_image, metaForm.cover_position, metaForm.cover_zoom, metaForm.icon, updateField]);

  return (
    <>
    <AdminEditorShell
      backHref="/admin/posts"
      backLabel={te("backToPosts")}
      editorLang={editorLang}
      onEditorLangChange={handleEditorLangChange}
      isEdit={isEdit}
      isDirty={isDirty}
      saving={saving || translating}
      deleting={deleting}
      published={form.published}
      onDelete={handleDelete}
      deleteTargetName={post?.title}
      onSaveDraft={() => {
        // 미발행 게시물은 저장 시 발행 여부를 한 번 물어본다 (임시저장=미발행 유지 / 발행하기=바로 발행).
        if (form.published) { handleSave(); return; }
        openModal(
          <ModalConfirm
            desc={language === "ko"
              ? "미발행 상태로 저장됩니다. 지금 발행하시겠어요?"
              : "This will be saved as a draft. Publish it now?"}
            confirmText={language === "ko" ? "발행하기" : "Publish"}
            cancelText={language === "ko" ? "임시저장" : "Save draft"}
            onConfirm={() => handleSave(true)}
            onCancel={() => handleSave(false)}
          />,
          { id: "publish-prompt", header: { title: language === "ko" ? "발행 여부" : "Publish?" } },
        );
      }}
      onPublish={() => handleSave(true)}
      onTogglePublished={isEdit ? () => handleSave(!form.published, { stay: true }) : undefined}
      hidePublish={!form.published}
      onPreview={handlePreview}
      viewHref={form.published && form.slug ? blogHref(`/posts/${form.slug}`) : undefined}
      scheduledAt={form.scheduled_at}
      onScheduledChange={(iso) => updateField("scheduled_at", iso)}
      status={status}
      statusType={statusType}
      statusTimestamp={statusTimestamp}
      error={error}
      labels={shellLabels}
      revisions={dbRevisions.map((r) => ({
        timestamp: r.timestamp,
        title: r.title,
      }))}
      onRevert={handleRevert}
      onRestoreRevision={handleRestoreRevision}
      onLoadRevisionDetail={handleLoadRevisionDetail}
      onDeleteRevision={handleDeleteRevision}
      onRetranslate={serviceStatus.translation ? handleRetranslate : undefined}
      retranslateOptions={retranslateOptions}
      retranslateDisabled={!serviceStatus.loading && !serviceStatus.translation}
      retranslating={translating}
      onGenerateSummary={isEdit || !!savedId.current ? (serviceStatus.aiSummary ? () => void handleGenerateSummary() : undefined) : undefined}
      aiSummaryDisabled={!serviceStatus.loading && !serviceStatus.aiSummary && (isEdit || !!savedId.current)}
      generatingSummary={generatingSummary}
      getCurrentSnapshot={(lang) => {
        const isKo = lang === "ko";
        return {
          title: (isKo ? form.title : form.title_en) || form.title || form.title_en || "",
          excerpt: (isKo ? form.excerpt : form.excerpt_en) || "",
          content: stripHtml((isKo ? form.content : form.content_en) || ""),
          meta: postSnapshotMeta(form, seriesList, authorNameById, lang),
          headerLabels: { title: isKo ? "제목" : "Title", excerpt: isKo ? "요약" : "Excerpt" },
        };
      }}
      sidebar={sidebar}
      wide={
        /* 추가 정보는 넓어야 편해 속성 패널 옆이 아니라 2단 아래 전체 폭에 둔다(작업물 편집기와 같다) */
        <div className={styles.extraSections}>
          <h2 className={styles.extraTitle}>{te("additionalInfo")}</h2>
          <ExtraSummary items={extraItems} open={extraOpenKey} onOpenChange={setExtraOpenKey} />
        </div>
      }
      coverSlot={hasCover ? coverBanner : <div className={styles.noCover} />}
    >
      {presenceOthers > 0 && (
        <div className={styles.presenceBanner} role="status">
          <AlertTriangle size={14} />
          <span>{language === "ko"
            ? "다른 기기·탭에서 이 글을 편집 중이에요. 동시에 저장하면 충돌할 수 있어요."
            : "This post is being edited on another device or tab — saving at the same time may conflict."}</span>
        </div>
      )}
      {!hasCover && coverBanner}
      {metaSection}

      <div className={styles.editorSection}>
        {contentFieldError && <p className={styles.fieldError} role="alert">{te("contentRequired")}</p>}
        <div className={styles.editorPage} data-required="content">
          <Editor
            key={editorLang}
            value={form[contentKey]}
            onChange={(v) => {
              updateField(contentKey, v);
              // 이미지 목록 동기화
              requestAnimationFrame(() => {
                const imgs = plateRef.current?.getImages();
                if (imgs) setEditorImages(imgs);
              });
            }}
            onImageUpload={handleImageUpload}
            editorRef={plateRef}
            postLang={editorLang}
            layout="page"
            onInsertTemplate={handleInsertTemplate}
            onShowShortcuts={handleShowShortcuts}
          />
        </div>
      </div>

      {/* ── 첨부 이미지 패널 — 본문에 넣은(또는 뺐다 되돌릴) 이미지가 있을 때만 ── */}
      {editorImages.length > 0 && imagesSection}

    </AdminEditorShell>
    {/* 초안 복원 모달 확인 동안 사용자 인터랙션 차단 — 모달이 늦게 떠도 그 사이 편집/이동 못하게 */}
    {!revisionsLoaded && (
      <InputBlocker />
    )}
</>
  );
}

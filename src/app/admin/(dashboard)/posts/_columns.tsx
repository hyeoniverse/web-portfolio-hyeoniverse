import { blogHref } from "@/lib/siteHosts";
import { CalendarPlus, Download, Eye, EyeOff, ExternalLink, Pencil, RotateCcw, Trash2 } from "@/components/icons";
import type { TFunction } from "@/providers/LanguageProvider";
import T from "@/components/ui/T";
import StatusBadge from "@/components/ui/StatusBadge/StatusBadge";
import HighlightedText from "@/components/ui/HighlightedText";
import { formatPostTitle } from "@/utils/post";
import { SITE_TIME_ZONE } from "@/constants";
import { IMAGE_FALLBACK_SRC } from "@/lib/imageFallback";
import MediaThumb from "@/components/admin/MediaThumb";
import type { RowMenuItem } from "@/components/admin/AdminTable/RowActionsMenu";
import EditableRowNumber from "@/components/admin/AdminTable/EditableRowNumber";
import {
  adminTableStyles as ts,
  type AdminTableColumn,
} from "@/components/admin/AdminTable/AdminTable";
import { subTableStyles as st, type SubTableColumn } from "@/components/admin/SubTable/SubTable";
import type { Post, Series } from "@/types/post";
import type { BilingualCategory } from "@/hooks/useCategories";
import { translateCategory } from "@/hooks/useCategories";
import styles from "./AdminPosts.module.css";
import Pressable from "@/components/ui/Pressable";


/** 발행된 글은 공개 상세로, 임시저장은 관리자 미리보기로 — 표의 보기 아이콘과 ⋯ 메뉴가 함께 쓴다 */
function postView(t: TFunction, post: Post) {
  const live = post.published && post.slug;
  return {
    href: live ? blogHref(`/posts/${post.slug}`) : `/admin/posts/preview?fetch=${encodeURIComponent(post.id)}`,
    label: t(live ? "admin.posts.viewDetail" : "admin.posts.previewDraft"),
  };
}

const isScheduled = (post: Post) =>
  !post.published && !!post.scheduled_at && new Date(post.scheduled_at).getTime() > Date.now();

/** 좁은 화면 ⋯ 메뉴 — 넓은 화면에서 열로 있는 보기와 발행 전환. 예약된 글은 표에서도 배지를 누를 수 없다 */
export function createPostRowMenu(t: TFunction, onTogglePublished: (post: Post) => void) {
  return (post: Post): RowMenuItem[] => [
    { key: "view", icon: <ExternalLink size={14} />, ...postView(t, post) },
    ...(isScheduled(post) ? [] : [{
      key: "publish",
      icon: post.published ? <EyeOff size={14} /> : <Eye size={14} />,
      label: t(post.published ? "admin.posts.unpublishedTooltip" : "admin.posts.publishedTooltip"),
      onClick: () => onTogglePublished(post),
    }]),
  ];
}

export function createPostColumns(t: TFunction, onTogglePublished?: (post: Post) => void): AdminTableColumn<Post>[] {
  return [
    {
      key: "thumb",
      label: t("admin.posts.tableThumb"),
      className: ts.colThumbWrap,
      render: (post) => (
        <div className={ts.colThumb}>
          {/* 커버가 없어도 깨졌을 때와 같은 공용 대체 이미지(lib/imageFallback) */}
            <MediaThumb src={post.cover_image || IMAGE_FALLBACK_SRC} fill sizes="128px" unoptimized={false} className={ts.thumbImg} />
        </div>
      ),
      skeletonWidth: "64px",
      skeletonShape: "box",
    },
    {
      key: "title",
      label: t("admin.posts.tableTitle"),
      className: ts.colTitle,
      render: (post) => <HighlightedText text={formatPostTitle(post) || t("admin.posts.untitled")} />,
      skeletonWidth: "75%",
    },
    {
      key: "view",
      label: "",
      className: ts.colView,
      /* 발행된 글은 공개 상세로, 임시저장은 같은 자리 같은 아이콘으로 관리자 미리보기를 새 창에 연다(툴팁으로 가른다) — 작업물 목록과 같다 */
      render: (post) => {
        const { href, label } = postView(t, post);
        return (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={ts.viewBtn}
            title={label}
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
          >
            <ExternalLink size={14} strokeWidth={1.5} />
          </a>
        );
      },
      skeletonWidth: "20px",
    },
    {
      key: "date",
      label: t("admin.posts.tableDate"),
      className: ts.colMeta,
      /* 언어 · 시간대를 고정한다 — 기본값(실행 환경)을 따르면 서버(UTC · en-US)와 브라우저(ko-KR)가 서로 다른 글자로 그려
         하이드레이션이 깨졌다(8/7/2026 ↔ 2026. 8. 7.) */
      render: (post) => new Date(post.created_at).toLocaleDateString("ko-KR", { timeZone: SITE_TIME_ZONE }),
      skeletonWidth: "80px",
    },
    {
      key: "views",
      label: t("admin.posts.tableViews"),
      className: ts.colMono,
      narrowLabel: true,
      render: (post) => String(post.view_count),
      skeletonWidth: "30px",
    },
    {
      key: "status",
      label: t("admin.posts.tableStatus"),
      className: `${ts.colMeta} ${ts.colStatus}`,
      render: (post) => {
        if (isScheduled(post)) {
          return (
            <StatusBadge variant="scheduled" title={post.scheduled_at ?? ""}>
              {t("admin.posts.scheduled") || "Scheduled"}
            </StatusBadge>
          );
        }
        // 클릭 토글 — 발행/미발행 전환. onTogglePublished 없으면 정적 배지.
        if (!onTogglePublished) {
          return (
            <StatusBadge variant={post.published ? "published" : "draft"}>
              {post.published ? <T k="admin.posts.published" /> : <T k="admin.posts.draft" />}
            </StatusBadge>
          );
        }
        return (
          <StatusBadge
            variant={post.published ? "published" : "draft"}
            onClick={(e) => { e.stopPropagation(); onTogglePublished(post); }}
            title={post.published ? t("admin.posts.clickToUnpublish") : t("admin.posts.clickToPublish")}
          >
            {post.published ? <T k="admin.posts.published" /> : <T k="admin.posts.draft" />}
          </StatusBadge>
        );
      },
      skeletonWidth: "50px",
    },
  ];
}

export function createTrashRowMenu(
  t: TFunction,
  handleRestore: (id: string) => void,
  handlePurge: (id: string, title: string) => void,
  handleExtend: (id: string) => void,
) {
  return (post: Post): RowMenuItem[] => [
    { key: "restore", icon: <RotateCcw size={14} />, label: t("admin.posts.trashRestore"), onClick: () => handleRestore(post.id) },
    { key: "extend", icon: <CalendarPlus size={14} />, label: t("admin.posts.trashExtend"), onClick: () => handleExtend(post.id) },
    { key: "purge", icon: <Trash2 size={14} />, label: t("admin.posts.trashPurge"), danger: true, onClick: () => handlePurge(post.id, formatPostTitle(post) || t("admin.posts.untitled")) },
  ];
}

export function createSeriesRowMenu(t: TFunction, handleDeleteSeries: (s: Series) => void, handleExportSeries: (seriesId: string) => void) {
  return (s: Series): RowMenuItem[] => [
    { key: "edit", icon: <Pencil size={14} />, label: t("admin.posts.edit"), href: `/admin/settings?tab=content&sub=posts&series=${s.id}` },
    { key: "export", icon: <Download size={14} />, label: t("admin.posts.exportMd"), onClick: () => handleExportSeries(s.id) },
    { key: "delete", icon: <Trash2 size={14} />, label: t("admin.posts.delete"), danger: true, onClick: () => handleDeleteSeries(s) },
  ];
}

export function createTrashColumns(
  t: TFunction,
  getDaysLeft: (deletedAt: string, purgeAfter?: string | null) => number,
  handleRestore: (id: string) => void,
  handlePurge: (id: string, title: string) => void,
  handleExtend: (id: string) => void,
): SubTableColumn<Post>[] {
  return [
    {
      key: "num",
      label: "#",
      className: `${st.colMeta} ${st.colNum}`,
      render: (post) => <span>{post.post_number ?? "—"}</span>,
      skeletonWidth: "24px",
    },
    {
      key: "thumb",
      label: t("admin.posts.tableThumb"),
      className: st.colThumbWrap,
      render: (post) => (
        <div className={st.colThumb}>
          {/* 커버가 없어도 깨졌을 때와 같은 공용 대체 이미지(lib/imageFallback) */}
            <MediaThumb src={post.cover_image || IMAGE_FALLBACK_SRC} fill sizes="128px" unoptimized={false} className={st.thumbImg} />
        </div>
      ),
      skeletonWidth: "64px",
    },
    {
      key: "title",
      label: t("admin.posts.tableTitle"),
      className: st.colTitle,
      render: (post) => formatPostTitle(post) || t("admin.posts.untitled"),
      skeletonWidth: "60%",
    },
    {
      key: "daysLeft",
      label: t("admin.posts.trashDaysLeftLabel"),
      className: st.colMeta,
      render: (post) => {
        const daysLeft = getDaysLeft(post.deleted_at!, post.purge_after);
        return (
          <span className={st.colDaysLeft}>
            <span className={daysLeft <= 7 ? st.accentText : ""}>{daysLeft}<T k="admin.posts.trashDaysLeftUnit" /></span>
            <span className={st.colDaysSub}><T k="admin.posts.trashAutoDeleteShort" /></span>
          </span>
        );
      },
    },
    {
      key: "actions",
      label: t("admin.posts.actions"),
      className: st.colActions,
      render: (post) => (
        <>
          <Pressable className={st.actionBtn} onClick={() => handleRestore(post.id)}>
            <T k="admin.posts.trashRestore" />
          </Pressable>
          <Pressable className={st.actionBtn} onClick={() => handleExtend(post.id)} title={t("admin.posts.trashExtendTip")}>
            <T k="admin.posts.trashExtend" />
          </Pressable>
          <Pressable className={st.dangerBtn} onClick={() => handlePurge(post.id, formatPostTitle(post) || t("admin.posts.untitled"))}>
            <T k="admin.posts.trashPurge" />
          </Pressable>
        </>
      ),
    },
  ];
}

export function createSeriesColumns(
  t: TFunction,
  handleDeleteSeries: (s: Series) => void,
  handleExportSeries?: (seriesId: string) => void,
  language: "ko" | "en" = "ko",
  categories: BilingualCategory[] = [],
  // 순서(sort_order) 인라인 편집 — 메인 테이블처럼 # 클릭 시 input 으로 위치 변경.
  // 미지정(검색/필터/다른 정렬 중)이면 정적 순번만 표시.
  onReorder?: (s: Series, newOrder: number) => void | Promise<void>,
  rowMax?: number,
): SubTableColumn<Series>[] {
  return [
    {
      key: "num",
      label: "#",
      className: st.colNum,
      render: (s, index) =>
        onReorder ? (
          <EditableRowNumber value={s.sort_order} min={1} max={rowMax} onSave={(n) => onReorder(s, n)} />
        ) : (
          <span style={{ fontFamily: "var(--font-family-code)", fontSize: "var(--font-size-body-sm)", color: "var(--text-tertiary)" }}>{index + 1}</span>
        ),
      skeletonWidth: "20px",
    },
    {
      key: "thumb",
      label: t("admin.posts.tableThumb"),
      className: st.colThumbWrap,
      render: (s) => (
        <div className={st.colThumb}>
          {/* 커버가 없어도 깨졌을 때와 같은 공용 대체 이미지(lib/imageFallback) */}
            <MediaThumb src={s.cover_image || IMAGE_FALLBACK_SRC} fill sizes="128px" className={st.thumbImg} />
        </div>
      ),
      skeletonWidth: "64px",
    },
    {
      key: "title",
      label: t("admin.posts.tableTitle"),
      className: st.colTitle,
      render: (s) => (
        <a
          href={`/admin/settings?tab=content&sub=posts&series=${s.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.seriesRowLink}
        >
          {s.title || t("admin.posts.untitled")}
        </a>
      ),
      skeletonWidth: "60%",
    },
    {
      key: "category",
      label: t("admin.posts.tableCategory"),
      className: st.colMeta,
      render: (s) => s.category ? <span className={styles.seriesRowCat}>{translateCategory(s.category, language, categories)}</span> : <span>—</span>,
    },
    {
      key: "count",
      label: t("admin.posts.tablePostCount"),
      narrowLabel: true,
      className: st.colMeta,
      render: (s) => <span>{s.post_count ?? 0}</span>,
    },
    {
      key: "status",
      label: t("admin.posts.tableStatus"),
      className: `${st.colMeta} ${st.colStatus}`,
      render: (s) => (
        <StatusBadge variant={s.published ? "published" : "draft"}>
          {s.published ? <T k="admin.posts.published" /> : <T k="admin.posts.draft" />}
        </StatusBadge>
      ),
    },
    {
      key: "actions",
      label: t("admin.posts.actions"),
      className: st.colActions,
      render: (s) => (
        <>
          <a
            href={`/admin/settings?tab=content&sub=posts&series=${s.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className={st.actionBtn}
          >
            <T k="admin.posts.edit" />
          </a>
          <Pressable className={st.dangerBtn} onClick={() => handleDeleteSeries(s)}>
            <T k="admin.posts.delete" />
          </Pressable>
          {handleExportSeries && (
            <Pressable className={st.exportIconBtn} title={t("admin.posts.exportMd")} onClick={() => handleExportSeries(s.id)}>
              <Download size={14} />
            </Pressable>
          )}
        </>
      ),
    },
  ];
}

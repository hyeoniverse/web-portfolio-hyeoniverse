"use client";

import { blogHref } from "@/lib/siteHosts";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Trash2, RotateCcw, MessageSquare } from "@/components/icons";
import { useLanguage } from "@/providers/LanguageProvider";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useStaticPageScroll } from "@/hooks/useStaticPageScroll";
import { useModalStore } from "@/stores/modalStore";
import { sendAction, sendActions } from "@/lib/sendAction";
import { ModalConfirm } from "@/components/ui/ModalTemplates";
import T from "@/components/ui/T";
import EmptyState from "@/components/ui/EmptyState/EmptyState";
import LoadError from "@/components/admin/LoadError";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import SearchCapsule from "@/components/ui/SearchCapsule/SearchCapsule";
import Checkbox from "@/components/ui/Checkbox";
import { Skeleton, SkeletonLine, SkeletonPill } from "@/components/ui/Skeleton";
import styles from "./Comments.module.css";
import Pressable from "@/components/ui/Pressable";
import Badge from "@/components/ui/Badge";

interface CommentRow {
  id: string;
  post_id?: string;
  work_id?: string;
  parent_id: string | null;
  nickname: string;
  content: string;
  is_admin: boolean;
  is_deleted: boolean;
  deleted_by: string | null;
  created_at: string;
  source: "posts" | "works";
  target_title: string;
  target_slug: string;
}

type SourceFilter = "all" | "posts" | "works";
type StatusFilter = "active" | "deleted" | "all";

const PAGE_SIZE = 20;

export default function CommentsModerationPage() {
  const { t, language } = useLanguage();
  useStaticPageScroll();
  const { openModal } = useModalStore();

  const [items, setItems] = useState<CommentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [source, setSource] = useState<SourceFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [syntaxMode, setSyntaxMode] = useState<"prefix" | "regex">("prefix");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const beginFetch = useLatestRequest();
  const fetchComments = useCallback(async () => {
    const isLatest = beginFetch();
    setLoading(true);
    const params = new URLSearchParams({
      source,
      status,
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (search) {
      params.set("search", search);
      params.set("syntaxMode", syntaxMode);
    }
    try {
      const res = await fetch(`/api/admin/comments?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!isLatest()) return;
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setLoadFailed(false);
    } catch {
      if (!isLatest()) return;
      setItems([]);
      setTotal(0);
      setLoadFailed(true);
    }
    setLoading(false);
  }, [beginFetch, source, status, search, syntaxMode, page]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  const handleDelete = (id: string, source: "posts" | "works") => {
    openModal(
      <ModalConfirm
        desc={t("admin.comments.deleteDesc")}
        confirmText={t("admin.posts.delete")}
        onConfirm={async () => {
          const path = source === "posts" ? `/api/comments/${id}` : `/api/work-comments/${id}`;
          if (!(await sendAction(path, { method: "DELETE" }, t, t("admin.common.deleteFailed")))) return;
          fetchComments();
          setSelected((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }}
      />,
      { id: "comment-delete", header: { title: t("admin.posts.delete") }, closeButton: true, width: "400px" },
    );
  };

  const handleBulkDelete = () => {
    const ids = [...selected];
    if (ids.length === 0) return;
    openModal(
      <ModalConfirm
        desc={t("admin.comments.bulkDeleteDesc").replace("{{count}}", String(ids.length))}
        confirmText={t("admin.posts.delete")}
        onConfirm={async () => {
          await sendActions(
            ids.map((id) => {
              const item = items.find((i) => i.id === id);
              return { input: item?.source === "works" ? `/api/work-comments/${id}` : `/api/comments/${id}`, init: { method: "DELETE" } };
            }),
            t, t("admin.common.deleteFailed"),
          );
          setSelected(new Set());
          fetchComments();
        }}
      />,
      { id: "comment-bulk-delete", header: { title: t("admin.posts.delete") }, closeButton: true, width: "400px" },
    );
  };

  // 삭제(tombstone) 댓글 복구 — 관리자 전용. 하드 삭제로 사라진 "완전 삭제" 댓글은 대상이 아니다.
  const handleRestore = async (id: string, src: "posts" | "works") => {
    const path = src === "posts" ? `/api/comments/${id}/restore` : `/api/work-comments/${id}/restore`;
    if (await sendAction(path, { method: "POST" }, t, t("admin.common.restoreFailed"))) fetchComments();
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (items.every((i) => selected.has(i.id))) {
      setSelected(new Set());
    } else {
      setSelected(new Set(items.map((i) => i.id)));
    }
  };

  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id));
  const someSelected = items.some((i) => selected.has(i.id)) && !allSelected;

  const fmtDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString(language === "ko" ? "ko-KR" : "en-US", {
        year: "numeric", month: "short", day: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: false,
      });
    } catch { return iso; }
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <MessageSquare size={26} strokeWidth={1.6} aria-hidden className={styles.titleIcon} />
          <T k="admin.comments.title" />
        </h1>
      </header>

      {/* ── Filters ── */}
      <div className={styles.filters}>
        <Select
          value={source}
          options={[
            { value: "all", label: t("admin.comments.sourceAll") },
            { value: "posts", label: t("admin.comments.sourcePosts") },
            { value: "works", label: t("admin.comments.sourceWorks") },
          ]}
          onChange={(v) => { setSource(v as SourceFilter); setPage(1); }}
        />
        <Select
          value={status}
          options={[
            { value: "active", label: t("admin.comments.statusActive") },
            { value: "deleted", label: t("admin.comments.statusDeleted") },
            { value: "all", label: t("admin.comments.statusAll") },
          ]}
          onChange={(v) => { setStatus(v as StatusFilter); setPage(1); }}
        />
        <form className={styles.searchForm} onSubmit={handleSearch}>
          <SearchCapsule
            search={searchInput}
            onSearchChange={setSearchInput}
            placeholder={t("admin.comments.searchPlaceholder")}
            onSearchOptionsChange={(opts) => setSyntaxMode(opts.syntaxMode)}
          />
          <Button type="submit" variant="ghost">
            <T k="admin.comments.search" />
          </Button>
        </form>
      </div>

      {/* ── Bulk bar ── */}
      {selected.size > 0 && (
        <div className={styles.bulkBar}>
          <span>{t("admin.comments.selectedCount").replace("{{count}}", String(selected.size))}</span>
          <Button variant="outline" tone="danger" onClick={handleBulkDelete}>
            <T k="admin.posts.delete" />
          </Button>
          <Pressable className={styles.bulkCancelBtn} onClick={() => setSelected(new Set())} aria-label={t("admin.common.clearSelection")}>✕</Pressable>
        </div>
      )}

      {/* ── Table ── */}
      <div className={styles.tableHeader}>
        <span className={styles.colCheck}>
          <Checkbox checked={allSelected} indeterminate={someSelected} onChange={toggleSelectAll} shape="square" />
        </span>
        <span><T k="admin.comments.colSource" /></span>
        <span><T k="admin.comments.colAuthor" /></span>
        <span><T k="admin.comments.colContent" /></span>
        <span><T k="admin.comments.colTarget" /></span>
        <span><T k="admin.comments.colDate" /></span>
        <span></span>
      </div>

      {loading ? (
        <div className={styles.list} aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={styles.row}>
              <Skeleton width={16} height={16} borderRadius="var(--radius-full)" />
              <SkeletonPill width={48} height={20} />
              <SkeletonLine width={80} />
              <SkeletonLine width={`${85 - (i % 3) * 8}%`} />
              <SkeletonLine width={120} height="var(--skeleton-height-line-sm)" />
              <SkeletonLine width={80} height="var(--skeleton-height-line-sm)" />
              <span />
            </div>
          ))}
        </div>
      ) : loadFailed ? (
        <LoadError onRetry={fetchComments} />
      ) : items.length === 0 ? (
        <EmptyState circle><T k="admin.comments.empty" /></EmptyState>
      ) : (
        <div className={styles.list}>
          {items.map((c) => (
            <div key={c.id} className={`${styles.row} ${c.is_deleted ? styles.rowDeleted : ""}`}>
              <span className={styles.colCheck}>
                <Checkbox checked={selected.has(c.id)} onChange={() => toggleSelect(c.id)} shape="square" />
              </span>
              <Badge tone={c.source === "posts" ? "neutral" : "accent"} className={styles.sourceBadge}>
                {c.source === "posts" ? "Post" : "Work"}
              </Badge>
              <span className={styles.author}>
                {c.is_admin && <Badge tone="accent">Admin</Badge>}
                {c.nickname}
              </span>
              <span className={styles.content}>
                {c.is_deleted ? (
                  <>
                    <em className={styles.deletedNote}>
                      {c.deleted_by === "admin" ? t("admin.comments.deletedByAdmin") : t("admin.comments.deletedBySelf")}
                    </em>
                    {c.content && (
                      <span className={styles.deletedContent}>
                        {c.content.length > 120 ? c.content.slice(0, 120) + "…" : c.content}
                      </span>
                    )}
                  </>
                ) : (
                  c.content.length > 120 ? c.content.slice(0, 120) + "…" : c.content
                )}
              </span>
              <span className={styles.target}>
                {c.target_slug ? (
                  <Link href={c.source === "posts" ? blogHref(`/posts/${c.target_slug}`) : `/works/${c.target_slug}`} className={styles.targetLink}>
                    {c.target_title || "—"}
                  </Link>
                ) : "—"}
              </span>
              <span className={styles.date}>{fmtDate(c.created_at)}</span>
              <span className={styles.actions}>
                {c.is_deleted ? (
                  <Pressable className={styles.restoreBtn} onClick={() => handleRestore(c.id, c.source)} aria-label={t("admin.comments.restore")} title={t("admin.comments.restore")}>
                    <RotateCcw size={14} strokeWidth={1.6} />
                  </Pressable>
                ) : (
                  <Pressable className={styles.deleteBtn} onClick={() => handleDelete(c.id, c.source)} aria-label={t("admin.posts.delete")} title={t("admin.posts.delete")}>
                    <Trash2 size={14} strokeWidth={1.6} />
                  </Pressable>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── Pagination ── */}
      {totalPages > 1 && (
        <div className={styles.pagination}>
          <Button variant="ghost" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            ←
          </Button>
          <span className={styles.pageInfo}>{page} / {totalPages}</span>
          <Button variant="ghost" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            →
          </Button>
        </div>
      )}
    </div>
  );
}

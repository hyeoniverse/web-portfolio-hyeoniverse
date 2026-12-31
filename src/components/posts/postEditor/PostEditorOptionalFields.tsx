"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink } from "@/components/icons";
import Pressable from "@/components/ui/Pressable";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import SeriesInlineEditor from "@/app/admin/(dashboard)/settings/_components/SeriesInlineEditor";
import CoverImageField from "@/components/admin/CoverImageField";
import CoverImagePicker from "../CoverImagePicker";
import RelationPicker from "@/components/admin/RelationPicker";
import SortOrderDragList from "@/components/admin/SortOrderDragList";
import TagNotesEditor from "@/components/admin/TagNotesEditor";
import type { Post, PostFormData, PostMetaForm, Series } from "@/types/post";
import type { BilingualCategory } from "@/hooks/useCategories";
import { adminEditorStyles as es } from "@/components/admin/AdminEditorShell";
import type { usePostSeries } from "@/hooks/usePostSeries";
import styles from "../PostEditor.module.css";

/* 글 속성은 둘로 나뉜다.
   - PostEditorSeoFields: 검색 · 공유에 쓰이는 칸(요약 · 태그 · 커버) — 속성 사이드바. SEO 점검 항목과 같은 칸만 둔다
   - 그 밖(작성자 · 시리즈 · 관련 프로젝트 · GitHub URL · AI 요약)은 본문 아래 "추가 정보" 요약 카드(ExtraSummary — 작업물 편집기와 같다).
     PostSeriesField · PostRelatedWorksField · PostGithubField 가 카드를 펼쳤을 때의 편집기다
   예전엔 둘이 사이드바 한 곳에 접힌 "선택 입력"으로 섞여 있어, SEO 에 필요한 칸을 찾으려면 펼쳐서 훑어야 했다. */

type UpdateField = <K extends keyof PostFormData>(key: K, value: PostFormData[K]) => void;

/** 사이드바 — 요약 · 태그(커버는 맨 위의 PostEditorCoverField) */
export function PostEditorSeoFields({
  form,
  updateField,
  te,
  tagDescriptions,
  setForm,
  allTagSuggestions,
  excerptKey,
  tag,
}: {
  /** 본문을 뺀 폼 — 이 섹션은 본문을 쓰지 않는다. 본문을 칠 때는 같은 객체라 다시 그리지 않는다 */
  form: PostMetaForm;
  updateField: UpdateField;
  te: (key: string) => string;
  /** 설정의 태그 설명 — 태그를 더할 때 태그 메모 초기값. PostEditor 가 /api/admin/tags 에서 받는다 */
  tagDescriptions: import("@/config/site.config").SiteConfigData["tagDescriptions"];
  setForm: React.Dispatch<React.SetStateAction<PostFormData>>;
  allTagSuggestions: string[];
  /** 편집 언어에 따라 excerpt / excerpt_en 중 어느 필드를 쓸지 */
  excerptKey: "excerpt" | "excerpt_en";
  tag: ReturnType<typeof import("@/hooks/useTagInput").useTagInput>;
}) {
  const addTagWithPreset = useCallback((value?: string) => {
    const raw = (value ?? tag.input).trim().replace(/,/g, "");
    if (!raw || form.tags.includes(raw)) {
      tag.setInput("");
      return;
    }
    /* tagDescriptions 의 description (bilingual) 을 tag_notes 초기값으로 채움 */
    const stored = tagDescriptions?.[raw];
    const meta = stored !== undefined
      ? (() => {
          if (typeof stored === "string") return { description: { ko: stored, en: "" } };
          if ("description" in stored && stored.description) return { description: stored.description };
          // legacy { ko, en } as description
          return { description: { ko: stored.ko ?? "", en: stored.en ?? "" } };
        })()
      : null;
    const presetNote = meta?.description.ko || meta?.description.en
      ? { ko: meta.description.ko, en: meta.description.en }
      : null;
    setForm((prev) => ({
      ...prev,
      tags: [...prev.tags, raw],
      tag_notes: presetNote
        ? { ...(prev.tag_notes ?? {}), [raw]: presetNote }
        : prev.tag_notes,
    }));
    tag.setInput("");
  }, [tag, form.tags, tagDescriptions, setForm]);

  return (
    <>
      <div className={es.field} data-seo="excerpt">
        <span id="post-excerpt-label" className={es.fieldLabel}>{te("excerpt")}</span>
        <Textarea
          aria-labelledby="post-excerpt-label"
          textareaClassName={styles.excerptInput}
          value={form[excerptKey]}
          onChange={(v) => updateField(excerptKey, v)}
          placeholder={te("excerptPlaceholder")}
          rows={3}
          maxHint="basic"
        />
      </div>

      <div className={es.field} data-seo="tags">
        <label htmlFor="post-tags" className={es.fieldLabel}>{te("tags")}</label>
        <div>
          <div className={styles.tagInputRow}>
            <Select
              id="post-tags"
              combobox
              value=""
              onChange={() => {}}
              inputValue={tag.input}
              onInputChange={tag.setInput}
              onAdd={(v) => addTagWithPreset(v)}
              options={allTagSuggestions
                .filter((t) => !form.tags.includes(t))
                .map((t) => ({ value: t, label: t }))}
              placeholder={te("tagsPlaceholder")}
            />
            <Pressable className={styles.tagAddBtn} onClick={() => addTagWithPreset()} disabled={!tag.input.trim()}>+</Pressable>
          </div>
          {/* 태그별 설명 — 공통 TagNotesEditor (drag-reorder + ko/en + add/cancel 애니메이션) */}
          <TagNotesEditor
            items={form.tags}
            notes={form.tag_notes ?? {}}
            onItemsChange={(next) => updateField("tags", next)}
            onNotesChange={(next) => updateField("tag_notes", next)}
            prefix="#"
            notePlaceholder={te("tagNotePlaceholder")}
            addLabel={te("tagNoteAddPlaceholder")}
            cancelLabel={te("tagNoteCancel")}
            editLabel={te("tagNoteEdit")}
            removeTitle={te("tagRemove")}
          />
        </div>
      </div>

    </>
  );
}

/** 사이드바 맨 위(slug 위)의 커버 — 목록 · 공유의 얼굴이라 속성 맨 위에 둔다. 커버 피커의 열림/닫힘은 이 칸 안에서만 쓰므로 함께 들고 있다.
 *  닫을 때 바로 unmount 하면 닫는 애니메이션이 보이지 않아, 애니메이션이 끝난 뒤에 내린다. */
export function PostEditorCoverField({
  form,
  updateField,
  te,
  onCoverUpload,
}: {
  form: PostMetaForm;
  updateField: UpdateField;
  te: (key: string) => string;
  onCoverUpload: () => void | Promise<void>;
}) {
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  // 닫는 중 — coverPickerCollapse 애니메이션 (~0.45s) 끝난 뒤 unmount.
  // showCoverPicker 만 false 로 즉시 두면 컴포넌트가 사라져 닫는 애니메이션이 보이지 않음
  const [closingCoverPicker, setClosingCoverPicker] = useState(false);
  const closeCoverPickerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestCloseCoverPicker = useCallback(() => {
    if (closeCoverPickerTimer.current) clearTimeout(closeCoverPickerTimer.current);
    setClosingCoverPicker(true);
    closeCoverPickerTimer.current = setTimeout(() => {
      setShowCoverPicker(false);
      setClosingCoverPicker(false);
      closeCoverPickerTimer.current = null;
    }, 450);
  }, []);
  useEffect(() => () => {
    if (closeCoverPickerTimer.current) clearTimeout(closeCoverPickerTimer.current);
  }, []);

  return (
    <>
      <CoverImageField
        value={form.cover_image}
        onChange={(url) => {
          updateField("cover_image", url);
          if (!url) setShowCoverPicker(false);
        }}
        label={te("coverImage")}
        removeLabel={te("remove")}
        uploadLabel={te("upload")}
        chooseLabel={te("chooseCover")}
        closeLabel={te("closePicker")}
        onUpload={onCoverUpload}
        pickerOpen={showCoverPicker}
        pickerClosing={closingCoverPicker}
        onPickerToggle={() => {
          if (showCoverPicker && !closingCoverPicker) {
            requestCloseCoverPicker();
          } else if (!showCoverPicker) {
            setShowCoverPicker(true);
          }
        }}
        seoId="cover"
      />
      {/* cover_image 세팅 후에도 유지 — AI auto-save 시 picker 가 사라지면 재생성 불가능 */}
      {showCoverPicker && (
        <CoverImagePicker
          onSelect={(url) => {
            updateField("cover_image", url);
            // 선택 직후엔 닫는 애니메이션 없이 즉시 unmount (커버 이미지 미리보기로 전환)
            setShowCoverPicker(false);
            setClosingCoverPicker(false);
          }}
          onClose={requestCloseCoverPicker}
          closing={closingCoverPicker}
          // AI 생성 즉시 form 에 반영 (picker 유지) — 사용자가 "사용" 안 눌러도 자동저장
          onAutoSave={(url) => updateField("cover_image", url)}
          currentUrl={form.cover_image}
          postContext={{
            title: form.title,
            tags: form.tags,
            excerpt: form.excerpt,
          }}
        />
      )}
    </>
  );
}

/** 본문 아래 "추가 정보" 카드의 편집기들 — PostEditor 가 ExtraSummary(작업물 편집기와 같은 요약 카드)에 하나씩 싣는다 */

/** 시리즈 + 이 글의 순서 */
export function PostSeriesField({
  form,
  updateField,
  te,
  categories,
  post,
  series,
  seriesSelectMode,
  setSeriesSelectMode,
  onSeriesCreated,
  onReorderSeriesPosts,
}: {
  form: PostMetaForm;
  updateField: UpdateField;
  te: (key: string) => string;
  categories: BilingualCategory[];
  post?: Post | null;
  /** 시리즈 목록과 선택한 시리즈의 글 — 부모가 usePostSeries 로 들고 있다 */
  series: Pick<ReturnType<typeof usePostSeries>, "seriesList" | "seriesPosts" | "setSeriesPosts" | "seriesPostsLoading">;
  /** 시리즈 안 다른 글의 바뀐 순서를 넘긴다 — 부모가 들고 있다가 이 글을 저장할 때 보낸다(#873) */
  onReorderSeriesPosts: (updates: { id: string; sort_order: number }[]) => void;
  seriesSelectMode: "existing" | "custom";
  setSeriesSelectMode: (v: "existing" | "custom") => void;
  onSeriesCreated: (saved?: Series) => void | Promise<void>;
}) {
  /* 시리즈 순서 목록 — 저장값은 0 부터(설정의 시리즈 편집) 또는 1 부터(이 편집기)일 수 있어, 이 글의 자리는 값이 아니라
     앞선 글의 수로 정한다. 다른 글은 원래 값을 그대로 넘겨, 옮기면 자리와 값이 다른 글을 모두 다시 매긴다(#873) */
  const seriesOthers = useMemo(
    () => series.seriesPosts
      .filter((p) => p.id !== post?.id)
      .map((p) => ({ id: p.id, title: p.title, sort_order: p.series_order }))
      .sort((a, b) => a.sort_order - b.sort_order),
    [series.seriesPosts, post?.id],
  );
  const seriesPosition = seriesOthers.filter((o) => o.sort_order < (form.series_order ?? 0)).length + 1;

  /* 넓으면 두 칸(선택 | 순서), 좁으면 위아래. 두 칸의 머리 줄(라벨 + 28px 단추)이 같은 높이라 나란히 맞는다.
     시리즈를 고르기 전에는 선택 칸 하나만 — 순서 칸이 생기면 옆으로 붙는다 */
  return (
      <div className={styles.seriesGrid}>
        <div className={es.field}>
          <div className={styles.seriesHead}>
            <span id="post-series-label" className={es.fieldLabel}>{te("seriesSelect")}</span>
            <a href="/admin/settings?tab=content&sub=posts" target="_blank" rel="noopener noreferrer" className={styles.manageLink}>
              {te("seriesManage")}
              <ExternalLink size={12} />
            </a>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {seriesSelectMode === "custom" ? (
              <motion.div
                key="custom"
                initial={{ height: 0 }}
                animate={{ height: "auto" }}
                exit={{ height: 0 }}
                transition={{ duration: 0.32, ease: [0.4, 0, 0.2, 1] }}
                style={{ overflow: "hidden" }}
              >
                <SeriesInlineEditor
                  series={null}
                  categories={categories}
                  onSave={onSeriesCreated}
                  onCancel={() => setSeriesSelectMode("existing")}
                />
              </motion.div>
            ) : (
              <motion.div
                key="existing"
                initial={{ height: 0 }}
                animate={{ height: "auto" }}
                exit={{ height: 0 }}
                transition={{ duration: 0.32, ease: [0.4, 0, 0.2, 1] }}
                style={{ overflow: "hidden" }}
              >
                <Select
                  width="full"
                  labelledBy="post-series-label"
                  value={form.series_id ?? ""}
                  options={[
                    { value: "", label: te("seriesNone") },
                    { value: "__custom__", label: te("customSeries") },
                    ...series.seriesList.map((s) => ({ value: s.id, label: `${s.title} (${s.post_count ?? 0})` })),
                  ]}
                  onChange={(v) => {
                    if (v === "__custom__") {
                      setSeriesSelectMode("custom");
                      updateField("series_id", null);
                      return;
                    }
                    setSeriesSelectMode("existing");
                    updateField("series_id", v || null);
                    // 시리즈 카테고리를 글에 상속하지 않음 — 글은 각자 카테고리를 가진다(도출 모델)
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <p className={styles.extraHint}>{te("seriesHint")}</p>
        </div>
        {form.series_id ? (
          series.seriesPostsLoading ? (
            <div className={es.field} style={{ opacity: 0.5 }}>
              <div className={styles.seriesHead}>
                <span className={es.fieldLabel}>{te("seriesOrder")}</span>
              </div>
              <div className={styles.seriesOrderSkeleton}>
                {[1, 2, 3].map((i) => (
                  <span key={i} className={styles.seriesOrderSkeletonRow} />
                ))}
              </div>
            </div>
          ) : (
            <SortOrderDragList
              label={te("seriesOrder")}
              currentTitle={form.title || te("currentPost")}
              currentOrder={seriesPosition}
              otherItems={seriesOthers}
              onChange={(newOrder, otherUpdates) => {
                updateField("series_order", newOrder);
                if (otherUpdates.length) {
                  series.setSeriesPosts((prev) => prev.map((p) => {
                    const u = otherUpdates.find((x) => x.id === p.id);
                    return u ? { ...p, series_order: u.sort_order } : p;
                  }));
                  onReorderSeriesPosts(otherUpdates);
                }
              }}
            />
          )
        ) : null}
      </div>
  );
}

/** 관련 프로젝트 */
export function PostRelatedWorksField({
  form,
  updateField,
  te,
  allWorks,
}: {
  form: PostMetaForm;
  updateField: UpdateField;
  te: (key: string) => string;
  allWorks: Array<{ id: string; title: string; year: string; image: string; published: boolean; categories_ko?: string[] }>;
}) {
  return (
        <div className={es.field}>
          {/* 카드 제목 · 개수가 위에 있어 라벨 · '선택 없음' 대신 안내 한 줄 — 작업물 편집기의 관련 글과 같은 모양 */}
          <p className={styles.extraHint}>{te("relatedWorksHint")}</p>
          <RelationPicker
            className={styles.relationPicker}
            items={allWorks}
            selectedIds={form.related_work_ids ?? []}
            onChange={(ids) => updateField("related_work_ids", ids)}
            getId={(w) => w.id}
            getTitle={(w) => w.title}
            getMeta={(w) => w.year}
            getThumb={(w) => w.image}
            getStatus={(w) => (w.published ? "published" : "draft")}
            searchPlaceholder={te("relatedWorksSearch")}
            searchInputPlaceholder={te("relatedWorksSearchInput")}
            noResultsText={te("relatedWorksNoResults")}
            emptyText={te("relatedWorksEmpty")}
          />
        </div>
  );
}

/** GitHub URL */
export function PostGithubField({ form, updateField }: { form: PostMetaForm; updateField: UpdateField }) {
  return (
        <div className={es.field}>
          <label htmlFor="post-github" className={es.fieldLabel}>GitHub URL</label>
          <input
            id="post-github"
            className={es.fieldInput}
            type="url"
            value={form.github_url}
            onChange={(e) => updateField("github_url", e.target.value)}
            placeholder="https://github.com/..."
          />
        </div>
  );
}

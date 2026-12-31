"use client";

import { Check, AlertTriangle, ChevronRight } from "@/components/icons";
import { useLanguage } from "@/providers/LanguageProvider";
import styles from "./SeoChecklist.module.css";
import Pressable from "@/components/ui/Pressable";

/** 게시물·작품 편집 시 SEO/메타 필드 누락 점검 — 속성 패널의 칸 아래에 펼쳐 둔다.
 *  통과 항목은 subtle, 미통과/경고만 prominent 로 (Card hierarchy 강화). */
interface SeoCheckData {
  title?: string;
  slug?: string;
  excerpt?: string;
  cover?: string;
  /** 커버가 없을 때 공유 카드를 제목으로 자동으로 그리는가(글) — 통과로 세지는 않고, 대신 쓰인다는 안내만 붙인다 */
  autoCover?: boolean;
  category?: string;
  tagsCount?: number;
}

export type SeoCheckId = "title" | "slug" | "excerpt" | "cover" | "category" | "tags";

interface SeoChecklistProps {
  data: SeoCheckData;
  /** 항목 클릭 시 호출 — 해당 필드로 스크롤 등의 동작을 부모가 담당 */
  onItemClick?: (id: SeoCheckId) => void;
  className?: string;
}

export default function SeoChecklist({ data, onItemClick, className }: SeoChecklistProps) {
  const { t } = useLanguage();

  const checks: { id: SeoCheckId; label: string; ok: boolean; warn?: boolean; hint?: string }[] = [
    {
      id: "title",
      label: t("admin.seoChecklist.title"),
      ok: !!(data.title && data.title.trim().length > 0),
    },
    {
      id: "slug",
      label: t("admin.seoChecklist.slug"),
      ok: !!(data.slug && /^[a-z0-9-]+$/i.test(data.slug)),
      warn: !!(data.slug && !/^[a-z0-9-]+$/i.test(data.slug)),
      hint: data.slug && !/^[a-z0-9-]+$/i.test(data.slug)
        ? t("admin.seoChecklist.slugHint")
        : undefined,
    },
    {
      id: "excerpt",
      label: t("admin.seoChecklist.excerpt"),
      ok: !!(data.excerpt && data.excerpt.trim().length >= 30),
      warn: !!(data.excerpt && data.excerpt.trim().length > 0 && data.excerpt.trim().length < 30),
      hint: data.excerpt && data.excerpt.trim().length < 30 && data.excerpt.trim().length > 0
        ? t("admin.seoChecklist.excerptShort")
        : undefined,
    },
    {
      id: "cover",
      label: t("admin.seoChecklist.cover"),
      ok: !!data.cover,
      // 제목 카드는 비상용이다 — 검색 · 공유에서 눈에 띄는 건 직접 고른 커버라 점수는 그대로 두고 알려만 준다
      warn: !data.cover && !!data.autoCover,
      hint: !data.cover && data.autoCover ? t("admin.seoChecklist.coverAutoHint") : undefined,
    },
    {
      id: "category",
      label: t("admin.seoChecklist.category"),
      ok: !!data.category,
    },
    {
      id: "tags",
      label: t("admin.seoChecklist.tags"),
      ok: (data.tagsCount ?? 0) > 0,
    },
  ];

  const passed = checks.filter((c) => c.ok).length;
  const total = checks.length;

  // 미통과 + 경고 (강조), 통과 (subtle)
  const issues = checks.filter((c) => !c.ok);
  const passedItems = checks.filter((c) => c.ok);

  /* 미통과 항목 — prominent */
  const issueList = issues.length > 0 && (
    <ul className={styles.panelList}>
      {issues.map((c) => {
        const state = c.warn ? "warn" : "fail";
        const inner = (
          <>
            <span className={`${styles.panelIcon} ${styles[`item-${state}`]}`} aria-hidden>
              {c.warn ? <AlertTriangle size={11} strokeWidth={2.5} /> : <span className={styles.iconDot} />}
            </span>
            <span className={styles.panelLabel}>{c.label}</span>
            {c.hint && <span className={styles.panelHint}>{c.hint}</span>}
            {onItemClick && <ChevronRight className={styles.panelArrow} size={12} strokeWidth={2} />}
          </>
        );
        return (
          <li key={c.id}>
            {onItemClick ? (
              <Pressable
                className={`${styles.panelItem} ${styles.panelItemActive}`}
                onClick={() => { onItemClick(c.id); }}
              >
                {inner}
              </Pressable>
            ) : (
              <div className={styles.panelItem}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );

  /* 통과 항목 — subtle (✓ + 라벨만) */
  const passedList = passedItems.length > 0 && (
    <div className={styles.panelPassed}>
      <span className={styles.panelPassedLabel}>
        {t("admin.seoChecklist.completed")}
      </span>
      <ul className={styles.panelPassedList}>
        {passedItems.map((c) => {
          const inner = (
            <>
              <Check size={10} strokeWidth={3} className={styles.panelPassedCheck} />
              <span>{c.label}</span>
            </>
          );
          return (
            <li key={c.id} className={styles.panelPassedLi}>
              {onItemClick ? (
                <Pressable
                  className={`${styles.panelPassedItem} ${styles.panelPassedBtn}`}
                  onClick={() => { onItemClick(c.id); }}
                >
                  {inner}
                </Pressable>
              ) : (
                <span className={styles.panelPassedItem}>{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <section className={`${styles.inline} ${className ?? ""}`} aria-label={t("admin.seoChecklist.heading")}>
      <div className={styles.inlineHead}>
        <span>{t("admin.seoChecklist.heading")}</span>
        <span className={styles.inlineScore}>{passed}/{total}</span>
      </div>
      {issueList}
      {passedList}
    </section>
  );
}

"use client";

import { useState } from "react";
import { Check, AlertTriangle, ChevronRight } from "@/components/icons";
import { useLanguage } from "@/providers/LanguageProvider";
import styles from "./SeoChecklist.module.css";
import Pressable from "@/components/ui/Pressable";
import Popover from "@/components/ui/Popover";
import { fillCount } from "@/utils/format";

/** 게시물·작품 편집 시 SEO/메타 필드 누락 점검 — 속성 패널 맨 아래에 고정한 배지. 누르면 항목이 펼쳐진다.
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
  onItemClick: (id: SeoCheckId) => void;
}

export default function SeoChecklist({ data, onItemClick }: SeoChecklistProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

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
  const score = Math.round((passed / total) * 100);
  const tone = passed === total ? styles.toneFull : styles.toneOpen;

  // 미통과 + 경고 (강조), 통과 (subtle)
  const issues = checks.filter((c) => !c.ok);
  const passedItems = checks.filter((c) => c.ok);

  /* 메뉴를 먼저 닫고 옮긴다 — 닫으면서 배지로 돌아간 초점을 그 칸이 다시 받는다 */
  const go = (id: SeoCheckId, close: () => void) => { close(); onItemClick(id); };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      placement="top-end"
      offset={8}
      contentClassName={styles.panel}
      trigger={
        <Pressable
          className={`${styles.pill} ${tone}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${t("admin.seoChecklist.heading")} ${passed}/${total}`}
        >
          <span className={styles.pillLabel}>SEO</span>
          <span className={styles.pillScore}>
            <span className={styles.pillScoreCount}>{passed}</span>
            <span className={styles.pillScoreSep}>/</span>
            <span>{total}</span>
          </span>
          <span className={styles.pillRing} style={{ "--p": score } as React.CSSProperties} aria-hidden />
        </Pressable>
      }
    >
      {({ close }) => (
        <section aria-label={t("admin.seoChecklist.dialogLabel")}>
          <div className={`${styles.panelHeader} ${tone}`}>
            <div className={styles.panelScore}>
              <span className={styles.panelScoreNum}>{passed}</span>
              <span className={styles.panelScoreTotal}>/{total}</span>
            </div>
            <div className={styles.panelHeaderText}>
              <span className={styles.panelHeaderLabel}>{t("admin.seoChecklist.heading")}</span>
              <span className={styles.panelHeaderStatus}>
                {issues.length === 0 ? t("admin.seoChecklist.statusFull") : fillCount(t, "admin.seoChecklist.status", issues.length)}
              </span>
            </div>
          </div>

          {/* 미통과 항목 — prominent */}
          {issues.length > 0 && (
            <ul className={styles.panelList}>
              {issues.map((c) => (
                <li key={c.id}>
                  <Pressable className={styles.panelItem} onClick={() => go(c.id, close)}>
                    <span className={`${styles.panelIcon} ${c.warn ? styles.itemWarn : styles.itemFail}`} aria-hidden>
                      {c.warn ? <AlertTriangle size={11} strokeWidth={2.5} /> : <span className={styles.iconDot} />}
                    </span>
                    <span className={styles.panelLabel}>{c.label}</span>
                    {c.hint && <span className={styles.panelHint}>{c.hint}</span>}
                    <ChevronRight className={styles.panelArrow} size={12} strokeWidth={2} />
                  </Pressable>
                </li>
              ))}
            </ul>
          )}

          {/* 통과 항목 — subtle (✓ + 라벨만) */}
          {passedItems.length > 0 && (
            <div className={styles.panelPassed}>
              <span className={styles.panelPassedLabel}>{t("admin.seoChecklist.completed")}</span>
              <ul className={styles.panelPassedList}>
                {passedItems.map((c) => (
                  <li key={c.id} className={styles.panelPassedLi}>
                    <Pressable className={styles.panelPassedItem} onClick={() => go(c.id, close)}>
                      <Check size={10} strokeWidth={3} className={styles.panelPassedCheck} />
                      <span>{c.label}</span>
                    </Pressable>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </Popover>
  );
}

"use client";

import { useLanguage } from "@/providers/LanguageProvider";
import type { PublishCounts } from "@/types/common";
import styles from "./PublishCountTitle.module.css";

interface PublishCountTitleProps {
  title: string;
  /** 아직 받지 못했으면 null — 0 으로 보이지 않게 숫자를 그리지 않는다 */
  counts: PublishCounts | null;
}

/** 관리 목록 제목과 개수. 모두 발행했으면 같은 숫자를 두 번 쓰지 않고 전체만 보여 준다. */
export default function PublishCountTitle({ title, counts }: PublishCountTitleProps) {
  const { t } = useLanguage();
  if (!counts) return <>{title}</>;
  const total = t("admin.common.countTotal").replace("{{count}}", String(counts.total));
  const published = t("admin.common.countPublished").replace("{{count}}", String(counts.published));
  return (
    <>
      {title}{" "}
      <span className={styles.counts}>
        {counts.published === counts.total ? total : `${total} · ${published}`}
      </span>
    </>
  );
}

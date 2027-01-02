import type { ReactNode } from "react";
import { SkeletonBlock, SkeletonLine, SkeletonPill } from "@/components/ui/Skeleton";
import styles from "./AdminEditorShell.module.css";

const FIELDS = ["a", "b", "c", "d"];

/** 글 · 작업물을 불러오는 동안의 자리 — 실제 화면과 같은 틀(상단 막대 · 제목 · 내용 · 속성 열)로 그려, 뜬 뒤에 자리가 밀리지 않게 한다 */
export default function EditorSkeleton({ children, titleLabel }: {
  /** 제목 아래 내용 자리 */
  children: ReactNode;
  /** 제목 위에 칸 이름이 있는 화면(작업물) */
  titleLabel?: boolean;
}) {
  return (
    <div className={styles.container} aria-busy="true">
      <div className={styles.noCover} />
      <div className={styles.topBar}>
        <div className={styles.topBarRow}>
          <div className={styles.skeletonNav}>
            <SkeletonLine width={120} height="var(--skeleton-height-line-lg)" />
          </div>
          <div className={styles.skeletonActions}>
            <SkeletonPill width={80} />
            <SkeletonPill width={80} />
          </div>
        </div>
      </div>
      <div className={styles.layout}>
        <div className={styles.main}>
          <SkeletonLine width={96} height="var(--control-height-sm)" />
          <div className={styles.head}>
            <div className={styles.field}>
              {titleLabel && <SkeletonLine width={32} height="var(--size-20)" />}
              <SkeletonBlock width="60%" className={styles.skeletonTitle} />
            </div>
          </div>
          {children}
        </div>
        <div className={styles.skeletonSidebar}>
          {FIELDS.map((f) => (
            <div key={f} className={styles.field}>
              <SkeletonLine width={64} />
              <SkeletonLine width="100%" height="var(--control-height-md)" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

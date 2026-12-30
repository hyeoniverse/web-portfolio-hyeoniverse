"use client";

import { SkeletonBlock, SkeletonLine } from "@/components/ui/Skeleton";
import { List, ListItem, Panel, PanelTitle, Section } from "../components";
import dashStyles from "../Dashboard.module.css";
import local from "./Traffic.module.css";

const styles = { ...dashStyles, ...local };

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Stats({ n }: { n: number }) {
  return (
    <div className={styles.trafficSummary}>
      {range(n).map((i) => (
        <span key={i} className={styles.trafficStat}>
          <span className={styles.trafficStatLabel}>
            <SkeletonLine width={56} height="1lh" />
          </span>
          <span className={styles.trafficStatValue}>
            <SkeletonLine width={72} height="1lh" />
          </span>
        </span>
      ))}
    </div>
  );
}

function Rows({ n }: { n: number }) {
  return (
    <List>
      {range(n).map((i) => (
        <ListItem key={i} layout="grid" className={styles.referrerRow}>
          <span className={styles.referrerSource}>
            <SkeletonLine width={`${80 - (i % 3) * 15}%`} height="1lh" />
          </span>
          <div className={styles.bar} />
          <span className={styles.referrerMeta}>
            <SkeletonLine width={56} height="1lh" />
          </span>
        </ListItem>
      ))}
    </List>
  );
}

function Title() {
  return (
    <PanelTitle>
      <SkeletonLine width={110} height="1lh" />
    </PanelTitle>
  );
}

function ListPanel({ rows, stats = 0 }: { rows: number; stats?: number }) {
  return (
    <Panel className={styles.panelCell}>
      <Title />
      {stats > 0 && <Stats n={stats} />}
      <Rows n={rows} />
    </Panel>
  );
}

function PanelPair({ rows }: { rows: number }) {
  return (
    <Panel variant="grid" className={styles.twoCol}>
      <ListPanel rows={rows} />
      <ListPanel rows={rows} />
    </Panel>
  );
}

/* 불러오는 동안의 자리 — page.tsx 의 구획 순서와 짜임을 그대로 따른다. 줄 몇 개만 두었더니
   데이터가 올 때 푸터가 화면 네 개만큼 밀렸다. 구획을 더하거나 빼면 여기도 맞춘다 */
export default function TrafficSkeleton() {
  return (
    <div aria-hidden>
      <Section>
        <Panel className={styles.panelCell}>
          <Stats n={4} />
        </Panel>
        {/* 방문 추이 */}
        <Panel className={styles.panelCell}>
          <Title />
          <SkeletonBlock height={255} />
        </Panel>
        {/* 페이지별 조회 */}
        <ListPanel stats={4} rows={10} />
        {/* 방문 흐름 */}
        <Panel className={styles.panelCell}>
          <Title />
          <Stats n={2} />
          <PanelPair rows={5} />
          <Rows n={8} />
        </Panel>
        {/* 채널 · 기기 */}
        <PanelPair rows={4} />
        {/* 국가 · 첫 방문 페이지 */}
        <PanelPair rows={5} />
        {/* 검색어 */}
        <ListPanel stats={2} rows={3} />
        {/* IP 분석 */}
        <ListPanel rows={8} />
        {/* 인기 콘텐츠 */}
        <ListPanel rows={5} />
        {/* 방문 시간대 */}
        <Panel className={styles.panelCell}>
          <Title />
          <SkeletonBlock height={240} />
        </Panel>
        {/* UTM */}
        <PanelPair rows={3} />
      </Section>
    </div>
  );
}

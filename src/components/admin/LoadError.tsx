"use client";

import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState/EmptyState";
import T from "@/components/ui/T";

interface Props {
  onRetry: () => void;
  /** 위에 장식 원 — 목록이 화면의 본문일 때. 접이식 패널 안처럼 좁은 곳은 뺀다 */
  circle?: boolean;
}

/** 목록을 불러오지 못했을 때 빈 상태 자리에 놓는다 — "없습니다" 로 보이면 처리할 것이 없다고 오해한다. */
export default function LoadError({ onRetry, circle = true }: Props) {
  return (
    <EmptyState circle={circle}>
      <p role="alert"><T k="admin.common.listLoadFailed" /></p>
      <Button variant="outline" onClick={onRetry}>
        <T k="common.retry" />
      </Button>
    </EmptyState>
  );
}

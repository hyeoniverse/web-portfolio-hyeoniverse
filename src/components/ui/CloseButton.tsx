"use client";

import { type MouseEvent, type PointerEvent, type Ref } from "react";
import CloseIcon from "./CloseIcon";
import { cn } from "@/utils/cn";
import styles from "./CloseButton.module.css";
import Pressable from "@/components/ui/Pressable";
import { useLanguage } from "@/providers/LanguageProvider";

type Size = "xs" | "sm" | "md" | "lg";

interface Props {
  /** 창을 열 때 초점을 이 단추로 옮기는 곳에서 쓴다 */
  ref?: Ref<HTMLButtonElement>;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
  title?: string;
  /** xs (24) | sm (28) | md (32, default) | lg (36) */
  size?: Size;
  className?: string;
  /** 포인터가 × 에 들어오고 나갈 때 — 칩이 라벨에 취소선을 긋는 데 쓴다 */
  onPointerEnter?: (e: PointerEvent<HTMLButtonElement>) => void;
  onPointerLeave?: (e: PointerEvent<HTMLButtonElement>) => void;
}

/** Button wrapping CloseIcon with iconBtn pattern + data-close-trigger.
 *  CloseIcon 의 minus → X morph 는 hover 시 자동 (data-close-trigger).
 */
export default function CloseButton({ ref, onClick, ariaLabel, title, size = "md", className, onPointerEnter, onPointerLeave }: Props) {
  /* 기본 이름은 화면 언어로 — 예전엔 영어 "close" 로 고정이라 한국어 화면에서도 영어로 읽혔다 */
  const { t } = useLanguage();
  return (
    <Pressable
      ref={ref}
      type="button"
      className={cn(styles.btn, styles[size], className)}
      onClick={onClick}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      aria-label={ariaLabel ?? t("common.close")}
      title={title}
      data-close-trigger
    >
      <CloseIcon />
    </Pressable>
  );
}

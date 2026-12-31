"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  Children,
  type ReactNode,
  type CSSProperties,
} from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import styles from "./Banner.module.css";
import Pressable from "@/components/ui/Pressable";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export interface BannerProps {
  children: ReactNode;
  mode?: "default" | "cylinder";
  autoPlay?: boolean;
  interval?: number;
  pauseOnHover?: boolean;
  showArrows?: boolean;
  showDots?: boolean;
  loop?: boolean;
  height?: number | string;
  /** 뷰포트 높이를 폭에서 뽑아(aspect-ratio) 화면 크기와 무관하게 비율을 고정할 때 사용.
   *  주어지면 height 대신 이 값을 쓴다(높이는 auto). min/maxHeight 로 상·하한만 둔다. */
  aspectRatio?: string;
  minHeight?: string;
  maxHeight?: string;
  className?: string;
}

function wrap(index: number, length: number) {
  return ((index % length) + length) % length;
}

export default function Banner({
  children,
  mode = "default",
  autoPlay = true,
  interval = 5000,
  pauseOnHover = true,
  showArrows = true,
  showDots = true,
  loop = true,
  height,
  aspectRatio,
  minHeight,
  maxHeight,
  className,
}: BannerProps) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const isSingle = count <= 1;

  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progressKey, setProgressKey] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /* 기기의 "동작 줄이기"가 켜져 있으면 저절로 넘기지 않는다(3.9-4) — 화살표 · 점으로는 넘긴다 */
  const reduceMotion = useReducedMotion();
  const autoAdvance = autoPlay && !reduceMotion;

  const goTo = useCallback(
    (index: number) => {
      if (isSingle) return;
      const newIdx = loop
        ? wrap(index, count)
        : Math.max(0, Math.min(index, count - 1));
      setCurrent(newIdx);
      setProgressKey((k) => k + 1);
    },
    [count, loop, isSingle],
  );

  const goNext = useCallback(() => goTo(current + 1), [current, goTo]);
  const goPrev = useCallback(() => goTo(current - 1), [current, goTo]);

  useEffect(() => {
    if (isSingle || !autoAdvance || paused) {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      return;
    }
    timerRef.current = setInterval(goNext, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isSingle, autoAdvance, paused, interval, goNext]);

  const viewportStyle: CSSProperties | undefined = aspectRatio
    ? // width 를 명시(definite)해야 aspect-ratio 가 폭→높이로 계산한다. 폭이 auto 면
      // min-height 로 높이가 확정될 때 aspect-ratio 가 거꾸로 높이→폭을 계산해 폭이 화면을 넘친다.
      { width: "100%", aspectRatio, minHeight, maxHeight, height: "auto" }
    : height
      ? { height: typeof height === "number" ? `${height}px` : height }
      : undefined;

  const handleMouseEnter = pauseOnHover ? () => setPaused(true) : undefined;
  const handleMouseLeave = pauseOnHover ? () => setPaused(false) : undefined;

  /* ── Cylinder: 각 슬라이드의 offset 계산 ── */
  const getCylinderOffset = useCallback(
    (i: number) => {
      const diff = ((i - current) % count + count) % count;
      if (diff === 0) return 0;
      if (diff === 1) return 1;
      if (diff === count - 1) return -1;
      return diff <= count / 2 ? 2 : -2;
    },
    [current, count],
  );

  /* ── Single slide ── */
  if (isSingle) {
    return (
      <div className={`${styles.banner} ${className ?? ""}`}>
        <div className={styles.viewport} style={viewportStyle}>
          <div className={styles.slideWrapper}>
            <div className={styles.slideInner}>{slides[0] ?? null}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.banner} ${className ?? ""}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className={styles.viewportWrap}>
        {mode === "default" ? (
          /* ── Default Mode — 모든 슬라이드 동시 렌더 + CSS opacity 전환 ── */
          <div className={styles.viewport} style={viewportStyle}>
            {slides.map((slide, i) => (
              <div
                key={i}
                className={`${styles.slide} ${i === current ? styles.slideActive : ""}`}
                aria-hidden={i !== current}
              >
                {/* 보이지 않는 슬라이드 안의 링크·단추에 초점이 가지 않게 */}
                <div className={styles.slideInner} inert={i !== current}>{slide}</div>
              </div>
            ))}
          </div>
        ) : (
          /* ── Cylinder Mode (3D) — 모든 슬라이드 동시 렌더 ── */
          <div
            className={`${styles.viewport} ${styles.viewport3d}`}
            style={viewportStyle}
          >
            {slides.map((slide, i) => {
              const offset = getCylinderOffset(i);
              const isVisible = Math.abs(offset) <= 1;
              return (
                <motion.div
                  key={i}
                  className={styles.cylinder}
                  initial={false}
                  animate={{
                    x: `${offset * 58}%`,
                    rotateY: offset * -40,
                    scale: offset === 0 ? 1 : 0.78,
                    opacity: isVisible ? 1 : 0,
                    zIndex: offset === 0 ? 2 : isVisible ? 1 : 0,
                  }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                  onClick={
                    offset === -1
                      ? goPrev
                      : offset === 1
                        ? goNext
                        : undefined
                  }
                  data-clickable={offset !== 0 ? "true" : undefined}
                  style={{ pointerEvents: isVisible ? "auto" : "none" }}
                >
                  {/* 가운데가 아닌 슬라이드는 내용 대신 바깥이 눌림(앞뒤로 돌리기)을 받고, 안의 링크는 초점에서 뺀다 */}
                  <div className={styles.slideInner} inert={offset !== 0}>{slide}</div>
                  {offset !== 0 && isVisible && (
                    <div className={styles.cylinderOverlay} />
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* 이전 · 진행 막대 · 다음 — 터치 화면에서는 한 덩어리의 막대, 마우스를 쓰는 화면에서는 화살표만 양옆으로 떨어진다 */}
        <div className={styles.controls}>
          {showArrows && (
            <Pressable
              className={`${styles.arrow} ${styles.arrowPrev}`}
              onClick={goPrev}
              aria-label="Previous slide"
              data-clickable="true"
              data-cursor="prev"
            >
              <ChevronLeft size={16} />
            </Pressable>
          )}
          {showDots && (
            <div className={styles.dots}>
              {slides.map((_, i) => (
                <Pressable
                  key={i}
                  className={`${styles.dot} ${i === current ? styles.dotActive : ""}`}
                  onClick={() => goTo(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  data-clickable="true"
                >
                  <span className={styles.dotBar}>
                  {i === current && autoAdvance && (
                    <motion.div
                      key={progressKey}
                      className={styles.dotFill}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: paused ? 0 : 1 }}
                      transition={{
                        duration: paused ? 0 : interval / 1000,
                        ease: "linear",
                      }}
                    />
                  )}
                  </span>
                </Pressable>
              ))}
            </div>
          )}
          {showArrows && (
            <Pressable
              className={`${styles.arrow} ${styles.arrowNext}`}
              onClick={goNext}
              aria-label="Next slide"
              data-clickable="true"
              data-cursor="next"
            >
              <ChevronRight size={16} />
            </Pressable>
          )}
        </div>
      </div>
    </div>
  );
}

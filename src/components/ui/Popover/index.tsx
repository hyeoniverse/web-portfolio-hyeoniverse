"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { useSyncRef } from "@/hooks/useSyncRef";
import { useHasMounted } from "@/hooks/useHasMounted";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/useIsMobile";
import { cn } from "@/utils/cn";
import { usePortalContainer } from "../portalContainer";
import { usePopoverRef } from "@/hooks/useTopLayer";
import styles from "./Popover.module.css";
import { useSheetDrag } from "@/hooks/useSheetDrag";
import { tabStops, wrapTab } from "@/lib/focusScope";

// "bubble" = Select 식 오른쪽 말풍선(solid 패널 + trigger 를 가리키는 꼬리, trigger 세로 중심 정렬).
// 위치가 아니라 "모양"을 정하는 값 — 별도 shape/variant prop 없이 이 하나로 버블이 된다.
export type PopoverPlacement = "bottom-start" | "bottom-end" | "top-start" | "top-end" | "right-start" | "left-start" | "bubble";

interface PopoverRenderProps {
  close: () => void;
  /** 지금 bottom sheet 로 뜨는 중인가 (responsive + 터치/모바일).
      sheet 는 sheetTitle 로 자기 헤더를 그리므로, 내용 쪽에서 자체 헤더를 그리고 있다면
      이 값으로 접어야 제목이 두 번 뜨지 않는다.
      Popover 가 이미 계산해 둔 판단을 내보내는 것 — 호출부가 useIsMobile 로 같은 조건을
      다시 만들면 Popover 의 판단 기준(responsive 옵션 포함)이 바뀔 때 조용히 어긋난다. */
  isSheet: boolean;
}

interface PopoverProps {
  /** 클릭 시 popover 토글 — 보통 button 하나. ref / onClick 자동 wiring. */
  trigger: ReactNode;
  /** content. close 호출 가능. */
  children: ReactNode | ((p: PopoverRenderProps) => ReactNode);
  placement?: PopoverPlacement;
  /** trigger 와 content 사이 gap (px). */
  offset?: number;
  /** controlled open state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** - "glass"(기본): 반투명 scrim + blur, blend 없음. 색이 정확하고 가독성이 안정적이다.
   *  - "difference": 투명 + blur + 뒤 페이지와 반전 합성. 밑에 뭐가 깔리든 대비가 자동으로 잡힌다.
   *    콘텐츠는 filter: invert(1) 로 "반대색을 주입"해서 넣으므로 (|배경 − (1−색)|),
   *    **밝은 배경 위에선 의도한 색이 거의 그대로 복원**되고 어두운 배경 위에선 반전된 색이 된다.
   *    ※ 배경이 임의 색/이미지면 색이 틀어진다 — 그래서 기본은 glass.
   *    ※ "특정 텍스트만 반전"은 불가능 — blend 는 패널 단위로만 걸린다.
   *  - "solid": 불투명 bg-primary. 뒤가 전혀 비치면 안 될 때. */
  variant?: "glass" | "solid" | "difference";
  /** wrapper className (trigger 감싸는 span). */
  className?: string;
  /** dropdown / sheet content 의 className. */
  contentClassName?: string;
  /** 터치 디바이스 (pointer:coarse) 에서 bottom sheet 로 렌더. 기본 true. */
  responsive?: boolean;
  /** bottom sheet 헤더 제목 (responsive=true 일 때). */
  sheetTitle?: ReactNode;
  /** content DOM 노드 ref — 직접 DOM 측정/조작이 필요할 때. */
  contentRef?: RefObject<HTMLDivElement | null>;
  /** dropdown 높이 제한.
   *  - undefined(기본): 가용 세로 공간 기준 자동 계산 + 넘치면 내부 스크롤
   *  - number: 해당 px 로 고정
   *  - false: maxHeight 캡 없이 내용 전체 표시(스크롤 X) — 내용이 bounded 할 때만 사용 */
  maxHeight?: number | false;
  /** 데스크톱에서 trigger 에 hover 하면 열리고, trigger↔content 사이 이동은 짧은 지연으로 유지. 클릭도 그대로 동작.
   *  (터치/모바일 sheet 모드에선 무시 — hover 개념이 없음) */
  openOnHover?: boolean;
  /** 메뉴(MenuItem 목록)로 쓴다 — 패널 안쪽 여백을 공통으로 준다. 항목의 둥근 hover 배경이 패널 둥근 테두리에
   *  붙지 않을 만큼(2xs). 예전엔 메뉴를 쓰는 곳마다 contentClassName 으로 같은 여백을 따로 넣었고,
   *  빠뜨린 곳은 항목이 테두리에 붙었다. 터치 bottom sheet 에서는 항목의 아이콘이 제목과 같은 선에서
   *  시작하도록 양옆 여백을 준다. */
  menu?: boolean;
  /** 아래 · 위 배치에도 트리거를 가리키는 꼬리를 단다(bubble 은 늘 단다). 꼬리는 패널이 화면 안으로 당겨져도 트리거 가운데를 따라간다 */
  arrow?: boolean;
}

// openOnHover popover 는 한 번에 하나만 열림 — 새 hover popover 가 열리면 이전 것을 닫는다
// (같은 floating bar 안에서 여러 메뉴가 동시에 펼쳐지는 것 방지). click-only popover 는 기존 outside-click 로 처리.
let activeHoverPopover: { close: () => void } | null = null;

/** 공통 Popover — desktop dropdown (portal) + touch bottom sheet 자동 전환.
 *  - portal 로 body 렌더 → 부모 stacking context / overflow 영향 안 받음
 *  - outside click / ESC 로 닫힘
 *  - scroll / resize 시 자동 reposition
 */
/* 바텀 시트의 폭 — 쓰는 쪽 contentClassName 의 드롭다운 폭을 덮는다(위 주석) */
const SHEET_SIZE = { width: "100vw", minWidth: 0, maxWidth: "none" } as const;

export default function Popover({
  trigger,
  children,
  placement: placementProp = "bottom-end",
  offset = 4,
  open: controlledOpen,
  onOpenChange,
  className,
  variant: variantProp = "glass",
  contentClassName,
  responsive = true,
  sheetTitle,
  contentRef: externalContentRef,
  maxHeight: maxHeightProp,
  openOnHover = false,
  menu = false,
  arrow: arrowProp = false,
}: PopoverProps) {
  // placement="bubble" 이면 Select 식 오른쪽 말풍선 — 오른쪽 배치·solid·꼬리를 한 번에(공간 없으면 왼쪽 flip).
  //   별도 shape/variant prop 없이 placement 값 하나로 버블이 된다.
  const isBubble = placementProp === "bubble";
  const placement = isBubble ? "right-start" : placementProp;
  const variant = isBubble ? "solid" : variantProp;
  const arrow = isBubble || arrowProp;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? !!controlledOpen : uncontrolledOpen;
  // 오버레이(모달) 안이면 그 stacking context 로 portal → 전역 z 없이 모달 위에 뜬다.
  const portalContainer = usePortalContainer();

  const setOpen = (next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const close = () => setOpen(false);
  /* 바텀 시트 — 손잡이 · 제목 줄을 아래로 쓸면 닫힌다 */
  const sheetDrag = useSheetDrag(close);
  const toggle = () => setOpen(!open);

  // ── hover 로 열기(openOnHover, 데스크톱) — trigger↔content 이동/이탈 순간은 close 타이머로 브릿지.
  //    열림은 즉시, 닫힘은 넉넉한 지연(실수로 벗어나거나 빠르게 지나칠 때 팝오버가 휙휙 닫히지 않게) ──
  const HOVER_CLOSE_DELAY = 500;
  const hoverTimer = useRef(0);
  const cancelHoverClose = () => { if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = 0; } };
  const hoverOpen = () => { if (!openOnHover) return; cancelHoverClose(); setOpen(true); };
  const hoverScheduleClose = () => { if (!openOnHover) return; cancelHoverClose(); hoverTimer.current = window.setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY); };
  useEffect(() => cancelHoverClose, []); // 언마운트 시 타이머 정리

  // ── 단일 오픈 조율(openOnHover) — 이 popover 가 열리면 다른 hover popover 를 닫음 ──
  // 조율은 객체가 같은지로 자기를 알아보므로 객체는 하나로 두고, 닫을 때는 최신 close 를 부른다.
  const closeRef = useRef(close);
  useSyncRef(closeRef, close);
  const selfRef = useRef<{ close: () => void }>({ close: () => closeRef.current() });
  useEffect(() => {
    if (!openOnHover) return;
    if (open) {
      if (activeHoverPopover && activeHoverPopover !== selfRef.current) activeHoverPopover.close();
      activeHoverPopover = selfRef.current;
    } else if (activeHoverPopover === selfRef.current) {
      activeHoverPopover = null;
    }
  }, [open, openOnHover]);
  useEffect(() => () => { if (activeHoverPopover === selfRef.current) activeHoverPopover = null; }, []);

  const triggerRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  // dropdown(=contentRef)엔 maxHeight 가 걸려 offsetHeight 가 capped → 내용 자연 높이를
  // 못 잼. maxHeight 없는 inner wrapper 를 따로 관찰/측정해 내용 변화(예: 날짜 picker
  // inline 펼침)에도 popover 가 같이 커지도록.
  const innerRef = useRef<HTMLDivElement>(null);
  // 외부 ref 가 있으면 동기화 (직접 DOM 측정/조작용)
  const setContentRef = (node: HTMLDivElement | null) => {
    contentRef.current = node;
    if (externalContentRef) (externalContentRef as { current: HTMLDivElement | null }).current = node;
  };
  /* 드롭다운 · 시트 · 시트 스크림은 top layer(3.10-1) — 붙는 순간 띄운다. 자리 계산(useLayoutEffect)보다 먼저라
     display:none 인 채로 재는 일이 없다 */
  const topContentRef = usePopoverRef<HTMLDivElement>(setContentRef);
  const topBackdropRef = usePopoverRef<HTMLDivElement>();
  const mounted = useHasMounted();
  const { isTouch, isMobile } = useIsMobile();
  // responsive 시 터치 디바이스뿐 아니라 좁은 뷰포트(모바일 모드)에서도 bottom sheet 로 전환
  const useSheet = responsive && (isTouch || isMobile);

  const [pos, setPos] = useState<{
    top: number; left: number; origin: string; maxHeight?: number;
    // 말풍선 tail — arrowSide 는 tail 이 붙는 패널 모서리(=trigger 를 가리키는 방향).
    // top/bottom 은 arrowLeft(가로), left/right 는 arrowTop(세로)로 tail 위치를 잡는다.
    arrowSide?: "top" | "bottom" | "left" | "right"; arrowLeft?: number; arrowTop?: number;
  }>({
    top: 0,
    left: 0,
    origin: "top right",
  });


  const recompute = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const MARGIN = 8; // 화면 가장자리 최소 여백
    const cw = contentRef.current?.offsetWidth ?? 0;
    // inner wrapper(높이 제약 없음)로 내용 자연 높이 측정 — capped 된 contentRef 대신
    // 패널의 안쪽 여백 · 테두리를 더한다 — 빼면 maxHeight 가 그만큼 모자라 마지막 항목 아래가 잘린다
    const panel = contentRef.current;
    const cs = panel ? getComputedStyle(panel) : null;
    const chrome = cs
      ? [cs.paddingTop, cs.paddingBottom, cs.borderTopWidth, cs.borderBottomWidth].reduce((sum, v) => sum + (parseFloat(v) || 0), 0)
      : 0;
    const ch = innerRef.current ? Math.ceil(innerRef.current.offsetHeight + chrome) : panel?.offsetHeight ?? 0;

    // ── side(right/left) placement — 서브메뉴/플라이아웃: 트리거 옆에 배치, 공간 부족하면 좌우 flip ──
    if (placement.startsWith("right") || placement.startsWith("left")) {
      const wantLeft = placement.startsWith("left");
      const spaceRight = vw - rect.right;
      const spaceLeft = rect.left;
      let placeLeft = wantLeft;
      if (!wantLeft && spaceRight < cw + offset + MARGIN && spaceLeft > spaceRight) placeLeft = true;
      if (wantLeft && spaceLeft < cw + offset + MARGIN && spaceRight > spaceLeft) placeLeft = false;
      let sideLeft = placeLeft ? rect.left - cw - offset : rect.right + offset;
      sideLeft = Math.max(MARGIN, Math.min(sideLeft, vw - cw - MARGIN));
      const availSide = vh - MARGIN * 2;
      const sideMaxH = Math.max(120, Math.min(ch || availSide, availSide));
      const panelH = Math.min(ch || sideMaxH, sideMaxH);
      const cy = rect.top + rect.height / 2;
      // arrow(말풍선)면 trigger 세로 중심에 정렬(Select bubble 과 동일), 아니면 start(트리거 상단)
      let sideTop = arrow ? cy - panelH / 2 : rect.top;
      sideTop = Math.max(MARGIN, Math.min(sideTop, vh - panelH - MARGIN));
      // tail 세로 위치 — tip 이 trigger 중심을 가리키게, 패널 안(위아래 12px)으로 clamp
      const arrowTop = Math.max(12, Math.min(cy - sideTop, panelH - 12));
      setPos({
        top: sideTop, left: sideLeft,
        origin: placeLeft ? "center right" : "center left",
        maxHeight: sideMaxH,
        arrowSide: placeLeft ? "right" : "left",
        arrowTop,
      });
      return;
    }

    const wantTop = placement.startsWith("top");
    const wantEnd = placement.endsWith("end");

    // ── 세로: 공간 부족하면 flip ──
    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    let placeTop = wantTop;
    if (!wantTop && spaceBelow < ch + offset + MARGIN && spaceAbove > spaceBelow) placeTop = true;
    if (wantTop && spaceAbove < ch + offset + MARGIN && spaceBelow > spaceAbove) placeTop = false;

    // 사용 가능한 세로 공간으로 maxHeight 제한 (넘치면 내부 스크롤)
    const avail = (placeTop ? spaceAbove : spaceBelow) - offset - MARGIN;
    const maxHeight = Math.max(120, Math.min(ch || avail, avail, vh - MARGIN * 2));

    let top = placeTop ? rect.top - Math.min(ch, maxHeight) - offset : rect.bottom + offset;
    top = Math.max(MARGIN, Math.min(top, vh - Math.min(ch, maxHeight) - MARGIN));

    // ── 가로: start/end 로 anchor 후 화면 안으로 clamp ──
    let left = wantEnd ? rect.right - cw : rect.left;
    left = Math.max(MARGIN, Math.min(left, vw - cw - MARGIN));

    const origin = `${placeTop ? "bottom" : "top"} ${wantEnd ? "right" : "left"}`;
    // 말풍선 tail 의 가로 위치 — trigger 중심을 가리키되 패널 안(양끝 16px 여백)으로 clamp
    const arrowLeft = Math.max(16, Math.min(rect.left + rect.width / 2 - left, cw - 16));
    setPos({ top, left, origin, maxHeight, arrowSide: placeTop ? "bottom" : "top", arrowLeft });
  };

  useLayoutEffect(() => {
    if (!open || useSheet) return;
    recompute();
    const onScroll = () => recompute();
    const onResize = () => recompute();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    // content 자체 크기 변화 (예: tab/section 전환) 시에도 recompute — placement 'top-*' 에서 height 변화하면 위치 어긋남
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => recompute()) : null;
    // inner wrapper 를 우선 관찰 — capped 된 contentRef 는 내용 커져도 border-box 가 안 변해 RO 가 안 fire
    const roTarget = innerRef.current ?? contentRef.current;
    if (ro && roTarget) ro.observe(roTarget);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
    };
    // recompute 는 의존성 추적 안 함 — placement/offset 변경 시 effect 재실행
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, useSheet, placement, offset]);

  // outside click + ESC
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!triggerRef.current?.contains(t) && !contentRef.current?.contains(t)) {
        close();
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeAndReturn(); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* 키보드로 열면 초점을 안으로 옮기고, 초점이 안에 있던 채로 닫히면 연 단추로 돌려준다. 내용은 body 끝에 그려져,
     그냥 두면 Tab 이 메뉴가 아니라 뒤 화면의 다음 칸으로 갔다. 마우스 · 터치로 열면 옮기지 않는다 — 본문의 커서를 지킨다 */
  const byKeyboardRef = useRef(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const giveFocusBack = () => {
    if (contentRef.current?.contains(document.activeElement)) openerRef.current?.focus({ preventScroll: true });
  };
  /* 화면을 갱신하기 전에 돌려준다 — 항목이 확인 창을 열면, 창은 그때 초점이 있던 이 단추로 돌아온다 */
  const closeAndReturn = () => { giveFocusBack(); close(); };
  useEffect(() => {
    if (!open) return;
    /* 연 단추 — 화살표로 옮기는 막대에서는 tabindex 가 -1 일 수 있어, 지금 초점이 있는 것을 먼저 쓴다 */
    const holder = triggerRef.current;
    const active = document.activeElement as HTMLElement | null;
    openerRef.current = holder?.contains(active) ? active : (holder && tabStops(holder)[0]) ?? null;
    const raf = byKeyboardRef.current
      ? requestAnimationFrame(() => {
          const content = contentRef.current;
          if (content && !content.contains(document.activeElement)) tabStops(content)[0]?.focus({ preventScroll: true });
        })
      : 0;
    return () => {
      cancelAnimationFrame(raf);
      byKeyboardRef.current = false;
      /* 쓰는 쪽이 open 을 바꿔 닫은 경우 */
      giveFocusBack();
    };
    // 열고 닫을 때만 — giveFocusBack 은 ref 만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const keepTabInside = (e: ReactKeyboardEvent) => wrapTab(e, contentRef.current);

  // sheet 열릴 때 body scroll lock
  useEffect(() => {
    if (!open || !useSheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open, useSheet]);

  const renderedContent = typeof children === "function" ? children({ close: closeAndReturn, isSheet: useSheet }) : children;
  // maxHeight prop: false → 캡 없음(스크롤 X), number → 고정, undefined → 자동 계산값
  const effMaxHeight = maxHeightProp === false ? undefined : (maxHeightProp ?? pos.maxHeight);
  // 말풍선 tail — placement 방향에 맞춰 표시. tail 이 잘리지 않게 overflow 를 visible 로.
  const showArrow = arrow && pos.arrowSide != null;
  const sideArrow = pos.arrowSide === "left" || pos.arrowSide === "right";

  return (
    <>
      <span
        ref={triggerRef}
        className={cn(styles.trigger, className)}
        onClick={(e) => {
          e.stopPropagation();
          if (openOnHover && open) return;
          /* Enter · Space 로 누른 클릭은 detail 이 0 이다 */
          byKeyboardRef.current = e.detail === 0;
          toggle();
        }}
        onMouseEnter={hoverOpen}
        onMouseLeave={hoverScheduleClose}
      >
        {trigger}
      </span>
      {mounted && createPortal(
        <AnimatePresence>
          {open && (
            useSheet ? (
              <>
                <motion.div
                  ref={topBackdropRef}
                  popover="manual"
                  className="ui-sheet-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={close}
                />
                <motion.div
                  ref={topContentRef}
                  popover="manual"
                  className={cn("ui-sheet", contentClassName)}
                  data-sheet
                  /* 시트는 언제나 화면 폭이다. contentClassName 은 드롭다운의 폭(width: 300px 등)도 함께 담아
                     오는데, 그 클래스(층 밖)가 .ui-sheet(base 층)를 이겨 시트가 좁아졌다 — 폭만 여기서 되돌린다 */
                  style={SHEET_SIZE}
                  /* Lenis 가 wheel/touch 를 가로채 내부 스크롤이 막히는 것 방지 */
                  data-lenis-prevent
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", damping: 30, stiffness: 280 }}
                  role="dialog"
                  aria-modal="true"
                  onKeyDown={keepTabInside}
                >
                  <div className="ui-sheet-handle" aria-hidden {...sheetDrag}>
                    <span className="ui-sheet-handle-bar" />
                  </div>
                  {/* bottom sheet 에는 X 버튼을 두지 않는다 — 상단 grabber 가 있고 backdrop 탭/Esc 로 닫히며,
                      아래로 쓸어 닫는 게 기본 제스처라 X 는 군더더기다. Modal 의 bottom sheet 도 동일 규칙. */}
                  {sheetTitle && (
                    <div className={cn(styles.sheetHeader, menu && styles.sheetHeaderMenu)} {...sheetDrag}>
                      <h3 className={styles.sheetTitle}>{sheetTitle}</h3>
                    </div>
                  )}
                  <div className={cn(styles.sheetBody, menu && styles.sheetBodyMenu)}>{renderedContent}</div>
                </motion.div>
              </>
            ) : (
              <motion.div
                ref={topContentRef}
                popover="manual"
                className={cn(
                  styles.dropdown,
                  variant === "glass" && styles.dropdownGlass,
                  variant === "difference" && styles.dropdownDifference,
                  menu && styles.dropdownMenu,
                  contentClassName,
                )}
                /* Lenis 가 wheel 을 가로채 내부 스크롤이 막히는 것 방지 */
                data-lenis-prevent
                style={{
                  top: pos.top,
                  left: pos.left,
                  transformOrigin: pos.origin,
                  // arrow 사용 시엔 beak 이 잘리지 않도록 overflow visible + maxHeight cap 해제
                  ...(showArrow
                    ? { overflow: "visible" }
                    : { maxHeight: effMaxHeight, overflowY: effMaxHeight != null ? "auto" : "visible" }),
                }}
                initial={{ opacity: 0, scale: 0.92, y: placement.startsWith("bottom") ? -4 : 4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: placement.startsWith("bottom") ? -4 : 4 }}
                transition={{ duration: 0.14, ease: [0.4, 0, 0.2, 1] }}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={keepTabInside}
                onMouseEnter={cancelHoverClose}
                onMouseLeave={hoverScheduleClose}
              >
                {showArrow && (
                  <span
                    className={cn(
                      styles.arrow,
                      pos.arrowSide === "top" && styles.arrowTop,
                      pos.arrowSide === "bottom" && styles.arrowBottom,
                      pos.arrowSide === "left" && styles.arrowLeft,
                      pos.arrowSide === "right" && styles.arrowRight,
                    )}
                    style={sideArrow ? { top: pos.arrowTop } : { left: pos.arrowLeft }}
                    aria-hidden
                  />
                )}
                <div ref={innerRef}>{renderedContent}</div>
              </motion.div>
            )
          )}
        </AnimatePresence>,
        portalContainer ?? document.body,
      )}
    </>
  );
}

export { MenuItem, MenuItemTrailing, MenuDivider } from "./Menu";

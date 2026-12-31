"use client";

import React, { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { setAlign, setLineHeight } from "@platejs/basic-styles";
import { insertTable } from "@platejs/table";
import { toggleCodeBlock } from "@platejs/code-block";
import { insertToc } from "@platejs/toc";
import { toggleList } from "@platejs/list";
import { indent, outdent } from "@platejs/indent";
import { useEditorSelector } from "platejs/react";
import { shallow } from "zustand/shallow";
import { useLanguage } from "@/providers/LanguageProvider";
import { fillTemplate } from "@/utils/format";
import Tooltip from "@/components/ui/Tooltip";
import Select from "@/components/ui/Select";
import ColorPicker from "@/components/ui/ColorPicker";
import FontPicker from "@/components/ui/FontPicker";
import { loadGoogleFont } from "@/lib/loadGoogleFont";
import Popover from "@/components/ui/Popover";
import Checkbox from "@/components/ui/Checkbox";
import TBtn, { ToolLabelScope } from "../TBtn";
import type { EditorLayout } from "../types";
import { useRecentColors } from "../useRecentColors";
import { CHECKER_BG } from "../presets";
import { MessageSquareQuote, ChevronRight, Undo2, Redo2, SquareCheck, Eraser, Quote, Code2, Link, ImageIcon, Video, Paperclip, Music, Table, Minus, Film, LayoutPanelTop, Vote, Shapes, SquareCode, Workflow, CalendarDays, ListTree, FileText, ColumnLayoutIcon, FootnoteIcon, Highlighter, Smile, Palette, Clock, List, ListOrdered, Plus, FilePlus, Keyboard, MoreHorizontal } from "@/components/icons";
import { genPollId } from "../PollElements";
import { DEFAULT_CALLOUT } from "../calloutTypes";
import { AlignIcon } from "../icons";
import {
  FONT_GROUPS,
  FONT_FAMILIES_FLAT,
  FONT_SIZE_PRESETS,
  LINE_HEIGHT_PRESETS,
  LETTER_SPACING_PRESETS,
  BASE_COLORS,
  VIVID_COLORS,
  PASTEL_COLORS,
} from "../constants";
import { readToolbarState, type TextStyleStore, type ToolbarMark } from "../hooks";
import { _imageUploadFn, _uploadErrorFn, _postLinkTrigger, _emojiPickerTrigger } from "../utils";
import styles from "../../RichTextEditor.module.css";
import Pressable from "@/components/ui/Pressable";
import { ControlSizeScope } from "@/components/ui/controlSize";
import { FieldVariantScope } from "@/components/ui/fieldVariant";

/** 지면 배치의 막대에 도구를 얼마나 내놓을지 — 폰은 한 줄(0), 그보다 넓으면 두 줄(1~3)이고 넓을수록 메뉴에 남는 도구가 준다 */
type BarLevel = 0 | 1 | 2 | 3;
/** 단계마다 두 줄이 넘치지 않고 들어가는 막대 너비 */
const LEVEL_WIDTHS = [484, 676, 850];
const levelOf = (width: number) => LEVEL_WIDTHS.filter((min) => width >= min).length as BarLevel;

interface MainToolbarProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editor: any;
  isMac: boolean;
  /** 커서 자리의 계산된 글자 스타일 — 본문 편집기가 커밋 뒤에 다시 읽는다(#895) */
  textStyle: TextStyleStore;
  /** 게시물 작성 언어 (폰트 그룹 정렬) */
  postLang?: "ko" | "en";
  // link / embed input toggle
  showLinkInput: boolean;
  onToggleLinkInput: () => void;
  showEmbedInput: boolean;
  onToggleEmbedInput: () => void;
  // actions
  onAddImage: () => void;
  onAddFile: () => void;
  onAddAudio: () => void;
  onInsertMath: () => void;
  mathEditing?: boolean;
  /** 본문 배치 — "page" 면 막대 너비만큼 도구를 내놓고 나머지는 ＋(넣기) · ⋯(서식) 메뉴에 나눠 넣는다 */
  layout?: EditorLayout;
  htmlMode: boolean;
  onToggleHtmlMode: () => void;
  onInsertTemplate?: () => void;
  onShowShortcuts?: () => void;
}


// ── Editor 용 FontPicker wrapper — 공통 FontPicker 위에 editor 특유의 normalize/Default 처리 ──
function EditorFontPicker({ value, onChange, preferEn }: { value: string; onChange: (val: string, googleName?: string) => void; preferEn?: boolean }) {
  // editor 는 "Default" (빈 값) 옵션을 그룹 최상단에 prepend. 나머지는 FONT_GROUPS 그대로.
  const groups = [
    { group: "", fonts: [{ label: "Default", value: "" }] },
    ...FONT_GROUPS,
  ];

  // editor 값은 CSS font-family string (따옴표 등 표기 차이 있을 수 있음) — 정규화해서 매칭
  const resolveMatch = (v: string) => {
    if (!v) return "";
    if (FONT_FAMILIES_FLAT.some((f) => f.value === v)) return v;
    const normalized = v.replace(/["']/g, "").split(",")[0].trim();
    const byName = FONT_FAMILIES_FLAT.find((f) => f.label.toLowerCase() === normalized.toLowerCase());
    return byName ? byName.value : "";
  };

  const renderValue = () => {
    if (!value) return "Default";
    const matched = resolveMatch(value);
    if (matched) {
      const font = FONT_FAMILIES_FLAT.find((f) => f.value === matched);
      return font ? font.label : "Default";
    }
    const normalized = value.replace(/["']/g, "").split(",")[0].trim();
    return normalized || "Default";
  };

  return (
    <FontPicker
      value={value}
      onChange={onChange}
      groups={groups}
      preferEn={preferEn}
      size="sm"
      triggerClassName={styles.fontPickerSelect}
      dropdownClassName={styles.fontPickerDropdown}
      renderValue={renderValue}
      resolveMatch={(v) => resolveMatch(v)}
      toGoogleValue={(name) => `'${name}', sans-serif`}
    />
  );
}

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), textarea:not(:disabled)";

/** 막대를 Tab 한 번으로 지나가게 한다 — 안에서는 ← → Home End 로 옮기고, 다시 들어오면 마지막에 있던 도구로 간다.
 *  도구가 저마다 다른 컴포넌트(단추 · 셀렉트 · 메뉴)라 tabIndex 를 하나씩 넘기지 않고 그린 뒤 DOM 에서 정한다 */
function useRovingFocus(barRef: React.RefObject<HTMLDivElement | null>, enabled: boolean) {
  const currentRef = React.useRef<HTMLElement | null>(null);
  const sync = useCallback(() => {
    const bar = barRef.current;
    if (!enabled || !bar) return [];
    const items = [...bar.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!currentRef.current || !items.includes(currentRef.current)) currentRef.current = items[0] ?? null;
    items.forEach((el) => { el.tabIndex = el === currentRef.current ? 0 : -1; });
    return items;
  }, [barRef, enabled]);
  useEffect(() => { sync(); });

  /* 메뉴 안의 이벤트도 portal 을 지나 올라오므로 막대 안에서 난 것만 다룬다 */
  const onFocus = (e: React.FocusEvent) => {
    const el = e.target as HTMLElement;
    if (!barRef.current?.contains(el)) return;
    currentRef.current = el;
    sync();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    /* 글자 크기처럼 직접 적는 칸에서는 화살표가 커서를 옮긴다 */
    if (!barRef.current?.contains(el) || el.tagName === "INPUT" || e.altKey || e.ctrlKey || e.metaKey) return;
    const items = sync();
    const at = items.indexOf(el);
    const to = { ArrowRight: (at + 1) % items.length, ArrowLeft: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    items[to].focus();
  };
  return { onFocus, onKeyDown };
}

/** 막대에서 여는 도구 메뉴(＋ 넣기 · ⋯ 서식 · 글자색). 터치 화면에서는 아래에서 올라오는 시트로 뜬다 */
function ToolbarMenu({ label, icon, narrow, children }: { label: string; icon: React.ReactNode; narrow?: boolean; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  /* 안에서 연 셀렉트 · 색 고르기는 body 에 따로 그려져 Popover 가 바깥 클릭으로 본다. React 이벤트는 portal 을
     지나 올라오므로, 여기까지 올라온 클릭이면 닫지 않는다 */
  const pressedInsideRef = React.useRef(false);
  const close = () => setOpen(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  /* 키보드로 열었을 때만 초점을 메뉴로 옮긴다 — 마우스로 열면 본문의 커서를 그대로 둔다 */
  const byKeyboardRef = React.useRef(false);
  useEffect(() => {
    if (!open) return;
    const body = bodyRef;
    const trigger = triggerRef.current;
    const raf = byKeyboardRef.current
      ? requestAnimationFrame(() => body.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus())
      : 0;
    return () => {
      cancelAnimationFrame(raf);
      /* 초점이 메뉴 안에 있던 채로 닫히면 연 단추로 돌려준다 */
      if (body.current?.contains(document.activeElement)) trigger?.focus();
    };
  }, [open]);
  /* 메뉴는 body 끝에 그려져 Tab 으로 나가면 엉뚱한 곳에 선다 — 안에서 돈다 */
  const trapTab = (e: React.KeyboardEvent) => {
    const body = bodyRef.current;
    if (e.key !== "Tab" || !body?.contains(e.target as Node)) return;
    const items = [...body.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const edge = e.shiftKey ? items[0] : items[items.length - 1];
    if (e.target !== edge) return;
    e.preventDefault();
    (e.shiftKey ? items[items.length - 1] : items[0]).focus();
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => { if (next || !pressedInsideRef.current) setOpen(next); }}
      placement="bottom-start"
      variant="solid"
      sheetTitle={label}
      contentClassName={`${styles.toolbarMore}${narrow ? ` ${styles.toolbarMoreNarrow}` : ""}`}
      trigger={
        <TBtn ref={triggerRef} onClick={(e) => { byKeyboardRef.current = e.detail === 0; }} square active={open} aria-expanded={open} aria-haspopup="dialog" tooltip={label}>
          {icon}
        </TBtn>
      }
    >
      <ControlSizeScope size="sm">
      <FieldVariantScope variant={null}>
      <div
        ref={bodyRef}
        className={styles.toolbarMoreBody}
        onKeyDown={trapTab}
        data-lenis-prevent
        onMouseDownCapture={() => {
          pressedInsideRef.current = true;
          setTimeout(() => { pressedInsideRef.current = false; }, 0);
        }}
        /* 빈 곳을 눌러도 본문의 커서를 잃지 않게 한다 — 칸에 적는 것은 그대로 둔다 */
        onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("input, textarea")) e.preventDefault(); }}
      >
        {children(close)}
      </div>
      </FieldVariantScope>
      </ControlSizeScope>
    </Popover>
  );
}

/** 글자 아래에 지금 색을 띠로 보여 주는 단추 그림 */
function ColorLetter({ letter, color }: { letter: string; color: string }) {
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
      <span style={{ fontWeight: 700, fontSize: "var(--font-size-body-xs)" }}>{letter}</span>
      <span style={{ width: 12, height: 3, borderRadius: "var(--radius-full)", background: color, boxShadow: "inset 0 0 0 0.5px var(--text-muted)" }} />
    </span>
  );
}

/** 메뉴의 한 묶음 — columns 면 이름을 함께 적는 두 칸 목록이고, 고르면 onPick 으로 메뉴를 닫는다.
 *  fields 면 테두리 있는 칸만 놓인 줄. 묶음이 하나뿐인 메뉴는 메뉴 이름과 겹치므로 hideLabel 로 이름을 감춘다 */
function MenuGroup({ label, hideLabel, columns, fields, onPick, children }: {
  label: string; hideLabel?: boolean; columns?: boolean; fields?: boolean; onPick?: () => void; children: React.ReactNode;
}) {
  const row = columns ? styles.toolbarMoreGrid : `${styles.toolbarMoreRow}${fields ? ` ${styles.toolbarMoreFields}` : ""}`;
  return (
    <section className={styles.toolbarMoreGroup} aria-label={label}>
      {!hideLabel && <div className={styles.toolbarMoreLabel} aria-hidden>{label}</div>}
      <div className={row} onClick={onPick}><ToolLabelScope value={!!columns}>{children}</ToolLabelScope></div>
    </section>
  );
}

export default React.memo(function MainToolbar({
  editor, isMac, textStyle, postLang,
  showLinkInput, onToggleLinkInput,
  showEmbedInput, onToggleEmbedInput,
  onAddImage, onAddFile, onAddAudio, onInsertMath, mathEditing,
  layout = "box", htmlMode, onToggleHtmlMode, onInsertTemplate, onShowShortcuts,
}: MainToolbarProps) {
  const { t, language } = useLanguage();
  const preferEn = language === "en" || postLang === "en";
  const [colorMode, setColorMode] = useState<"text" | "bg" | null>(null);
  // 색상 칩 삽입용 — 픽커에서 고른 hex 를 팝오버 닫힐 때 1회 삽입 (댓글 편집기와 동일 패턴).
  const [colorChipVal, setColorChipVal] = useState("#3b82f6");
  const colorChipPickedRef = React.useRef<string | null>(null);
  const colorChipWasOpenRef = React.useRef(false);
  // 최근색 — 공통 useRecentColors hook(떠 있는 툴바와 같은 목록). 프리셋·최근색은 누를 때, 피커는 드래그를 뗄 때 저장.
  const recentTextColor = useRecentColors("text-mark");
  const recentBgColor = useRecentColors("bg-mark");

  // 색상 팔레트 바깥 클릭 시 닫기
  useEffect(() => {
    if (!colorMode) return;
    const handler = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-color-section]")) {
        setColorMode(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [colorMode]);

  // ── Keyboard shortcut label ──
  const kb = useCallback((mac: string) => {
    if (isMac) return mac;
    return mac.replace(/⌘/g, "Ctrl+").replace(/⌥/g, "Alt+").replace(/⇧/g, "Shift+");
  }, [isMac]);

  // ── Derived editor state ── 값이 바뀔 때만 다시 그린다(readToolbarState)
  const state = useEditorSelector(readToolbarState, [], { equalityFn: shallow });
  // 마크·블록에 값이 없으면 커서 자리의 실제 스타일 — 편집기 변경이 DOM 에 반영된 뒤 읽은 값이다(#895)
  const domText = useSyncExternalStore(textStyle.subscribe, textStyle.getSnapshot, textStyle.getSnapshot);
  const hasMark = (mark: ToolbarMark) => state[mark];
  const {
    color: currentColor, bgColor: currentBgColor, letterSpacing: currentLetterSpacing, align: currentAlign,
    blockType, isUL, isOL, isTodo, canUndo, canRedo,
  } = state;
  const currentFontFamily = state.markFontFamily || domText.fontFamily;
  const currentLineHeight = state.blockLineHeight || domText.lineHeight;
  const currentFontSizeNum = (state.markFontSize || domText.fontSize).replace("px", "");

  const page = layout === "page";
  /* 화면 너비가 아니라 막대 너비로 정한다 — 속성 패널이 옆에 붙는 1025px 부터는 막대가 도리어 좁아진다 */
  const barRef = React.useRef<HTMLDivElement>(null);
  const [level, setLevel] = useState<BarLevel>(0);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!page || !bar) return;
    const measure = () => setLevel(levelOf(bar.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [page]);
  const roving = useRovingFocus(barRef, page);
  const divider = <div className={styles.divider} />;

  /* 도구 묶음 — 배치(box · page)가 같은 묶음을 골라 놓는다 */
  /* 실행 취소 · 다시 실행 */
  const undoTool = (
      <TBtn square onClick={() => editor.undo()} disabled={!canUndo} tooltip={`${t("editor.undo")}\n${kb("⌘Z")}`}>
        <Undo2 size={14} />
      </TBtn>
  );
  const redoTool = (
      <TBtn square onClick={() => editor.redo()} disabled={!canRedo} tooltip={`${t("editor.redo")}\n${kb("⌘⇧Z")}`}>
        <Redo2 size={14} />
      </TBtn>
  );
  /* 서식 지우기 */
  const clearFormat = (
    <>
      <TBtn
        square
        onClick={() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const m = (editor as any).getMarks();
          if (m) {
            const keys = Object.keys(m);
            if (keys.length > 0) editor.tf.removeMarks(keys);
          }
        }}
        tooltip={t("editor.clearFormat")}
      >
        <Eraser size={14} />
      </TBtn>
    </>
  );
  /* 굵게 · 기울임 */
  const basicMarks = (
    <>
      {/* Text formatting */}
      <TBtn active={hasMark("bold")} onClick={() => editor.tf.toggleMark("bold")} tooltip={`${t("editor.bold")}\n${kb("⌘B")}`}>B</TBtn>
      <TBtn active={hasMark("italic")} onClick={() => editor.tf.toggleMark("italic")} style={{ fontStyle: "italic" }} tooltip={`${t("editor.italic")}\n${kb("⌘I")}`}>I</TBtn>
    </>
  );
  const underlineTool = (
      <TBtn active={hasMark("underline")} onClick={() => editor.tf.toggleMark("underline")} style={{ textDecoration: "underline" }} tooltip={`${t("editor.underline")}\n${kb("⌘U")}`}>U</TBtn>
  );
  const strikeTool = (
      <TBtn active={hasMark("strikethrough")} onClick={() => editor.tf.toggleMark("strikethrough")} style={{ textDecoration: "line-through" }} tooltip={t("editor.strikethrough")}>S</TBtn>
  );
  const codeTool = (
      <TBtn active={hasMark("code")} onClick={() => editor.tf.toggleMark("code")} tooltip={`${t("editor.inlineCode")}\n${kb("⌘E")}`}>{"<>"}</TBtn>
  );
  /* 단축키 모양 */
  const kbdTool = (
      <TBtn active={hasMark("kbd")} onClick={() => editor.tf.toggleMark("kbd")} tooltip="Kbd">
        <span style={{ fontSize: "var(--font-size-body-xs)", padding: "1px 3px", border: "var(--border-light)", borderRadius: 3 }}>⌘</span>
      </TBtn>
  );
  /* 첨자 */
  const scripts = (
    <>
      <TBtn active={hasMark("superscript")} onClick={() => editor.tf.toggleMark("superscript")} tooltip={t("editor.superscript")}>x²</TBtn>
      <TBtn active={hasMark("subscript")} onClick={() => editor.tf.toggleMark("subscript")} tooltip={t("editor.subscript")}>x₂</TBtn>
    </>
  );
  const highlightTool = (
      <TBtn active={hasMark("highlight")} onClick={() => editor.tf.toggleMark("highlight")} tooltip={t("editor.highlight")}>
        <Highlighter size={14} />
      </TBtn>
  );
  /* 색 견본 한 벌 — 프리셋 · 최근색 · 직접 고르기 · 지우기 */
  const renderPalette = (mode: "text" | "bg") => {
    const activeColor = mode === "text" ? currentColor : currentBgColor;
    const recentColors = mode === "bg" ? recentBgColor : recentTextColor;
    const apply = (color: string) => {
      if (mode === "text") editor.tf.addMarks({ color });
      else editor.tf.addMarks({ backgroundColor: color });
    };
    /* 최근색 — 실제로 적용한 색은 프리셋까지 모두 남긴다(#1117). 예전에는 피커로 고른 색만 남아 이 줄이 거의 보이지 않았다.
       피커는 드래그 중에도 apply 가 불리므로 뗄 때(onChangeComplete)만 남긴다 */
    const pick = (color: string) => { apply(color); recentColors.addColor(color); };
    const isLight = (c: string) => c === "#ffffff" || c === "#d1d5db" || PASTEL_COLORS.includes(c);
    const dot = (c: string) => (
      <Tooltip key={c} content={c} delay={200} placement="top">
        <Pressable noTapScale className={`${styles.presetDot} ${activeColor === c ? styles.presetDotActive : ""}`} style={{ background: c, border: isLight(c) ? "1px solid var(--border-color-light)" : undefined }} onClick={() => pick(c)} />
      </Tooltip>
    );
    return (
      <div className={styles.colorSection}>
        {BASE_COLORS.map(dot)}
        <div className={styles.divider} />
        {VIVID_COLORS.map(dot)}
        <div className={styles.divider} />
        {PASTEL_COLORS.map(dot)}
        {recentColors.colors.length > 0 && (
          <>
            <div className={styles.divider} />
            <Tooltip content={t("editor.colorRecent")} delay={200} placement="top">
              <span className={styles.recentColorsMark} aria-label={t("editor.colorRecent")}><Clock size={11} strokeWidth={2} /></span>
            </Tooltip>
            {recentColors.colors.map(dot)}
          </>
        )}
        {/* 컬러피커 */}
        <div className={styles.divider} />
        <div className={styles.colorGroup}>
          {/* 지정한 색이 없으면 실제로 보이는 색 — 글자는 본문 기본색, 배경은 없음(투명 체커). 예전엔 배경색(흰색)을 그려 기본 글자색이 흰색처럼 보였다 */}
          <div className={styles.colorIndicator} style={{ width: page ? 20 : 14, height: page ? 20 : 14, borderRadius: "50%", background: activeColor || (mode === "text" ? "var(--text-primary)" : CHECKER_BG), border: "1px solid var(--border-color-light)" }} />
          <ColorPicker value={activeColor || "#000000"} onChange={(c) => apply(c.oklch)} onChangeComplete={(c) => pick(c.oklch)} triggerClassName={styles.colorInput} />
        </div>
        {/* 제거 */}
        {activeColor && (
          <Tooltip content={mode === "text" ? t("editor.removeColor") : t("editor.removeBgColor")} delay={200} placement="top">
            <Pressable noTapScale className={styles.presetDotClear} onClick={() => { if (mode === "text") editor.tf.removeMarks(["color"]); else editor.tf.removeMarks(["backgroundColor"]); }}>×</Pressable>
          </Tooltip>
        )}
      </div>
    );
  };
  /* 글자색 · 배경색 — 누르면 옆으로 견본이 펼쳐진다 */
  const colorToggle = (
      /* Color mode toggle + palette — 문자 서식 그룹 (글자색 A / 배경색 BG) */
      <div data-color-section style={{ display: "flex", alignItems: "center" }}>
        <TBtn
          active={colorMode === "text"}
          onClick={() => setColorMode(colorMode === "text" ? null : "text")}
          tooltip={t("editor.textColor")}
        >
          <ColorLetter letter="A" color={currentColor || "var(--text-primary)"} />
        </TBtn>
        <TBtn
          active={colorMode === "bg"}
          onClick={() => setColorMode(colorMode === "bg" ? null : "bg")}
          tooltip={t("editor.bgColor")}
        >
          <ColorLetter letter="BG" color={currentBgColor || "repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 0 0 / 4px 4px"} />
        </TBtn>

        {/* 프리셋 — colorMode 선택 시에만 표시 */}
        {colorMode && renderPalette(colorMode)}
      </div>
  );
  const colorChip = (
      /* 색상 칩 — #hex 를 인라인 code 로 삽입 → 리더에서 applyColorSwatches 가 색 스와치 칩으로 렌더 (댓글 편집기와 동일) */
      <ColorPicker
        value={colorChipVal}
        defaultFormat="hex"
        onChange={(c) => { setColorChipVal(c.hex); colorChipPickedRef.current = c.hex; }}
      >
        {({ open, toggle }) => {
          if (open) {
            colorChipWasOpenRef.current = true;
          } else if (colorChipWasOpenRef.current) {
            colorChipWasOpenRef.current = false;
            const picked = colorChipPickedRef.current;
            colorChipPickedRef.current = null;
            // 렌더 중 부모 setState 금지 → microtask 로 미뤄 삽입
            if (picked) void Promise.resolve().then(() => {
              editor.tf.focus();
              // code 마크를 켠 상태로 hex 삽입 → 인라인 code(#hex)로 들어감. 이후 입력엔 안 이어지게 해제.
              editor.tf.addMarks({ code: true });
              editor.tf.insertText(picked);
              editor.tf.removeMarks(["code"]);
            });
          }
          return (
            <TBtn tooltip={language === "ko" ? "색상 칩 (#hex)" : "Color chip (#hex)"} onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
              <Palette size={14} />
            </TBtn>
          );
        }}
      </ColorPicker>
  );
  /* 글꼴 · 크기 */
  const fontFields = (
    <>
      {/* Font family — 검색 가능 드롭다운 */}
      <EditorFontPicker
        value={currentFontFamily || ""}
        preferEn={preferEn}
        onChange={(val, googleName) => {
          if (val) {
            if (googleName) loadGoogleFont(googleName);
            editor.tf.addMarks({ fontFamily: val });
          } else {
            editor.tf.removeMarks(["fontFamily"]);
          }
          setTimeout(() => editor.tf.focus(), 0);
        }}
      />

      {/* Font size */}
      <Select
        value={currentFontSizeNum}
        options={[
          ...(currentFontSizeNum && !FONT_SIZE_PRESETS.includes(Number(currentFontSizeNum))
            ? [{ value: currentFontSizeNum, label: `${currentFontSizeNum}px` }]
            : []),
          ...FONT_SIZE_PRESETS.map((s) => ({ value: String(s), label: `${s}px` })),
        ]}
        onChange={(val) => {
          if (val) editor.tf.addMarks({ fontSize: `${val}px` });
          else editor.tf.removeMarks(["fontSize"]);
          setTimeout(() => editor.tf.focus(), 0);
        }}
        width="max"
        preserveFocus
        placeholder={t("editor.fontSize")}
        editable
        editableInputProps={{ maxLength: 3, placeholder: "px", sanitize: (raw) => raw.replace(/[^0-9]/g, "") }}
      />
    </>
  );
  /* 줄 간격 · 자간 */
  const spacingFields = (
    <>
      {/* Line height */}
      <Select
        value={currentLineHeight}
        options={[
          ...(currentLineHeight && !LINE_HEIGHT_PRESETS.map(String).includes(currentLineHeight)
            ? [{ value: currentLineHeight, label: currentLineHeight }]
            : []),
          ...LINE_HEIGHT_PRESETS.map((v) => ({ value: String(v), label: String(v) })),
        ]}
        onChange={(val) => {
          setLineHeight(editor, Number(val) || 0);
          setTimeout(() => editor.tf.focus(), 0);
        }}
        width="max"
        preserveFocus
        placeholder={t("editor.lineHeight")}
        editable
        editableInputProps={{ maxLength: 4, placeholder: "1.6", sanitize: (raw) => raw.replace(/[^0-9.]/g, "") }}
      />

      {/* Letter spacing */}
      <Select
        value={currentLetterSpacing || "0em"}
        options={[
          ...(currentLetterSpacing && !LETTER_SPACING_PRESETS.includes(currentLetterSpacing)
            ? [{ value: currentLetterSpacing, label: currentLetterSpacing }]
            : []),
          ...LETTER_SPACING_PRESETS.map((v) => ({ value: v, label: v })),
        ]}
        onChange={(val) => {
          const v = (val ?? "").trim();
          // 직접 입력은 숫자만 들어오므로 단위 없으면 em 을 붙임. 프리셋 선택은 이미 "0.05em" 형태.
          if (!v || v === "0" || v === "0em") editor.tf.removeMarks(["letterSpacing"]);
          else editor.tf.addMarks({ letterSpacing: /[a-z%]$/i.test(v) ? v : `${v}em` });
          setTimeout(() => editor.tf.focus(), 0);
        }}
        width="max"
        preserveFocus
        placeholder={t("editor.letterSpacing")}
        editable
        editableInputProps={{ maxLength: 6, placeholder: "0em", sanitize: (raw) => raw.replace(/[^0-9.-]/g, "") }}
      />
    </>
  );
  /* 정렬 · 들여쓰기 */
  const paragraph = (
    <>
      {/* Text alignment */}
      {(["left", "center", "right", "justify"] as const).map((align) => {
        const alignLabels = { left: `${t("editor.alignLeft")}\n${kb("⌘⇧L")}`, center: `${t("editor.alignCenter")}\n${kb("⌘⇧E")}`, right: `${t("editor.alignRight")}\n${kb("⌘⇧R")}`, justify: `${t("editor.alignJustify")}\n${kb("⌘⇧J")}` };
        return (
          <TBtn square key={align} active={currentAlign === align} onClick={() => setAlign(editor, align)} tooltip={alignLabels[align]}>
            <AlignIcon align={align} />
          </TBtn>
        );
      })}
      {/* 들여쓰기 — 문단 그룹 */}
      <TBtn onClick={() => indent(editor)} tooltip={`${t("editor.indent")} (Tab)`}>→|</TBtn>
      <TBtn onClick={() => outdent(editor)} tooltip={`${t("editor.outdent")} (Shift+Tab)`}>|←</TBtn>
    </>
  );
  /* 목록 모양 */
  const listStyles = (
    <>
      {/* Lists & blocks */}
      <Select
        value={isUL ? "disc" : ""}
        options={[
          { value: "disc", label: `● ${t("editor.ulDisc")}` },
          { value: "circle", label: `○ ${t("editor.ulCircle")}` },
          { value: "square", label: `■ ${t("editor.ulSquare")}` },
          { value: "'- '", label: `– ${t("editor.ulDash")}` },
          { value: "'✓ '", label: `✓ ${t("editor.ulCheck")}` },
          { value: "'→ '", label: `→ ${t("editor.ulArrow")}` },
          { value: "'★ '", label: `★ ${t("editor.ulStar")}` },
          { value: "disclosure-open", label: `▽ ${t("editor.ulTriOpen")}` },
          { value: "disclosure-closed", label: `▷ ${t("editor.ulTriClosed")}` },
        ]}
        onChange={(val) => { if (val) toggleList(editor, { listStyleType: val }); setTimeout(() => editor.tf.focus(), 0); }}
        width="max"
        preserveFocus
        placeholder="● UL"
      />
      <Select
        value={isOL ? "decimal" : ""}
        options={[
          { value: "decimal", label: "1, 2, 3" },
          { value: "decimal-leading-zero", label: "01, 02, 03" },
          { value: "lower-alpha", label: "a, b, c" },
          { value: "upper-alpha", label: "A, B, C" },
          { value: "lower-roman", label: "i, ii, iii" },
          { value: "upper-roman", label: "I, II, III" },
          { value: "lower-greek", label: "α, β, γ" },
          { value: "korean-hangul-formal", label: "가, 나, 다" },
          { value: "cjk-ideographic", label: "一, 二, 三" },
        ]}
        onChange={(val) => { if (val) toggleList(editor, { listStyleType: val }); setTimeout(() => editor.tf.focus(), 0); }}
        width="max"
        preserveFocus
        placeholder="1. OL"
      />
    </>
  );
  const todoTool = (
      <TBtn square active={isTodo} onClick={() => {
        const entry = editor.api.block();
        if (!entry) return;
        const [node, path] = entry;
        const el = node as Record<string, unknown>;
        if (Object.hasOwn(el, "checked")) {
          // todo → 일반 블록
          editor.tf.unsetNodes(["checked", "listStyleType"], { at: path });
        } else {
          // 기존 리스트(disc/decimal 등)면 먼저 해제
          if (el.listStyleType && el.listStyleType !== "todo") {
            editor.tf.unsetNodes(["listStyleType", "indent"], { at: path });
          }
          editor.tf.setNodes({ checked: false, listStyleType: "todo" }, { at: path });
        }
      }} tooltip={t("editor.todoList")}>
        <SquareCheck size={14} strokeWidth={1.5} />
      </TBtn>
  );
  /* 인용 · 코드 블록 */
  const quoteAndCode = (
    <>
      <TBtn active={blockType === "blockquote"} onClick={() => editor.tf.toggleBlock("blockquote")} tooltip={`${t("editor.blockquote")}\n${kb("⌘⇧B")}`} square><Quote size={14} /></TBtn>
      <TBtn active={blockType === "code_block"} onClick={() => toggleCodeBlock(editor)} tooltip={`${t("editor.codeBlock")}\n${kb("⌘⌥C")}`} square><Code2 size={14} /></TBtn>
    </>
  );
  /* 링크 */
  const linkTool = (
    <>
      {/* Insert */}
      <TBtn
        square
        active={showLinkInput}
        onClick={onToggleLinkInput}
        tooltip={`${t("editor.insertLink")}\n${kb("⌘K")}`}
      >
        <Link size={14} />
      </TBtn>
    </>
  );
  /* 이미지 */
  const imageTool = (
    <>
      <TBtn square onClick={onAddImage} tooltip={t("editor.insertImage")}><ImageIcon size={14} /></TBtn>
    </>
  );
  const videoTool = (
      <TBtn square onClick={() => {
        // 동영상 파일 업로드 → media_embed(video url) 삽입 (SlashMenu 와 동일)
        const fn = _imageUploadFn.current;
        if (!fn) return;
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "video/*";
        input.onchange = async () => {
          const f = input.files?.[0];
          if (!f) return;
          try { const url = await fn(f); if (url) editor.tf.insertNodes({ type: "media_embed", url, children: [{ text: "" }] }); } catch (err) { _uploadErrorFn.current?.(err); }
        };
        input.click();
      }} tooltip={t("editor.insertVideo")}><Video size={14} /></TBtn>
  );
  const fileTool = (
      <TBtn square onClick={onAddFile} tooltip={t("editor.insertFile")}><Paperclip size={14} /></TBtn>
  );
  const audioTool = (
      <TBtn square onClick={onAddAudio} tooltip={t("editor.insertAudio")}><Music size={14} /></TBtn>
  );
  const tableTool = (
      <TBtn active={blockType === "table"} onClick={() => { editor.tf.withMerging(() => { insertTable(editor, { colCount: 3, rowCount: 3, header: true }); }); }} tooltip={t("editor.insertTable")} square><Table size={14} /></TBtn>
  );
  const columnTools = (
    <>
      {([2, 3, 4] as const).map((cols) => (
        <TBtn
         
          square
          key={cols}
          tooltip={fillTemplate(t("editor.columns"), { n: cols })}
          onClick={() => {
            // 현재 커서가 column_group 안에 있으면 열 개수 변경
            try {
              const colGroupEntry = editor.api.above({ match: { type: "column_group" } });
              if (colGroupEntry) {
                const [groupNode, groupPath] = colGroupEntry;
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const currentChildren = (groupNode as any).children || [];
                const currentCount = currentChildren.length;
                if (currentCount === cols) return; // 같으면 무시
                editor.tf.withoutNormalizing(() => {
                  if (cols > currentCount) {
                    for (let i = currentCount; i < cols; i++) {
                      const w = i < cols - 1 ? Math.floor(100 / cols) : 100 - Math.floor(100 / cols) * (cols - 1);
                      editor.tf.insertNodes(
                        { type: "column", width: `${w}%`, children: [{ type: "p", children: [{ text: "" }] }] },
                        { at: [...groupPath, i] }
                      );
                    }
                  } else {
                    for (let i = currentCount - 1; i >= cols; i--) {
                      editor.tf.removeNodes({ at: [...groupPath, i] });
                    }
                  }
                  for (let i = 0; i < cols; i++) {
                    const w = i < cols - 1 ? Math.floor(100 / cols) : 100 - Math.floor(100 / cols) * (cols - 1);
                    editor.tf.setNodes({ width: `${w}%` }, { at: [...groupPath, i] });
                  }
                });
                return;
              }
            } catch { /* ignore */ }
            // 새 열블록 삽입
            const colChildren = Array.from({ length: cols }, (_, i) => ({
              type: "column",
              width: `${i < cols - 1 ? Math.floor(100 / cols) : 100 - Math.floor(100 / cols) * (cols - 1)}%`,
              children: [{ type: "p", children: [{ text: "" }] }],
            }));
            const node = { type: "column_group", children: colChildren };
            const sel = editor.selection;
            const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
            editor.tf.insertNodes(node, { at: insertAt });
            setTimeout(() => editor.tf.focus(), 0);
          }}
        >
          <ColumnLayoutIcon cols={cols} />
        </TBtn>
      ))}
    </>
  );
  const hrTool = (
      <TBtn onClick={() => editor.tf.insertNodes({ type: "hr", children: [{ text: "" }] })} tooltip={t("editor.insertHr")} square><Minus size={14} /></TBtn>
  );
  const calloutTool = (
      <TBtn
       
        square
        onClick={() => {
          const node = { type: "callout", bg: DEFAULT_CALLOUT.bg, icon: DEFAULT_CALLOUT.icon, children: [{ type: "p", children: [{ text: "" }] }] };
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes(node, { at: insertAt });
          setTimeout(() => editor.tf.focus(), 0);
        }}
        tooltip={t("editor.insertCallout")}
      >
        <MessageSquareQuote size={14} />
      </TBtn>
  );
  const toggleTool = (
      <TBtn
       
        square
        onClick={() => {
          const node = {
            type: "toggle", open: true,
            children: [
              { type: "p", children: [{ text: "" }] },
              { type: "p", children: [{ text: "" }] },
            ],
          };
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes(node, { at: insertAt });
          setTimeout(() => {
            editor.tf.select({ anchor: { path: [...insertAt, 0, 0], offset: 0 }, focus: { path: [...insertAt, 0, 0], offset: 0 } });
            editor.tf.focus();
          }, 0);
        }}
        tooltip={t("editor.insertToggle")}
      >
        <ChevronRight size={14} />
      </TBtn>
  );
  const tabsTool = (
      <TBtn
       
        square
        tooltip={t("editor.insertTabs")}
        onClick={() => {
          const node = {
            type: "tabs", activeTab: 0,
            children: [
              { type: "tab_panel", label: "Tab 1", children: [{ type: "p", children: [{ text: "" }] }] },
              { type: "tab_panel", label: "Tab 2", children: [{ type: "p", children: [{ text: "" }] }] },
            ],
          };
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes(node, { at: insertAt });
          setTimeout(() => editor.tf.focus(), 0);
        }}
      >
        <LayoutPanelTop size={14} />
      </TBtn>
  );
  const emojiTool = (
      <TBtn square onClick={() => _emojiPickerTrigger.current?.()} tooltip={t("editor.insertEmoji")}><Smile size={14} /></TBtn>
  );
  /* 투표 · 캘린더 · 글 링크 · 다이어그램 · 플레이그라운드 · 목차 */
  const blockInserts = (
    <>
      <TBtn
       
        square
        tooltip={t("editor.insertPoll")}
        onClick={() => {
          const node = {
            type: "poll", pollId: genPollId(), multiple: false,
            options: [
              { optionId: genPollId(), label: "항목 1" },
              { optionId: genPollId(), label: "항목 2" },
            ],
            children: [{ text: "" }],
          };
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes(node, { at: insertAt });
          setTimeout(() => editor.tf.focus(), 0);
        }}
      >
        <Vote size={14} />
      </TBtn>
      <TBtn
       
        square
        tooltip={t("editor.insertCalendar")}
        onClick={() => {
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes({ type: "calendar", children: [{ text: "" }] }, { at: insertAt });
          setTimeout(() => editor.tf.focus(), 0);
        }}
      >
        <CalendarDays size={14} />
      </TBtn>
      <TBtn
       
        square
        tooltip={t("editor.insertPostLink")}
        onClick={() => { _postLinkTrigger.current?.(); }}
      >
        <FileText size={14} />
      </TBtn>
      <TBtn
       
        square
        tooltip={t("editor.insertDiagram")}
        onClick={() => {
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes({ type: "diagram", data: { nodes: [], edges: [] }, children: [{ text: "" }] }, { at: insertAt });
          setTimeout(() => editor.tf.focus(), 0);
        }}
      >
        <Shapes size={14} />
      </TBtn>
      <TBtn
       
        square
        tooltip={t("editor.mermaid")}
        onClick={() => {
          editor.tf.insertNodes({
            // graphView:"split" = "다이어그램을 직접 추가했다"는 의도 표시.
            // 이게 없으면(=코드블록에 mermaid 를 쓴 경우) 코드만 보인다.
            type: "code_block", lang: "mermaid", graphView: "split",
            children: [
              { type: "code_line", children: [{ text: "graph TD" }] },
              { type: "code_line", children: [{ text: "  A[Start] --> B[End]" }] },
            ],
          });
          setTimeout(() => editor.tf.focus(), 0);
        }}
      >
        <Workflow size={14} />
      </TBtn>
      <TBtn
       
        square
        tooltip={t("editor.insertPlayground")}
        onClick={() => {
          const sel = editor.selection;
          const insertAt = sel ? [sel.anchor.path[0] + 1] : [editor.children.length];
          editor.tf.insertNodes({ type: "playground", data: { template: "", files: {} }, children: [{ text: "" }] }, { at: insertAt });
          setTimeout(() => editor.tf.focus(), 0);
        }}
      >
        <SquareCode size={14} />
      </TBtn>
      <TBtn square tooltip={t("editor.toc")} onClick={() => { insertToc(editor); setTimeout(() => editor.tf.focus(), 0); }}>
        <ListTree size={14} />
      </TBtn>
    </>
  );
  const embedTool = (
      <TBtn
       
        square
        active={showEmbedInput}
        onClick={onToggleEmbedInput}
        tooltip={`${t("editor.insertEmbed")}\nYouTube · Spotify · X`}
      >
        <Film size={14} />
      </TBtn>
  );
  const mathTool = (
      <TBtn active={mathEditing} tooltip={t("editor.insertMath")} onClick={onInsertMath}>∑</TBtn>
  );
  const footnoteTool = (
      <TBtn square tooltip={language === "ko" ? "각주" : "Footnote"} onClick={() => {
        // 현재 각주 번호 계산
        const existing = Array.from(editor.api.nodes({
          at: [],
          match: (n: Record<string, unknown>) => n.type === "footnote_ref",
        }));
        const nextId = String(existing.length + 1);
        // 커서 위치에 참조 삽입
        editor.tf.insertNodes({
          type: "footnote_ref",
          footnoteId: nextId,
          children: [{ text: "" }],
        }, { at: editor.selection ?? undefined });
        // void 뒤로 커서 이동
        editor.tf.move({ unit: "offset" });
        // 문서 끝에 각주 내용 블록 추가
        const lastPath = [editor.children.length];
        editor.tf.insertNodes({
          type: "footnote_content",
          footnoteId: nextId,
          children: [{ text: language === "ko" ? "각주 내용" : "Footnote text" }],
        }, { at: lastPath });
      }}>
        <FootnoteIcon />
      </TBtn>
  );
  const heading1 = (
      <TBtn active={blockType === "h1"} onClick={() => editor.tf.toggleBlock("h1")} tooltip={`${t("editor.heading1")}\n${kb("⌘⌥1")}`}>H1</TBtn>
  );
  const heading2 = (
      <TBtn active={blockType === "h2"} onClick={() => editor.tf.toggleBlock("h2")} tooltip={`${t("editor.heading2")}\n${kb("⌘⌥2")}`}>H2</TBtn>
  );
  const heading3 = (
      <TBtn active={blockType === "h3"} onClick={() => editor.tf.toggleBlock("h3")} tooltip={`${t("editor.heading3")}\n${kb("⌘⌥3")}`}>H3</TBtn>
  );
  const heading4 = (
      <TBtn active={blockType === "h4"} onClick={() => editor.tf.toggleBlock("h4")} tooltip={t("editor.heading4")}>H4</TBtn>
  );

  if (page) {
    const bulletTool = <TBtn square active={isUL} onClick={() => toggleList(editor, { listStyleType: "disc" })} tooltip={t("editor.bulletList")}><List size={14} /></TBtn>;
    const numberTool = <TBtn square active={isOL} onClick={() => toggleList(editor, { listStyleType: "decimal" })} tooltip={t("editor.numberedList")}><ListOrdered size={14} /></TBtn>;
    /* 막대에 내놓지 못한 도구는 메뉴에 나온다 — 한 도구는 늘 둘 중 한 곳에만 있다 */
    const from = (min: BarLevel, tools: React.ReactNode) => (level >= min ? tools : null);
    const below = (min: BarLevel, tools: React.ReactNode) => (level < min ? tools : null);
    const colorMenu = (
      <ToolbarMenu
        narrow
        label={`${t("editor.textColor")} · ${t("editor.bgColor")}`}
        icon={<ColorLetter letter="A" color={currentColor || "var(--text-primary)"} />}
      >
        {() => (
          <>
            <MenuGroup label={t("editor.textColor")} fields>{renderPalette("text")}</MenuGroup>
            <MenuGroup label={t("editor.bgColor")} fields>{renderPalette("bg")}</MenuGroup>
          </>
        )}
      </ToolbarMenu>
    );
    /* ＋ 는 본문에 넣는 것만, ⋯ 는 가끔 쓰는 서식과 글 전체 도구 */
    const insertMenu = (
      <ToolbarMenu label={t("editor.insertBlock")} icon={<Plus size={14} />}>
        {(close) => (
          <MenuGroup label={t("editor.insertBlock")} hideLabel columns onPick={close}>
            {below(1, <>{videoTool}{fileTool}</>)}
            {below(3, audioTool)}
            {below(1, tableTool)}
            {columnTools}
            {below(1, <>{hrTool}{calloutTool}{toggleTool}</>)}
            {below(3, <>{tabsTool}{emojiTool}</>)}
            {blockInserts}
            {below(1, embedTool)}
            {below(3, <>{mathTool}{footnoteTool}</>)}
          </MenuGroup>
        )}
      </ToolbarMenu>
    );
    const moreMenu = (
      <ToolbarMenu label={t("editor.moreTools")} icon={<MoreHorizontal size={14} />}>
        {(close) => (
          <>
            {below(3, (
              <MenuGroup label={t("editor.toolsText")}>
                {below(1, <>{redoTool}{underlineTool}{strikeTool}{codeTool}</>)}
                {kbdTool}
                {scripts}
                {below(1, highlightTool)}
                {colorChip}
                {below(1, clearFormat)}
                {/* 누르면 견본이 한 줄을 다 차지하므로 맨 뒤에 둔다 */}
                {below(1, colorToggle)}
              </MenuGroup>
            ))}
            <MenuGroup label={t("editor.toolsType")} fields>{below(2, fontFields)}{spacingFields}</MenuGroup>
            {below(3, (
              <MenuGroup label={t("editor.toolsParagraph")}>
                {below(1, heading1)}
                {heading4}
                {below(1, <>{numberTool}{todoTool}{quoteAndCode}</>)}
                {below(2, paragraph)}
              </MenuGroup>
            ))}
            <MenuGroup label={t("editor.toolsList")} fields>{listStyles}</MenuGroup>
            <MenuGroup label={t("editor.toolsDocument")} columns onPick={close}>
              {onInsertTemplate && <TBtn onClick={onInsertTemplate} tooltip={t("admin.posts.editor.insertTemplate")}><FilePlus size={14} /></TBtn>}
              {onShowShortcuts && <TBtn onClick={onShowShortcuts} tooltip={t("admin.posts.editor.shortcutsGuide")}><Keyboard size={14} /></TBtn>}
              <TBtn onClick={onToggleHtmlMode} tooltip={t("editor.htmlSource")}><Code2 size={14} /></TBtn>
            </MenuGroup>
          </>
        )}
      </ToolbarMenu>
    );
    return (
      <ControlSizeScope size="sm">
      <FieldVariantScope variant={null}>
      <div
        ref={barRef}
        className={`${styles.toolbar} ${styles.toolbarPage}${level > 0 && !htmlMode ? ` ${styles.toolbarTwoRows}` : ""}`}
        data-editor-toolbar
        role="toolbar"
        aria-label={t("editor.toolbarLabel")}
        {...roving}
      >
        {/* HTML 원문을 고치는 동안에는 서식 도구가 듣지 않는다 — 돌아가는 체크박스만 둔다 */}
        {!htmlMode && level === 0 && (
          <>
            {undoTool}
            {basicMarks}
            {linkTool}
            {heading2}
            {heading3}
            {bulletTool}
            {imageTool}
            {insertMenu}
            {moreMenu}
          </>
        )}
        {/* 윗줄은 글자와 파일, 아랫줄은 문단과 블록 */}
        {!htmlMode && level > 0 && (
          <>
            <div className={styles.toolbarRow}>
              {undoTool}
              {redoTool}
              {divider}
              {from(2, <>{fontFields}{divider}</>)}
              {basicMarks}
              {underlineTool}
              {strikeTool}
              {colorMenu}
              {highlightTool}
              {codeTool}
              {from(3, <>{kbdTool}{scripts}{colorChip}</>)}
              {linkTool}
              {clearFormat}
              {divider}
              {imageTool}
              {videoTool}
              {fileTool}
              {from(3, audioTool)}
            </div>
            <div className={styles.toolbarRow}>
              {heading1}
              {heading2}
              {heading3}
              {from(3, heading4)}
              {divider}
              {from(2, <>{paragraph}{divider}</>)}
              {bulletTool}
              {numberTool}
              {todoTool}
              {quoteAndCode}
              {divider}
              {tableTool}
              {hrTool}
              {calloutTool}
              {toggleTool}
              {from(3, tabsTool)}
              {embedTool}
              {from(3, <>{emojiTool}{mathTool}{footnoteTool}</>)}
              {divider}
              {insertMenu}
              {moreMenu}
            </div>
          </>
        )}
        {htmlMode && (
          <div className={styles.toolbarHtml}>
            <Checkbox checked onChange={onToggleHtmlMode} shape="square" label={t("editor.htmlEditing")} />
          </div>
        )}
      </div>
      </FieldVariantScope>
      </ControlSizeScope>
    );
  }

  return (
    /* 도구 막대 안은 한 높이(sm, 28px) — 편집 화면 전체가 md 범위라 글자 크기 · 줄 간격 · 목록 셀렉트만 32px 로
       커져 28px 단추들과 줄이 어긋났다 */
    <ControlSizeScope size="sm">
    {/* 본문 도구 막대의 칸(링크 주소 등)은 편집 화면의 밑줄 범위를 따르지 않고 제 모양 그대로 */}
    <FieldVariantScope variant={null}>
    <div className={styles.toolbar} data-editor-toolbar>
      {undoTool}
      {redoTool}
      {clearFormat}
      {divider}
      {basicMarks}
      {underlineTool}
      {strikeTool}
      {codeTool}
      {kbdTool}
      {divider}
      {scripts}
      {highlightTool}
      {colorToggle}
      {colorChip}
      {divider}
      {fontFields}
      {spacingFields}
      {divider}
      {paragraph}
      {divider}
      {heading1}
      {heading2}
      {heading3}
      {heading4}
      {divider}
      {listStyles}
      {todoTool}
      {quoteAndCode}
      {divider}
      {linkTool}
      {imageTool}
      {videoTool}
      {fileTool}
      {audioTool}
      {divider}
      {tableTool}
      {columnTools}
      {hrTool}
      {calloutTool}
      {toggleTool}
      {tabsTool}
      {divider}
      {emojiTool}
      {blockInserts}
      {embedTool}
      {mathTool}
      {footnoteTool}
    </div>
    </FieldVariantScope>
    </ControlSizeScope>
  );
});

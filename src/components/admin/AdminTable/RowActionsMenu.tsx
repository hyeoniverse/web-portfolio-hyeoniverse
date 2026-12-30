"use client";

import { useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MoreHorizontal, ArrowUpDown, Download, ChevronRight, ArrowUpToLine, ArrowDownToLine } from "@/components/icons";
import Popover, { MenuItem, MenuItemTrailing, MenuDivider } from "@/components/ui/Popover";
import styles from "./RowActionsMenu.module.css";
import Button from "@/components/ui/Button";
import Pressable from "@/components/ui/Pressable";
import { useLanguage } from "@/providers/LanguageProvider";

interface RowActionsMenuLabels {
  menuTitle?: string;
  move?: string;
  moveCurrent?: string;
  moveToTop?: string;
  moveToBottom?: string;
  apply?: string;
  export?: string;
}

/** 메뉴에 더 넣을 항목 — onClick 이나 href(새 창) 하나를 준다 */
export interface RowMenuItem {
  key: string;
  icon: ReactNode;
  label: ReactNode;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
}

interface RowActionsMenuProps {
  /** 이동 · 내보내기 앞뒤에 놓을 항목. 하나라도 있으면 항목 수와 상관없이 ⋯ 메뉴로 그린다 */
  before?: RowMenuItem[];
  after?: RowMenuItem[];
  /** 터치 화면의 시트 제목 — 시트가 목록을 가리므로 어느 항목의 메뉴인지 적는다 */
  sheetTitle?: string;
  /** 위치 이동 콜백 — undefined 면 Move 액션 숨김 */
  onMove?: (newOrder: number) => void | Promise<void>;
  currentOrder?: number;
  totalCount?: number;
  /** export 콜백 — undefined 면 Export 액션 숨김 */
  onExport?: () => void | Promise<void>;
  labels?: RowActionsMenuLabels;
}

/** Move 입력 UI body — 현재/전체 + 맨앞/맨뒤 + 위치 입력. */
function MovePanelBody({
  currentOrder,
  totalCount,
  labels,
  pos,
  setPos,
  apply,
}: {
  currentOrder: number;
  totalCount: number;
  labels: Required<RowActionsMenuLabels>;
  pos: string;
  setPos: (s: string) => void;
  apply: (n: number) => void;
}) {
  return (
    <div className={styles.moveBody}>
      <div className={styles.meta}>
        {labels.moveCurrent}: <strong>{currentOrder}</strong>{" / "}{totalCount}
      </div>
      <div className={styles.quickRow}>
        <Pressable className={styles.quickBtn} onClick={() => apply(1)}>
          <ArrowUpToLine size={12} />
          {labels.moveToTop}
        </Pressable>
        <Pressable className={styles.quickBtn} onClick={() => apply(totalCount || 1)}>
          <ArrowDownToLine size={12} />
          {labels.moveToBottom}
        </Pressable>
      </div>
      <div className={styles.posRow}>
        <input
          type="number"
          min={1}
          max={totalCount || 1}
          value={pos}
          onChange={(e) => setPos(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              const n = parseInt(pos, 10);
              if (!Number.isNaN(n)) apply(n);
            }
          }}
          className={styles.posInput}
          autoFocus
        />
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            const n = parseInt(pos, 10);
            if (!Number.isNaN(n)) apply(n);
          }}
        >
          {labels.apply}
        </Button>
      </div>
    </div>
  );
}

/** 단일 아이콘 버튼 (kebab 없이) — Popover 의 trigger 또는 standalone 으로 재사용 */
function IconTriggerButton({
  icon,
  title,
  active,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Pressable
      className={`${styles.trigger} ${active ? styles.triggerOpen : ""}`}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {icon}
    </Pressable>
  );
}

function ExtraItem({ item, close }: { item: RowMenuItem; close: () => void }) {
  return (
    <MenuItem
      icon={item.icon}
      label={item.label}
      href={item.href}
      danger={item.danger}
      onClick={() => { close(); item.onClick?.(); }}
    />
  );
}

export default function RowActionsMenu({
  before = [],
  after = [],
  sheetTitle,
  onMove,
  currentOrder = 0,
  totalCount = 0,
  onExport,
  labels: given = {},
}: RowActionsMenuProps) {
  const { t } = useLanguage();
  /* 부르는 쪽이 넘기지 않은 라벨은 관리자 공통 문구로 채운다. 예전에는 한국어 기본값이라, 라벨을 덜 넘긴 목록에서는
     영어 화면에도 "이동"·"맨 앞" 같은 한국어가 나왔다. */
  const labels: Required<RowActionsMenuLabels> = {
    menuTitle: given.menuTitle ?? t("admin.common.actions"),
    move: given.move ?? t("admin.common.moveToPosition"),
    moveCurrent: given.moveCurrent ?? t("admin.common.moveCurrent"),
    moveToTop: given.moveToTop ?? t("admin.common.moveToTop"),
    moveToBottom: given.moveToBottom ?? t("admin.common.moveToBottom"),
    apply: given.apply ?? t("admin.common.apply"),
    export: given.export ?? t("admin.common.exportMd"),
  };
  const [open, setOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [pos, setPos] = useState(String(currentOrder));

  const hasMove = !!onMove && totalCount > 0;
  const hasExport = !!onExport;
  const count = (hasMove ? 1 : 0) + (hasExport ? 1 : 0);
  const hasItems = before.length + after.length > 0;
  if (count === 0 && !hasItems) return null;

  const apply = async (target: number) => {
    if (!onMove) return;
    const clamped = Math.max(1, Math.min(target, totalCount || 1));
    setOpen(false);
    if (clamped === currentOrder) return;
    await onMove(clamped);
  };

  // ── 액션 1개 + Export 만: kebab/popover 없이 바로 노출 ──
  if (count === 1 && hasExport && !hasItems) {
    return (
      <IconTriggerButton
        icon={<Download size={14} />}
        title={labels.export}
        onClick={() => onExport?.()}
      />
    );
  }

  // ── 액션 1개 + Move 만: trigger = Move 아이콘, popover 내용 = Move 입력 UI 직행 ──
  if (count === 1 && hasMove && !hasItems) {
    return (
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setPos(String(currentOrder));
        }}
        placement="bottom-end"
        menu contentClassName={styles.body}
        sheetTitle={labels.move}
        trigger={
          <IconTriggerButton
            icon={<ArrowUpDown size={14} />}
            title={labels.move}
            active={open}
          />
        }
      >
        {() => (
          <MovePanelBody
            currentOrder={currentOrder}
            totalCount={totalCount}
            labels={labels}
            pos={pos}
            setPos={setPos}
            apply={apply}
          />
        )}
      </Popover>
    );
  }

  // ── 액션 2개 이상: kebab + menu (Move 항목 inline 펼침) ──
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setMoveOpen(false);
          setPos(String(currentOrder));
        }
      }}
      placement="bottom-end"
      menu contentClassName={styles.body}
      sheetTitle={sheetTitle || labels.menuTitle}
      trigger={
        <IconTriggerButton
          icon={<MoreHorizontal size={16} />}
          title={labels.menuTitle}
          active={open}
        />
      }
    >
      {({ close }) => (
        <>
          {before.map((it) => <ExtraItem key={it.key} item={it} close={close} />)}
          {hasMove && (
            <MenuItem
              icon={<ArrowUpDown size={14} />}
              label={labels.move}
              active={moveOpen}
              ariaExpanded={moveOpen}
              onClick={() => setMoveOpen((v) => !v)}
              trailing={<MenuItemTrailing open={moveOpen}><ChevronRight size={14} /></MenuItemTrailing>}
            />
          )}
          <AnimatePresence initial={false}>
            {hasMove && moveOpen && (
              <motion.div
                key="move-panel"
                className={styles.movePanel}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{
                  height: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: 0.2, ease: "easeOut" },
                }}
              >
                <motion.div
                  initial={{ y: -6 }}
                  animate={{ y: 0 }}
                  exit={{ y: -6 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <MovePanelBody
                    currentOrder={currentOrder}
                    totalCount={totalCount}
                    labels={labels}
                    pos={pos}
                    setPos={setPos}
                    apply={apply}
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
          {hasMove && hasExport && !hasItems && <MenuDivider />}
          {hasExport && (
            <MenuItem
              icon={<Download size={14} />}
              label={labels.export}
              onClick={() => { onExport?.(); close(); }}
            />
          )}
          {after.length > 0 && <MenuDivider />}
          {after.map((it) => <ExtraItem key={it.key} item={it} close={close} />)}
        </>
      )}
    </Popover>
  );
}

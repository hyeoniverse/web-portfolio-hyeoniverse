"use client";

import { useEffect, useCallback, useRef, type ReactNode } from "react";
import { ChevronDown } from "@/components/icons";
import Checkbox from "@/components/ui/Checkbox";
import { SkeletonLine } from "@/components/ui/Skeleton";
import Pagination from "@/components/ui/Pagination";
import LoadError from "@/components/admin/LoadError";
import RowActionsMenu, { type RowMenuItem } from "@/components/admin/AdminTable/RowActionsMenu";
import styles from "./SubTable.module.css";
import Button from "@/components/ui/Button";
import Pressable from "@/components/ui/Pressable";
import { useLanguage } from "@/providers/LanguageProvider";
import { fillTemplate } from "@/utils/format";

/* ── Types ── */
export interface SubTableColumn<T> {
  key: string;
  label: string;
  className?: string;
  render: (item: T, index: number) => ReactNode;
  skeletonWidth?: string;
  /** 헤더에서 이 열이 차지할 column 수 (기본 1). 다음 열의 헤더는 숨겨진다. */
  headerSpan?: number;
  /** 좁은 화면에서는 머리줄이 없다 — 숫자만으로 뜻을 알 수 없는 값 앞에 열 이름을 붙인다 */
  narrowLabel?: boolean;
}

interface SubTableBulkAction {
  label: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}

export interface SubTableProps<T extends { id: string }> {
  /* Toggle header */
  icon?: ReactNode;
  title: ReactNode;
  count?: number;
  hint?: ReactNode;
  open: boolean;
  onToggle: () => void;
  headerExtra?: ReactNode;

  /* Table */
  allItems: T[];
  columns: SubTableColumn<T>[];
  gridTemplate: string;

  /* Selection */
  selected: Set<string>;
  onSelectChange: (next: Set<string>) => void;
  bulkActions?: SubTableBulkAction[];

  /* Pagination */
  page: number;
  perPage: number;
  onPageChange: (page: number) => void;

  /* States */
  emptyMessage?: string;
  loading?: boolean;
  /** 목록을 불러오지 못했는가 — 빈 목록 대신 오류와 다시 시도를 보이고 개수를 감춘다(onRetry 와 함께) */
  loadFailed?: boolean;
  onRetry?: () => void;
  skeletonRows?: number;

  /* Row interactions */
  onRowHover?: (item: T, e: React.MouseEvent) => void;
  onRowLeave?: () => void;
  onRowClick?: (item: T, e: React.MouseEvent) => void;
  /** 좁은 화면에서 단추 열(key "actions") 대신 ⋯ 메뉴에 넣을 항목. danger 항목은 선 아래에 놓인다 */
  rowMenu?: (item: T) => RowMenuItem[];
  /** ⋯ 메뉴 시트의 제목 — 어느 항목인지 */
  getTitle?: (item: T) => string;

  /* Slots */
  filterBar?: ReactNode;
}

export { styles as subTableStyles };

const ChevronIcon = () => (
  <ChevronDown size={14} />
);

export default function SubTable<T extends { id: string }>({
  icon,
  title,
  count,
  hint,
  open,
  onToggle,
  headerExtra,
  allItems,
  columns,
  gridTemplate,
  selected,
  onSelectChange,
  bulkActions,
  page,
  perPage,
  onPageChange,
  emptyMessage = "No items",
  loading = false,
  loadFailed = false,
  onRetry,
  skeletonRows = 3,
  onRowHover,
  onRowLeave,
  onRowClick,
  rowMenu,
  getTitle,
  filterBar,
}: SubTableProps<T>) {
  const { t } = useLanguage();
  /* Grid: checkbox col + user columns */
  // 체크박스 열은 내용에 맞춰 — 고정 28px 대신 max-content
  const fullGrid = `max-content ${gridTemplate}`;
  const gridStyle = { gridTemplateColumns: fullGrid };

  /* 제목부터 단추 앞까지 한 묶음(.colMain) — AdminTable 과 같다. 넓은 화면에서는 display: contents */
  const mainStart = Math.max(0, columns.findIndex((c) => c.key === "title"));
  const leadColumns = columns.slice(0, mainStart);
  const mainColumns = columns.slice(mainStart).filter((c) => c.key !== "actions");
  const actionColumns = columns.slice(mainStart).filter((c) => c.key === "actions");

  /* Paginated items */
  const pageItems = allItems.slice((page - 1) * perPage, page * perPage);
  const totalPages = Math.max(1, Math.ceil(allItems.length / perPage));

  /* Selection helpers
     머리줄의 전체 선택은 지금 보이는 쪽의 항목만 고르고 푼다. 예전에는 모든 쪽의 항목을 골라서, 휴지통 첫 쪽
     10개를 고른다고 누른 뒤 영구 삭제하면 보이지 않는 쪽까지 휴지통이 통째로 비었다. 다른 쪽에서 직접 고른
     항목은 그대로 둔다(일괄 막대의 개수가 전체 선택 수를 보인다). */
  const allSelected = pageItems.length > 0 && pageItems.every((item) => selected.has(item.id));
  const someSelected = pageItems.some((item) => selected.has(item.id)) && !allSelected;

  const toggleSelectAll = useCallback(() => {
    const next = new Set(selected);
    for (const item of pageItems) {
      if (allSelected) next.delete(item.id);
      else next.add(item.id);
    }
    onSelectChange(next);
  }, [pageItems, allSelected, selected, onSelectChange]);

  const toggleSelect = useCallback((id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onSelectChange(next);
  }, [selected, onSelectChange]);

  /* Drag-to-select */
  const dragStart = useRef<number | null>(null);
  const dragAdding = useRef(true);
  const dragMoved = useRef(false);

  const handleMouseDown = useCallback((idx: number, id: string) => {
    dragStart.current = idx;
    dragAdding.current = !selected.has(id);
    dragMoved.current = false;
  }, [selected]);

  const handleMouseEnter = useCallback((idx: number) => {
    if (dragStart.current === null) return;
    dragMoved.current = true;
    const start = Math.min(dragStart.current, idx);
    const end = Math.max(dragStart.current, idx);
    const next = new Set(selected);
    for (let i = start; i <= end; i++) {
      if (dragAdding.current) next.add(pageItems[i].id);
      else next.delete(pageItems[i].id);
    }
    onSelectChange(next);
  }, [selected, pageItems, onSelectChange]);

  useEffect(() => {
    const onMouseUp = () => { dragStart.current = null; };
    window.addEventListener("mouseup", onMouseUp);
    return () => window.removeEventListener("mouseup", onMouseUp);
  }, []);

  const skeletonCell = (col: SubTableColumn<T>) => (
    <span key={col.key} className={col.className}>
      <SkeletonLine width={col.skeletonWidth ?? "60%"} />
    </span>
  );
  const cell = (col: SubTableColumn<T>, item: T, idx: number) => (
    <span key={col.key} className={col.className} data-label={col.narrowLabel ? col.label : undefined}>
      {col.render(item, (page - 1) * perPage + idx)}
    </span>
  );

  return (
    <div className={styles.section}>
      {/* Toggle header */}
      <div className={styles.headerRow}>
        <Pressable className={styles.toggle} onClick={onToggle}>
          {icon}
          <span>
            {title}
            {/* 0 개도 숫자를 보여 준다 — 숫자가 없으면 "아직 안 세어 본 것" 처럼 읽힌다 */}
            {count != null && !loadFailed && ` (${count})`}
          </span>
          <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}>
            <ChevronIcon />
          </span>
          {hint && <span className={styles.hint}>{hint}</span>}
        </Pressable>
        {headerExtra}
      </div>

      {/* Collapsible body */}
      <div className={`${styles.body} ${open ? styles.bodyOpen : ""}`}>
        <div>
          {/* Filter bar slot */}
          {filterBar}

          {/* Loading skeleton */}
          {loading ? (
            <div className={styles.tableScroll}>
              <div className={styles.tableInner}>
                <ul className={styles.list}>
                  {Array.from({ length: skeletonRows }, (_, i) => (
                    <li key={i} className={styles.row} style={{ ...gridStyle, opacity: 0.4 }}>
                      <span className={styles.colCheck} />
                      {leadColumns.map(skeletonCell)}
                      <span className={styles.colMain}>{mainColumns.map(skeletonCell)}</span>
                      {actionColumns.map(skeletonCell)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : loadFailed && onRetry ? (
            /* 접혀 있을 때는 그리지 않는다 — 안 보이는 단추에 초점이 간다 */
            open && <LoadError onRetry={onRetry} circle={false} />
          ) : allItems.length === 0 ? (
            <p className={styles.empty}>{emptyMessage}</p>
          ) : (
            <div className={styles.tableScroll}>
              <div className={styles.tableInner}>
              {/* Bulk bar */}
              <div className={`${styles.bulkBar} ${selected.size > 0 ? styles.bulkBarOpen : ""}`}>
                <span>{fillTemplate(t("admin.common.selectedCount"), { count: selected.size })}</span>
                {bulkActions?.map((action, i) => (
                  <Button
                    key={i}
                    variant="outline"
                    disabled={action.disabled}
                    onClick={action.onClick}
                  >
                    {action.label}
                  </Button>
                ))}
                <Pressable className={styles.bulkCancel} onClick={() => onSelectChange(new Set())}>
                  ✕
                </Pressable>
              </div>

              {/* Table header */}
              <div className={styles.tableHeader} style={gridStyle}>
                <span className={styles.colCheck}>
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={toggleSelectAll}
                    shape="square"
                  />
                </span>
                {(() => {
                  const els: ReactNode[] = [];
                  let skip = 0;
                  for (const col of columns) {
                    if (skip > 0) { skip--; continue; }
                    const span = col.headerSpan ?? 1;
                    els.push(
                      <span
                        key={col.key}
                        className={col.className}
                        style={span > 1 ? { gridColumn: `span ${span}` } : undefined}
                      >
                        {col.label}
                      </span>
                    );
                    skip = span - 1;
                  }
                  return els;
                })()}
              </div>

              {/* Rows */}
              <ul className={styles.list} onMouseUp={() => { dragStart.current = null; }}>
                {pageItems.map((item, idx) => (
                  <li
                    key={item.id}
                    className={styles.row}
                    style={gridStyle}
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      handleMouseDown(idx, item.id);
                    }}
                    onMouseEnter={(e) => {
                      handleMouseEnter(idx);
                      onRowHover?.(item, e);
                    }}
                    onMouseLeave={() => onRowLeave?.()}
                    onClick={(e) => {
                      /* 행 안의 단추·링크를 누른 건 행을 누른 게 아니다 — 휴지통의 복구·연장·삭제를
                         누르면 미리보기까지 같이 열렸다 */
                      if ((e.target as Element | null)?.closest?.("button, a, input, label, [role=\"button\"]")) return;
                      onRowClick?.(item, e);
                    }}
                  >
                    <span className={styles.colCheck} onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selected.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        shape="square"
                      />
                    </span>
                    {leadColumns.map((col) => cell(col, item, idx))}
                    <span className={styles.colMain}>{mainColumns.map((col) => cell(col, item, idx))}</span>
                    {actionColumns.map((col) => cell(col, item, idx))}
                    {rowMenu && (
                      /* 메뉴는 포털로 뜨지만 눌림은 여기로 올라온다 — 줄의 미리보기 · 끌어서 고르기로 넘기지 않는다 */
                      <span className={styles.rowMenu} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                        <RowActionsMenu
                          sheetTitle={getTitle?.(item)}
                          before={rowMenu(item).filter((m) => !m.danger)}
                          after={rowMenu(item).filter((m) => m.danger)}
                        />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              </div>
            </div>
          )}

          <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
        </div>
      </div>
    </div>
  );
}

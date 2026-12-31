"use client";

// ── TOC Kit ──
// 문서 내 목차 블록. 현재 문서의 heading 목록을 실시간으로 보여주고, 클릭 시 해당 heading
// 으로 스크롤한다. @platejs/toc 의 useTocElementState/useTocElement 사용.

import * as React from "react";
import { PlateElement, useEditorRef, type PlateElementProps } from "platejs/react";
import { TocPlugin, useTocElementState } from "@platejs/toc/react";
import { useLanguage } from "@/providers/LanguageProvider";
import { getEditorScroller, getPinnedToolbarBottom } from "../utils";
import styles from "../../RichTextEditor.module.css";
import Pressable from "@/components/ui/Pressable";

// headingList 항목 타입 — @platejs/toc 의 useTocElementState 반환에서 파생(내부 타입 직접 import 회피).
type TocHeading = ReturnType<typeof useTocElementState>["headingList"][number];

function TocElement(props: PlateElementProps) {
  const { t } = useLanguage();
  const editor = useEditorRef();
  const state = useTocElementState();
  const { headingList } = state;
  // 들여쓰기는 글의 가장 높은 단계를 0 으로 — 리더(readerExtras/toc)와 같은 기준
  const top = headingList.length ? Math.min(...headingList.map((h) => h.depth)) : 1;

  // 항목 클릭 → 해당 heading 으로 스크롤. @platejs/toc 기본은 스크롤 컨테이너 판정을 놓치면 window(전체 페이지)를
  // 스크롤한다 → 여기선 본문을 움직이는 상자(getEditorScroller)만 직접 스크롤한다.
  const scrollToHeading = React.useCallback((h: TocHeading) => {
    try {
      const entry = editor.api.node(h.path);
      const dom = entry ? (editor.api.toDOMNode(entry[0]) as HTMLElement | null) : null;
      const editorEl = (dom?.closest('[data-slate-editor="true"]')
        || document.querySelector('[data-slate-editor="true"]')) as HTMLElement | null;
      if (!dom || !editorEl) return;
      const container = getEditorScroller(editorEl);
      const viewTop = container === editorEl ? editorEl.getBoundingClientRect().top : getPinnedToolbarBottom();
      const top = container.scrollTop + (dom.getBoundingClientRect().top - viewTop) - 12;
      container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    } catch { /* noop */ }
  }, [editor]);

  return (
    <PlateElement {...props}>
      <div className={styles.toc} contentEditable={false}>
        <p className={styles.tocTitle}>{t("editor.toc")}</p>
        {headingList.length === 0 ? (
          <div className={styles.tocEmpty}>{t("editor.tocEmpty")}</div>
        ) : (
          headingList.map((h) => (
            <Pressable
              key={h.id}
              className={styles.tocItem}
              data-depth={h.depth}
              data-level={h.depth - top}
              onClick={() => scrollToHeading(h)}
            >
              {h.title}
            </Pressable>
          ))
        )}
      </div>
      {props.children}
    </PlateElement>
  );
}

export const TocKit = [
  TocPlugin.configure({
    render: { node: TocElement },
    // 저장된 마커(<div data-toc>) → toc 노드 복원
    parsers: {
      html: {
        deserializer: {
          rules: [{ validNodeName: "DIV" }],
          query: ({ element }: { element: HTMLElement }) => element.hasAttribute("data-toc"),
          parse: () => ({ type: "toc", children: [{ text: "" }] }),
        },
      },
    },
  }),
];

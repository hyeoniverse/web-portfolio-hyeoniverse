import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Plate, createPlateEditor } from "platejs/react";
import { LanguageProvider } from "@/providers/LanguageProvider";
import { EditorKit } from "@/components/posts/plate/editor-kit";
import { createTextStyleStore } from "@/components/posts/plate/hooks";
import MainToolbar from "@/components/posts/plate/toolbars/MainToolbar";

vi.mock("@/hooks/useCustomFonts", async (orig) => {
  const real = await orig<typeof import("@/hooks/useCustomFonts")>();
  return { ...real, useCustomFonts: () => [] };
});

/* 글 편집 화면의 도구 막대 — 막대 · ＋(삽입) · ⋯(서식)으로 나뉜다. 막대가 좁으면 일부가 ⋯ 로 옮겨 가는데,
   그때 어느 쪽에도 없는 도구가 생기면 폰에서는 그 기능을 쓸 수 없다 */

const noop = () => {};

function renderBar(width: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  const editor = createPlateEditor({ plugins: EditorKit, value: [{ type: "p", children: [{ text: "본문" }] }] as never });
  render(
    <LanguageProvider>
      <Plate editor={editor}>
        <MainToolbar
          layout="page" editor={editor} isMac textStyle={createTextStyleStore()} postLang="ko"
          showLinkInput={false} onToggleLinkInput={noop} showEmbedInput={false} onToggleEmbedInput={noop}
          onAddImage={noop} onAddFile={noop} onAddAudio={noop} onInsertMath={noop}
          htmlMode={false} onToggleHtmlMode={noop} onInsertTemplate={noop} onShowShortcuts={noop}
        />
      </Plate>
    </LanguageProvider>,
  );
  return screen.getByRole("toolbar");
}

const names = (root: Element) =>
  [...root.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").split(",")[0]);

function openMenu(bar: HTMLElement, name: string) {
  fireEvent.click([...bar.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name)!);
  return document.querySelector("[class*='toolbarMoreBody']")!;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("글 편집 화면의 도구 막대", () => {
  it("넓으면 자주 쓰는 도구를 막대에 바로 둔다", () => {
    expect(names(renderBar(840))).toEqual(expect.arrayContaining(["Undo", "Redo", "S", "Blockquote", "Code Block"]));
  });

  it("＋ 에는 넣는 것만, ⋯ 에는 서식만 있다", () => {
    const insert = names(openMenu(renderBar(840), "Insert"));
    expect(insert).toContain("Insert Table");
    expect(insert).not.toContain("H1");
    cleanup();
    const more = names(openMenu(renderBar(840), "More formatting"));
    expect(more).toContain("H1");
    expect(more).not.toContain("Insert Table");
  });

  it("좁아서 막대에서 빠진 도구는 모두 ⋯ 안에 있다", () => {
    const wide = names(renderBar(840));
    cleanup();
    const bar = renderBar(374);
    const inBar = names(bar);
    const inMenu = names(openMenu(bar, "More formatting"));
    const moved = wide.filter((n) => !inBar.includes(n));
    expect(moved.length).toBeGreaterThan(0);
    /* 글자색 · 배경색은 막대에서는 한 단추, 메뉴에서는 두 단추다 */
    const missing = moved.flatMap((n) => n.split(" · ")).filter((n) => !inMenu.includes(n));
    expect(missing).toEqual([]);
  });
});

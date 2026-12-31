import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

/* 메뉴의 도구는 그림(aria-hidden) 뒤에 이름을 적는다. 수식은 막대에서 ∑ 글자가 곧 이름이라 그대로 맞춘다 */
const names = (root: Element) =>
  [...root.querySelectorAll("button")].map((b) => {
    const icon = b.querySelector(":scope > [aria-hidden] + span")?.previousElementSibling;
    if (icon) return icon.textContent === "∑" ? "∑" : icon.nextElementSibling!.textContent!;
    return (b.getAttribute("aria-label") ?? b.textContent ?? "").split(",")[0];
  });

function openMenu(bar: HTMLElement, name: string) {
  fireEvent.click([...bar.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name)!);
  return document.querySelector("[class*='toolbarMoreBody']")!;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("글 편집 화면의 도구 막대", () => {
  it("넓으면 글꼴 · 정렬 · 표까지 막대에 바로 둔다", () => {
    expect(names(renderBar(858))).toEqual(expect.arrayContaining(["Redo", "S", "H1", "Align Left", "Blockquote", "Insert Table", "Insert Callout"]));
  });

  it("＋ 에는 넣는 것만, ⋯ 에는 서식만 있다", () => {
    const insert = names(openMenu(renderBar(374), "Insert"));
    expect(insert).toContain("Insert Table");
    expect(insert).not.toContain("H1");
    cleanup();
    const more = names(openMenu(renderBar(374), "More formatting"));
    expect(more).toContain("H1");
    expect(more).not.toContain("Insert Table");
  });

  /* 글자색 · 배경색은 막대에서는 한 단추, 메뉴에서는 두 단추다 */
  const everyTool = (width: number) => {
    const bar = renderBar(width);
    const all = [...names(bar), ...names(openMenu(bar, "Insert"))];
    fireEvent.keyDown(document, { key: "Escape" });
    cleanup();
    all.push(...names(openMenu(renderBar(width), "More formatting")));
    cleanup();
    return all.flatMap((n) => n.split(" · "));
  };

  it("막대 너비가 달라도 쓸 수 있는 도구는 같다", () => {
    const full = new Set(everyTool(858));
    for (const width of [374, 500, 700]) {
      const tools = new Set(everyTool(width));
      expect([...full].filter((n) => !tools.has(n))).toEqual([]);
      expect([...tools].filter((n) => !full.has(n))).toEqual([]);
    }
  });

  it("막대에 있는 도구를 메뉴에 또 두지 않는다", () => {
    for (const width of [374, 500, 700, 858]) {
      const bar = renderBar(width);
      const inBar = names(bar);
      expect(names(openMenu(bar, "Insert")).filter((n) => inBar.includes(n))).toEqual([]);
      cleanup();
      expect(names(openMenu(renderBar(width), "More formatting")).filter((n) => inBar.includes(n))).toEqual([]);
      cleanup();
    }
  });

  it("Tab 으로는 한 번만 멈추고, 화살표로 옮긴 도구를 기억한다", () => {
    const bar = renderBar(858);
    const stops = () => [...bar.querySelectorAll<HTMLElement>("button:not(:disabled)")].filter((b) => b.tabIndex === 0);
    expect(stops()).toHaveLength(1);
    const first = stops()[0];
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(document.activeElement).not.toBe(first);
    expect(stops()).toEqual([document.activeElement]);
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(first);
  });

  it("키보드로 연 메뉴는 초점을 받고, 닫으면 연 단추로 돌려준다", async () => {
    const bar = renderBar(858);
    const trigger = [...bar.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Insert")!;
    trigger.focus();
    fireEvent.click(trigger, { detail: 0 });
    const body = document.querySelector("[class*='toolbarMoreBody']")!;
    await waitFor(() => expect(body.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("마우스로 연 메뉴는 초점을 옮기지 않는다", async () => {
    const bar = renderBar(858);
    const trigger = [...bar.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Insert")!;
    fireEvent.click(trigger, { detail: 1 });
    await new Promise((r) => requestAnimationFrame(r));
    expect(document.querySelector("[class*='toolbarMoreBody']")!.contains(document.activeElement)).toBe(false);
  });
});

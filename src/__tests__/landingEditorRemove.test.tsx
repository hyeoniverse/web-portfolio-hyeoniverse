import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/providers/LanguageProvider";
import { useModalStore } from "@/stores/modalStore";
import LandingEditor, { hasContent } from "@/components/works/landing/editor/LandingEditor";

const section = (id: string, ko: string) => ({ id, title: { ko, en: "" }, body: { ko: "", en: "" }, items: [] });

function remove(ko: string) {
  const onChange = vi.fn();
  const value = { eyebrow: { ko: "", en: "" }, hero: [], sections: [section("a", ko), section("b", "남는 섹션")] };
  render(<LanguageProvider><LandingEditor value={value} lang="ko" onUpload={vi.fn()} onChange={onChange} /></LanguageProvider>);
  /* 지우기는 펼친 내용의 맨 아래에 있다 */
  fireEvent.click(screen.getAllByRole("button", { name: /펼치기|expand$/ })[0]);
  /* 줄(li)도 끌기용 role="button" 이라 이름에 안의 글자가 다 들어온다 — 진짜 단추만 고른다 */
  fireEvent.click(screen.getAllByRole("button", { name: /섹션 지우기|removeSection$/ }).find((el) => el.tagName === "BUTTON")!);
  return onChange;
}

afterEach(() => { cleanup(); useModalStore.setState({ modals: [] }); });

describe("랜딩 편집기의 섹션 지우기", () => {
  it("내용이 있으면 묻고, 확인해야 지운다", () => {
    const onChange = remove("소개");
    expect(onChange).not.toHaveBeenCalled();
    const [modal] = useModalStore.getState().modals;
    (modal.content as React.ReactElement<{ onConfirm: () => void }>).props.onConfirm();
    expect(onChange.mock.calls[0][0].sections.map((s: { id: string }) => s.id)).toEqual(["b"]);
  });

  it("비어 있으면 바로 지운다", () => {
    expect(remove("")).toHaveBeenCalledOnce();
    expect(useModalStore.getState().modals).toHaveLength(0);
  });

  it("종류 · 배치만 있는 새 장면은 빈 것으로 본다", () => {
    expect(hasContent({ kind: "frame", at: "wide", alt: { ko: "", en: "" } })).toBe(false);
    expect(hasContent({ kind: "frame", at: "wide", src: "/a.png", alt: { ko: "", en: "" } })).toBe(true);
  });
});

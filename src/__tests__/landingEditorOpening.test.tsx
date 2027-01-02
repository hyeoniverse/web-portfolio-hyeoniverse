import { useState } from "react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LanguageProvider } from "@/providers/LanguageProvider";
import LandingEditor from "@/components/works/landing/editor/LandingEditor";
import type { LandingItem, WorkLanding } from "@/lib/workLanding";

const frame = (src: string): LandingItem => ({ kind: "frame", at: "bleed", src, alt: { ko: "", en: "" } });
const EXPAND = /펼치기|expand$/;

function Harness({ hero }: { hero: LandingItem[] }) {
  const [value, setValue] = useState<WorkLanding>({
    eyebrow: { ko: "", en: "" }, hero,
    sections: [{ id: "a", title: { ko: "소개", en: "" }, body: { ko: "", en: "" }, items: [] }],
  });
  return <LanguageProvider><LandingEditor value={value} lang="ko" onUpload={vi.fn()} onChange={setValue} /></LanguageProvider>;
}
const opening = () => screen.getByRole("heading", { name: /첫 장면|landing\.hero$/ }).parentElement!.parentElement!;
const scenes = () => within(opening());

afterEach(cleanup);

describe("랜딩 편집기의 첫 장면", () => {
  it("비었으면 펼치기 대신 더하기 단추를 두고, 지우기 · 순서 바꾸기는 없다", () => {
    render(<Harness hero={[]} />);
    expect(scenes().getByRole("button", { name: /장면 추가|addScene$/ })).toBeTruthy();
    expect(scenes().queryByRole("button", { name: EXPAND })).toBeNull();
    expect(scenes().queryByRole("button", { name: /섹션 지우기|removeSection$/ })).toBeNull();
  });

  it("마지막 장면을 지우면 더하기 단추로 돌아가고 초점도 그리로 간다", () => {
    render(<Harness hero={[{ kind: "frame", at: "wide", alt: { ko: "", en: "" } }]} />);
    fireEvent.click(scenes().getByRole("button", { name: EXPAND }));
    fireEvent.click(scenes().getByRole("button", { name: /장면 지우기|removeItem$/ }));
    expect(document.activeElement).toBe(scenes().getByRole("button", { name: /장면 추가|addScene$/ }));
  });

  it("한 장이면 펼치자마자 타일 없이 그 장면의 폼만 열린다", () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    fireEvent.click(scenes().getByRole("button", { name: EXPAND }));
    expect(scenes().getByRole("button", { name: /장면 지우기|removeItem$/ })).toBeTruthy();
    expect(scenes().queryByRole("button", { name: /^1/ })).toBeNull();
    expect(scenes().getByRole("button", { name: /장면 추가|addScene$/ })).toBeTruthy();
  });

  it("한 장일 때 더하면 타일 줄로 바뀌고 새 장면이 열리며, 초점은 이 구획에 남는다", async () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    fireEvent.click(scenes().getByRole("button", { name: EXPAND }));
    fireEvent.click(scenes().getByRole("button", { name: /장면 추가|addScene$/ }));
    fireEvent.click(await screen.findByText(/^숫자$|kind\.numbers$/));
    expect(scenes().queryByRole("button", { name: /장면 추가|addScene$/ })).toBeNull();
    expect(scenes().getByRole("button", { name: /장면 지우기|removeItem$/ })).toBeTruthy();
    expect(opening().contains(document.activeElement)).toBe(true);
  });

  it("접힌 줄과 펼친 줄 모두 펼치기가 맨 끝, 지우기는 그 앞이다", () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    const order = () => scenes().getAllByRole("button").filter((b) => !b.closest("[inert]")).map((b) => b.getAttribute("aria-label") ?? "");
    const closed = order();
    expect(closed.at(-2)).toMatch(/장면 지우기|removeItem$/);
    expect(closed.at(-1)).toMatch(EXPAND);
    fireEvent.click(scenes().getByRole("button", { name: EXPAND }));
    const names = order();
    const toggle = names.findIndex((n) => /접기|collapse$/.test(n));
    expect(names[toggle - 1]).toMatch(/장면 지우기|removeItem$/);
  });

  it("두 장에서 한 장이 되면 초점이 접힌 줄의 지우기로 가지 않는다", () => {
    render(<Harness hero={[{ kind: "frame", at: "wide", alt: { ko: "", en: "" } }, frame("/b.webp")]} />);
    fireEvent.click(scenes().getByRole("button", { name: /^1/ }));
    fireEvent.click(scenes().getByRole("button", { name: /장면 지우기|removeItem$/ }));
    expect(opening().contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(scenes().getByRole("button", { name: /장면 지우기|removeItem$/ }));
  });

  it("접으면 폼 안의 단추와 입력칸은 초점을 받지 않는다", () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    fireEvent.click(scenes().getByRole("button", { name: EXPAND }));
    const view = scenes().getByRole("button", { name: /크게 보기|landing\.view$/ });
    expect(view.closest("[inert]")).toBeNull();
    fireEvent.click(scenes().getByRole("button", { name: /접기|collapse$/ }));
    expect(view.isConnected).toBe(true);
    expect(view.closest("[inert]")).not.toBeNull();
  });

  it("여러 장이면 타일을 바로 늘어놓고, 고를 때까지 폼을 열지 않는다", () => {
    render(<Harness hero={[frame("/a.webp"), frame("/b.webp")]} />);
    expect(scenes().queryByRole("button", { name: EXPAND })).toBeNull();
    expect(scenes().queryByRole("button", { name: /장면 지우기|removeItem$/ })).toBeNull();
    fireEvent.click(scenes().getByRole("button", { name: /^1/ }));
    expect(scenes().getByRole("button", { name: /장면 지우기|removeItem$/ })).toBeTruthy();
  });
});

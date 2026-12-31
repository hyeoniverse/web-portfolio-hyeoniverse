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
const firstRow = () => within(screen.getAllByRole("listitem")[0]);

afterEach(cleanup);

describe("랜딩 편집기의 첫 장면 줄", () => {
  it("비었으면 펼치기 대신 더하기 단추를 두고, 지우기 · 순서 바꾸기는 없다", () => {
    render(<Harness hero={[]} />);
    expect(firstRow().getByRole("button", { name: /장면 추가|addScene$/ })).toBeTruthy();
    expect(firstRow().queryByRole("button", { name: EXPAND })).toBeNull();
    expect(firstRow().queryByRole("button", { name: /섹션 지우기|removeSection$/ })).toBeNull();
  });

  it("마지막 장면을 지우면 더하기 단추로 돌아가고 초점도 그리로 간다", () => {
    render(<Harness hero={[{ kind: "frame", at: "wide", alt: { ko: "", en: "" } }]} />);
    fireEvent.click(firstRow().getByRole("button", { name: EXPAND }));
    fireEvent.click(firstRow().getByRole("button", { name: /장면 지우기|removeItem$/ }));
    expect(document.activeElement).toBe(firstRow().getByRole("button", { name: /장면 추가|addScene$/ }));
  });

  it("한 장이면 펼치자마자 타일 없이 그 장면의 폼만 열린다", () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    fireEvent.click(firstRow().getByRole("button", { name: EXPAND }));
    expect(firstRow().getByRole("button", { name: /장면 지우기|removeItem$/ })).toBeTruthy();
    expect(firstRow().queryByRole("button", { name: /^1/ })).toBeNull();
    expect(firstRow().getByRole("button", { name: /장면 추가|addScene$/ })).toBeTruthy();
  });

  it("한 장일 때 더하면 타일 줄로 바뀌고 새 장면이 열리며, 초점은 이 줄에 남는다", async () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    fireEvent.click(firstRow().getByRole("button", { name: EXPAND }));
    fireEvent.click(firstRow().getByRole("button", { name: /장면 추가|addScene$/ }));
    fireEvent.click(await screen.findByText(/^숫자$|kind\.numbers$/));
    expect(firstRow().queryByRole("button", { name: /장면 추가|addScene$/ })).toBeNull();
    expect(firstRow().getByRole("button", { name: /장면 지우기|removeItem$/ })).toBeTruthy();
    expect(screen.getAllByRole("listitem")[0].contains(document.activeElement)).toBe(true);
  });

  it("접으면 안의 단추와 입력칸은 초점을 받지 않는다", () => {
    render(<Harness hero={[frame("/a.webp")]} />);
    fireEvent.click(firstRow().getByRole("button", { name: EXPAND }));
    const remove = firstRow().getByRole("button", { name: /장면 지우기|removeItem$/ });
    expect(remove.closest("[inert]")).toBeNull();
    fireEvent.click(firstRow().getByRole("button", { name: /접기|collapse$/ }));
    expect(remove.isConnected).toBe(true);
    expect(remove.closest("[inert]")).not.toBeNull();
  });

  it("여러 장이면 고를 때까지 폼을 열지 않는다", () => {
    render(<Harness hero={[frame("/a.webp"), frame("/b.webp")]} />);
    fireEvent.click(firstRow().getByRole("button", { name: EXPAND }));
    expect(firstRow().queryByRole("button", { name: /장면 지우기|removeItem$/ })).toBeNull();
  });
});

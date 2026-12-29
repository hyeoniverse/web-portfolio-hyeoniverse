import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import ko from "@/locales/ko.admin.json";

vi.mock("@/providers/LanguageProvider", () => ({
  useLanguage: () => ({
    t: (key: string) => key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], ko) as string,
  }),
}));

import PublishCountTitle from "@/components/admin/PublishCountTitle";

afterEach(cleanup);
const text = (counts: { total: number; published: number } | null) =>
  render(<PublishCountTitle title="POSTS" counts={counts} />).container.textContent;

describe("PublishCountTitle", () => {
  it("전체와 발행 개수를 이름을 붙여 보여 준다", () => {
    expect(text({ total: 45, published: 12 })).toBe("POSTS 전체 45 · 발행 12");
  });
  it("모두 발행했으면 전체만 보여 준다", () => {
    expect(text({ total: 45, published: 45 })).toBe("POSTS 전체 45");
  });
  it("하나도 발행하지 않았으면 발행 0 을 보여 준다", () => {
    expect(text({ total: 3, published: 0 })).toBe("POSTS 전체 3 · 발행 0");
  });
  it("아직 받지 못했으면 제목만 보여 준다", () => {
    expect(text(null)).toBe("POSTS");
  });
});

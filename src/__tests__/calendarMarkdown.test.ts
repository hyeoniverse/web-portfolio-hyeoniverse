import { describe, it, expect } from "vitest";
import { toMarkdown } from "@/components/posts/plate/calendar/calendarExport";
import type { CalendarData } from "@/components/posts/plate/calendar/model";

describe("달력 마크다운 내보내기", () => {
  it("역슬래시와 | 가 붙어 있어도 칸이 갈라지지 않는다", () => {
    const cal = { labels: [], events: [{ id: "1", date: "2026-12-30", title: "a\\|b" }] } as unknown as CalendarData;
    // \ 와 | 를 각각 이스케이프한다: a\\\|b
    expect(toMarkdown(cal)).toContain("| a\\\\\\|b |");
  });
});

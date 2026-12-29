import { describe, it, expect, vi, beforeEach } from "vitest";

const range = vi.fn();
const countAll = vi.fn();
const countPublished = vi.fn();

/* 목록 조회는 order().range() 로, 개수 조회는 head: true 로 끝난다 */
const client = {
  from: () => ({
    select: (_cols: string, opts: { head?: boolean }) => ({
      is: () =>
        opts.head
          ? {
              then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(countAll()).then(ok, no),
              eq: (col: string, value: unknown) => Promise.resolve(countPublished(col, value)),
            }
          : { order: () => ({ range }) },
    }),
  }),
};
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client }));

import { fetchAdminPostsFirstPage } from "@/lib/api/adminPostList";

beforeEach(() => {
  range.mockResolvedValue({ data: [{ id: "a" }, { id: "b" }], count: 45 });
  countAll.mockReturnValue({ count: 45, error: null });
  countPublished.mockReturnValue({ count: 12, error: null });
});

/* 목록 화면은 첫 조회를 건너뛰므로, 제목 옆 개수도 이 결과로 처음 그린다 */
describe("fetchAdminPostsFirstPage", () => {
  it("한 쪽에 담긴 글 수가 아니라 전체 · 발행 개수를 함께 돌려준다", async () => {
    const r = await fetchAdminPostsFirstPage(20);
    expect(r.posts).toHaveLength(2);
    expect(r.counts).toEqual({ total: 45, published: 12 });
    expect(r.totalPages).toBe(3);
    expect(countPublished).toHaveBeenCalledWith("published", true);
  });

  it("개수를 세지 못하면 0 이 아니라 null 로 두고 목록은 그대로 준다", async () => {
    countPublished.mockReturnValue({ count: null, error: { message: "x" } });
    const r = await fetchAdminPostsFirstPage(20);
    expect(r.counts).toBeNull();
    expect(r.posts).toHaveLength(2);
  });
});

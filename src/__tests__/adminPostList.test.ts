import { describe, it, expect, vi } from "vitest";

const range = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ is: () => ({ order: () => ({ range }) }) }) }),
  }),
}));

import { fetchAdminPostsFirstPage } from "@/lib/api/adminPostList";

/* 목록 화면은 첫 조회를 건너뛰므로, 제목 옆 전체 개수도 이 결과로 처음 그린다 */
describe("fetchAdminPostsFirstPage", () => {
  it("한 쪽에 담긴 글 수가 아니라 전체 개수를 함께 돌려준다", async () => {
    range.mockResolvedValue({ data: [{ id: "a" }, { id: "b" }], count: 45 });
    const r = await fetchAdminPostsFirstPage(20);
    expect(r.posts).toHaveLength(2);
    expect(r.total).toBe(45);
    expect(r.totalPages).toBe(3);
  });

  it("개수를 받지 못하면 0 으로 둔다", async () => {
    range.mockResolvedValue({ data: null, count: null });
    expect(await fetchAdminPostsFirstPage(20)).toEqual({ posts: [], total: 0, totalPages: 0 });
  });
});

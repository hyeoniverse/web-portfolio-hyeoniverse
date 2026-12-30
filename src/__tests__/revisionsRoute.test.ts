// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

/* 직전 리비전과 같은지 볼 때 안쪽 값까지 비교한다. 예전에는 맨 바깥 키 이름과 같은 이름만 비교에 넣어,
   랜딩 구획의 글처럼 안쪽에서 바뀐 내용을 "그대로" 로 보고 저장하지 않았다. */
let latest: unknown = null;
const inserted: unknown[] = [];
function builder() {
  let row: unknown = null;
  const b: Record<string, unknown> = {
    insert(v: unknown) { inserted.push(v); row = { id: "new", created_at: "2026-01-01" }; return b; },
    maybeSingle: async () => ({ data: latest && { id: "old", created_at: "2025-01-01", snapshot: latest } }),
    single: async () => ({ data: row, error: null }),
    range: async () => ({ data: [] }),
  };
  for (const m of ["select", "eq", "order", "limit"]) b[m] = () => b;
  return b;
}
vi.mock("@/lib/api/requireAuth", () => ({ requireAuth: async () => ({ supabase: { from: () => builder() }, user: { id: "u" } }) }));

import { POST } from "@/app/api/revisions/route";

const save = async (snapshot: unknown) => (await POST(new Request("http://local/api/revisions", {
  method: "POST", body: JSON.stringify({ entity_type: "work", entity_id: "w1", snapshot, title: "t" }),
}))).json();

describe("POST /api/revisions", () => {
  beforeEach(() => { latest = null; inserted.length = 0; });

  it("안쪽 값만 바뀌어도 저장한다", async () => {
    latest = { title: "t", landing: { sections: [{ body: "전" }] } };
    expect((await save({ title: "t", landing: { sections: [{ body: "후" }] } })).skipped).toBeUndefined();
    expect(inserted).toHaveLength(1);
  });

  it("키 순서만 다르면 같은 내용으로 본다 — jsonb 는 키 순서를 바꿔 돌려준다", async () => {
    latest = { landing: { b: 1, a: [1, 2] }, title: "t" };
    expect((await save({ title: "t", landing: { a: [1, 2], b: 1 } })).skipped).toBe(true);
    expect(inserted).toHaveLength(0);
  });
});

// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

/* 편집기가 정해 보낸 id 로 글과 작업물을 만든다. 그 id 가 이미 있을 때 앞의 것을 덮거나 500 으로 막히지 않아야 한다. */
const inserted: (Record<string, unknown> | Record<string, unknown>[])[] = [];
let taken: string | null = null;
function builder() {
  let result: unknown = { data: null, error: null };
  const b: Record<string, unknown> = {
    insert(v: Record<string, unknown>) {
      inserted.push(Array.isArray(v) ? v : { ...v });
      result = v.id && v.id === taken ? { data: null, error: { code: "23505" } } : { data: { ...v, id: v.id ?? "db-id" }, error: null };
      return b;
    },
    single: async () => result,
    maybeSingle: async () => ({ data: { version: 7, sort_order: 0 }, error: null }),
  };
  for (const m of ["select", "eq", "is", "order", "limit", "delete"]) b[m] = () => b;
  return b;
}
const client = { from: () => builder() };
const auth = async () => ({ supabase: client, user: { id: "u" } });
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client }));
vi.mock("@/lib/api/requireAuth", () => ({ requireAuth: () => auth() }));
vi.mock("@/lib/api/requireRole", () => ({ requireRole: () => auth() }));
vi.mock("@/lib/api/validateCategory", () => ({ expandPostCategoryFilters: async () => [], ensurePostCategory: async (c: string) => c, ensureWorksCategory: async () => null }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {}, updateTag: () => {}, unstable_cache: (f: unknown) => f }));

import { POST as postsPOST } from "@/app/api/posts/route";
import { POST as worksPOST } from "@/app/api/works/route";

const call = (fn: (r: Request) => Promise<Response>, body: unknown) => fn(new Request("http://local/", { method: "POST", body: JSON.stringify(body) }));

describe("새 글 · 새 작업물의 id", () => {
  beforeEach(() => { inserted.length = 0; taken = null; });

  it("보낸 id 로 만든다", async () => {
    expect((await call(postsPOST, { id: "a1", title: "글", published: false })).status).toBe(201);
    expect((await call(worksPOST, { id: "b1", title: "작업물", published: false })).status).toBe(201);
    expect(inserted.map((r) => (r as Record<string, unknown>).id)).toEqual(["a1", "b1"]);
  });

  it("연관 작업물을 함께 받아 관계로 저장한다", async () => {
    const res = await call(postsPOST, { id: "a1", title: "글", published: false, related_work_ids: ["w1", "w2"] });
    expect(res.status).toBe(201);
    expect(inserted[0]).not.toHaveProperty("related_work_ids");
    expect(inserted[1]).toEqual([{ post_id: "a1", work_id: "w1" }, { post_id: "a1", work_id: "w2" }]);
  });

  it("글 id 가 이미 있으면 저장 충돌로 답한다", async () => {
    taken = "a1";
    const res = await call(postsPOST, { id: "a1", title: "글", published: false });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "version_conflict", currentVersion: 7 });
  });

  it("작업물 id 가 이미 있으면 새 id 로 따로 만든다", async () => {
    taken = "b1";
    const res = await call(worksPOST, { id: "b1", title: "작업물", published: false });
    expect(res.status).toBe(201);
    expect((await res.json()).id).toBe("db-id");
  });
});

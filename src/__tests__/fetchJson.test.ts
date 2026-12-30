import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson } from "@/lib/fetchJson";

describe("fetchJson", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("성공하면 응답을 돌려준다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ posts: [1] })));
    expect(await fetchJson("/x")).toEqual({ posts: [1] });
  });

  /* 실패를 빈 목록과 가르려고 만든 함수라, 실패 갈래마다 null 이어야 한다 */
  it.each([
    ["JSON 오류 본문이 있는 500", async () => Response.json({ error: "x" }, { status: 500 })],
    ["연결 실패", async () => { throw new TypeError("Failed to fetch"); }],
    ["JSON 이 아닌 200", async () => new Response("<html>")],
  ])("%s 이면 null", async (_, impl) => {
    vi.stubGlobal("fetch", vi.fn(impl));
    expect(await fetchJson("/x")).toBeNull();
  });
});

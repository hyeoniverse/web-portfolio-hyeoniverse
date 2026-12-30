import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEditorAutoSave } from "@/hooks/useEditorAutoSave";
import { useRevisions } from "@/hooks/useRevisions";

/* 저장되지 않은 내용을 "저장했다" 고 치면 다시 저장할 기회가 없어 그대로 사라진다. 그런 길을 하나씩 막는다. */
type Form = { title: string; content: string };
const form = (content: string): Form => ({ title: "t", content });
const act1 = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("자동저장이 내용을 잃지 않는다", () => {
  let beacon: ReturnType<typeof vi.fn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let hidden = false;
  const hide = () => { hidden = true; document.dispatchEvent(new Event("visibilitychange")); hidden = false; };
  const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
  const ok = () => new Response(JSON.stringify({ id: "r1", created_at: "2026-01-01T00:00:00Z" }));

  beforeEach(() => {
    vi.useFakeTimers();
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
    Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true });
    fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? ok() : new Response("{}")));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  function setup(first = form("처음")) {
    return renderHook(
      ({ snapshot, block }: { snapshot: Form; block?: boolean }) => {
        const { saveRevision } = useRevisions<Form>({ entityType: "post", entityId: "p1" });
        return useEditorAutoSave<Form>({ entityType: "post", entityId: "p1", snapshot, block, getTitle: () => "t", saveRevision, debounceMs: 3000 });
      },
      { initialProps: { snapshot: first } as { snapshot: Form; block?: boolean } },
    );
  }

  it("서버 오류로 실패하면 다시 시도한다", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("{}")); // 목록
    fetchMock.mockImplementationOnce(async () => new Response("{}", { status: 500 }));
    const r = setup(); act1();
    r.rerender({ snapshot: form("열 글자가 넘는 새 문장을 적었다") });
    await tick(3100);
    expect(posts()).toHaveLength(1);
    await tick(60_000);
    expect(posts()).toHaveLength(2);
  });

  it("저장하는 동안 더 쓴 내용도 이어서 저장한다", async () => {
    let finish = () => {};
    fetchMock.mockImplementationOnce(async () => new Response("{}"));
    fetchMock.mockImplementationOnce(() => new Promise<Response>((res) => { finish = () => res(ok()); }));
    const r = setup(); act1();
    r.rerender({ snapshot: form("열 글자가 넘는 새 문장을 적었다") });
    await tick(3100);
    r.rerender({ snapshot: form("열 글자가 넘는 새 문장을 적었다 그리고 더 길게 이어 썼다") });
    await tick(3100); // 앞 저장이 안 끝났다
    await act(async () => finish());
    await tick(3100);
    expect(posts()).toHaveLength(2);
    expect(String(posts()[1][1].body)).toContain("이어 썼다");
  });

  it("번역처럼 저장을 막아 둔 동안 바뀐 내용은 풀린 뒤 저장한다", async () => {
    const r = setup(); act1();
    const next = form("열 글자가 넘는 새 문장을 적었다");
    r.rerender({ snapshot: next, block: true });
    await tick(5000);
    expect(posts()).toHaveLength(0);
    r.rerender({ snapshot: next, block: false });
    await tick(3100);
    expect(posts()).toHaveLength(1);
  });

  it("탭을 가릴 때 sendBeacon 이 못 보낼 만큼 크면 fetch 로 저장한다", async () => {
    beacon.mockImplementation((_u: string, b: Blob) => b.size <= 65536);
    const r = setup(); act1();
    r.rerender({ snapshot: form("가".repeat(40_000)) }); // UTF-8 로 120KB
    await act(async () => { hide(); });
    await tick(0);
    expect(posts()).toHaveLength(1);
  });

  it("탭을 가릴 때 저장이 실패하면 돌아온 뒤 다시 저장한다", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("{}"));
    fetchMock.mockImplementationOnce(async () => new Response("{}", { status: 500 }));
    const r = setup(); act1();
    r.rerender({ snapshot: form("열 글자가 넘는 새 문장을 적었다") });
    await act(async () => { hide(); });
    await tick(6000);
    expect(posts()).toHaveLength(2);
  });

  it("앞 저장이 진행 중일 때 떠나도 마지막 내용을 보낸다", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("{}"));
    fetchMock.mockImplementationOnce(() => new Promise<Response>(() => {}));
    const r = setup(); act1();
    r.rerender({ snapshot: form("열 글자가 넘는 새 문장을 적었다") });
    await tick(3100);
    r.rerender({ snapshot: form("열 글자가 넘는 새 문장을 적었다 마지막") });
    r.unmount();
    expect(beacon).toHaveBeenCalledTimes(1);
  });
});

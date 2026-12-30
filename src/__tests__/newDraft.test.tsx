import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useNewDraftId } from "@/hooks/useNewDraftId";
import { useNewPostLeaveSave } from "@/hooks/useNewPostLeaveSave";
import { draftKey } from "@/hooks/useEditorDraft";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const putLocalDraft = (id: string, t = Date.now()) =>
  localStorage.setItem(draftKey("post", id), JSON.stringify({ __d: 1, t, s: { title: "쓰던 글" } }));

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  fetchMock = vi.fn(async () => json({}));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("useNewDraftId — 새 글의 id", () => {
  const open = (onContinue = vi.fn()) => ({ onContinue, ...renderHook(() => useNewDraftId("post", true, onContinue)) });

  it("쓰던 글이 없으면 서버에 묻지 않고 새 id 를 준다", () => {
    const a = open();
    expect(a.result.current.ready).toBe(true);
    expect(a.result.current.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("서버에 저장되지 않은 초안이 이 브라우저에 있으면 그 id 로 이어 쓴다", async () => {
    const a = open(); const { id } = a.result.current; a.unmount();
    putLocalDraft(id);
    sessionStorage.clear(); // 탭을 닫았다 새로 연 것
    fetchMock.mockResolvedValue(json({}, 404));
    const b = open();
    expect(b.result.current.ready).toBe(false);
    await waitFor(() => expect(b.result.current.ready).toBe(true));
    expect(b.result.current.id).toBe(id);
  });

  it("그 초안이 이미 글로 저장됐으면 새 글은 빈 화면에서 시작한다", async () => {
    const a = open(); const { id } = a.result.current; a.unmount();
    putLocalDraft(id, Date.parse("2026-01-01T00:00:00Z"));
    sessionStorage.clear();
    fetchMock.mockResolvedValue(json({ id, updated_at: "2026-01-01T00:00:05Z" }));
    const b = open();
    await waitFor(() => expect(b.result.current.ready).toBe(true));
    expect(b.result.current.id).not.toBe(id);
    expect(b.onContinue).not.toHaveBeenCalled();
    expect(localStorage.getItem(draftKey("post", id))).toBeNull(); // 저장본보다 오래된 초안은 치운다
  });

  it("저장본보다 새로운 초안은 남겨 둔다 — 그 글을 열면 이어진다", async () => {
    const a = open(); const { id } = a.result.current; a.unmount();
    putLocalDraft(id, Date.parse("2026-01-01T00:00:09Z"));
    sessionStorage.clear();
    fetchMock.mockResolvedValue(json({ id, updated_at: "2026-01-01T00:00:05Z" }));
    const b = open();
    await waitFor(() => expect(b.result.current.ready).toBe(true));
    expect(localStorage.getItem(draftKey("post", id))).not.toBeNull();
  });

  it("같은 탭에서 새로고침했고 이미 저장됐으면 그 글의 편집으로 보낸다", async () => {
    const a = open(); const { id } = a.result.current; a.unmount();
    putLocalDraft(id);
    fetchMock.mockResolvedValue(json({ id, updated_at: "2026-01-01T00:00:05Z" }));
    const b = open();
    await waitFor(() => expect(b.onContinue).toHaveBeenCalledWith(id));
    expect(b.result.current.ready).toBe(false);
  });

  it("release 하면 다음 새 글은 새 id 로 시작한다", () => {
    const a = open(); const { id } = a.result.current;
    putLocalDraft(id);
    act(() => a.result.current.release());
    a.unmount();
    expect(open().result.current.id).not.toBe(id);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("useNewPostLeaveSave — 새 글을 두고 떠날 때", () => {
  let hidden = false;
  const hide = () => { hidden = true; document.dispatchEvent(new Event("visibilitychange")); hidden = false; };
  beforeEach(() => Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true }));

  function open(content = "본문") {
    const savedId: { current: string | undefined } = { current: undefined };
    const version: { current: number | undefined } = { current: undefined };
    const onSaved = vi.fn(); const release = vi.fn(); const hold = vi.fn();
    let body: Record<string, unknown> | null = { title: "", content, published: false };
    const r = renderHook(() => useNewPostLeaveSave({ enabled: true, id: "new-1", getBody: () => body, savedId, version, onSaved, release, hold }));
    return { ...r, savedId, version, onSaved, release, hold, set: (b: typeof body) => { body = b; } };
  }
  const sent = () => fetchMock.mock.calls.map(([url, init]) => ({ url, method: init.method, body: JSON.parse(init.body) }));

  it("탭을 여러 번 가려도 글은 하나만 만들고 그 뒤로는 고친다", async () => {
    fetchMock.mockImplementation(async () => json({ id: "new-1", version: 1 }, 201));
    const r = open();
    await act(async () => hide());
    r.set({ title: "", content: "본문 더", published: false });
    await act(async () => hide());
    expect(sent().map((s) => `${s.method} ${s.url}`)).toEqual(["POST /api/posts", "PATCH /api/posts/new-1"]);
    expect(sent()[0].body).toMatchObject({ id: "new-1", published: false });
    expect(sent()[1].body).toMatchObject({ content: "본문 더", baseVersion: 1 });
    // 그 사이 목록에서 발행했을 수 있다 — 고칠 때는 발행 상태를 건드리지 않는다
    expect(sent()[1].body).not.toHaveProperty("published");
  });

  it("탭을 닫을 때 잇달아 오는 두 사건에 한 번만 보낸다", async () => {
    fetchMock.mockImplementation(async () => json({ id: "new-1", version: 1 }, 201));
    open();
    await act(async () => { window.dispatchEvent(new Event("beforeunload")); hide(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("앞 요청이 끝나기 전에 또 가리면 끝난 뒤 이어서 보낸다", async () => {
    let finish = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((res) => { finish = () => res(json({ id: "new-1", version: 1 }, 201)); }));
    fetchMock.mockImplementation(async () => json({ id: "new-1", version: 2 }));
    const r = open();
    await act(async () => hide());
    r.set({ title: "", content: "나중 내용" });
    await act(async () => hide());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(sent()[1]).toMatchObject({ method: "PATCH", body: { content: "나중 내용", baseVersion: 1 } });
  });

  it("실패하면 다음에 가릴 때 다시 보낸다", async () => {
    fetchMock.mockImplementationOnce(async () => json({}, 500));
    const r = open();
    await act(async () => hide());
    await act(async () => hide());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(r.savedId.current).toBeDefined();
  });

  it("다른 탭이 같은 초안을 먼저 저장했으면 덮지 않고 따로 저장한다", async () => {
    fetchMock.mockImplementationOnce(async () => json({ error: "version_conflict", currentVersion: 1 }, 409));
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => json({ id: JSON.parse(String(init.body)).id, version: 1 }, 201));
    const r = open();
    await act(async () => hide());
    expect(sent().map((s) => s.method)).toEqual(["POST", "POST"]);
    expect(sent()[1].body.id).not.toBe("new-1");
    expect(r.savedId.current).toBe(sent()[1].body.id);
  });

  it("쓸 내용이 없으면 보내지 않는다", async () => {
    const r = open(); r.set(null);
    await act(async () => hide());
    r.unmount();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("사이트 안에서 옮기면 다음 새 글이 이어받지 않게 놓고, 실패하면 다시 잡는다", async () => {
    fetchMock.mockImplementation(async () => json({}, 500));
    const r = open();
    r.unmount();
    expect(r.release).toHaveBeenCalled();
    await waitFor(() => expect(r.hold).toHaveBeenCalled());
  });
});

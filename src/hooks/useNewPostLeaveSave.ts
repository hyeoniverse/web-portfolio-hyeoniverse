"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useSyncRef } from "@/hooks/useSyncRef";
import { keepaliveFetch } from "@/lib/keepaliveFetch";

interface Options {
  enabled: boolean;
  /** 새 글의 id(useNewDraftId) — 이 id 로 만든다 */
  id: string;
  /** 지금 저장할 글. 저장할 것이 없거나 저장하면 안 되는 때(직접 저장하는 중, 저장을 끝낸 뒤)는 null */
  getBody: () => Record<string, unknown> | null;
  /** 서버에 만들어진 글의 id · version — 직접 저장과 함께 쓴다 */
  savedId: RefObject<string | undefined>;
  version: RefObject<number | undefined>;
  onSaved: () => void;
  /** 다음 새 글이 이 초안을 이어받지 않게 놓는다 / 다시 잡는다 */
  release: () => void;
  hold: () => void;
}

/**
 * 새 글을 발행하지 않고 떠나면 미발행 글로 저장한다 — 탭 가리기, 탭 닫기 · 새로고침, 사이트 안 이동.
 *
 * 글은 하나만 만든다. 처음에는 POST, 만들어진 뒤로는 PATCH 이고, 앞 요청이 끝나기 전에 또 떠나면 끝난 뒤 이어서 보낸다.
 * 저장하지 못한 내용은 localStorage 초안에 남아 다음에 새 글을 열 때 이어진다.
 *
 * 돌려주는 `settled` 는 진행 중인 저장이 끝나기를 기다린다. 직접 저장하기 전에 불러야 글이 둘 생기지 않는다.
 */
export function useNewPostLeaveSave(options: Options) {
  const optionsRef = useRef(options);
  useSyncRef(optionsRef, options);
  const pendingRef = useRef<Promise<boolean> | null>(null);
  const lastBodyRef = useRef<string | null>(null); // 마지막으로 보낸 내용 — 탭을 닫으면 사건이 잇달아 온다

  const send = useCallback(async (body: Record<string, unknown>): Promise<boolean> => {
    const { id, savedId, version, onSaved } = optionsRef.current;
    const request = (url: string, method: string, payload: Record<string, unknown>) => keepaliveFetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    try {
      let res: Response;
      if (savedId.current) {
        // 그 사이 목록에서 발행했을 수 있으니 발행 상태는 보내지 않는다
        const { published: _published, ...changes } = body;
        const baseVersion = typeof version.current === "number" ? { baseVersion: version.current } : {};
        res = await request(`/api/posts/${savedId.current}`, "PATCH", { ...changes, ...baseVersion });
      } else {
        const draft = { ...body, published: false };
        res = await request("/api/posts", "POST", { ...draft, id });
        // 다른 탭이 같은 초안을 먼저 저장했다 — 그 글을 덮지 않고 따로 만든다
        if (res.status === 409) res = await request("/api/posts", "POST", { ...draft, id: crypto.randomUUID() });
      }
      if (!res.ok) return false;
      const data = (await res.json()) as { id?: string; version?: number };
      savedId.current = data.id ?? id;
      if (typeof data.version === "number") version.current = data.version;
      onSaved();
      return true;
    } catch {
      return false;
    }
  }, []);

  const save = useCallback((): Promise<boolean> | null => {
    const body = optionsRef.current.getBody();
    if (!body) return null;
    const content = JSON.stringify(body);
    if (content === lastBodyRef.current) return pendingRef.current ?? Promise.resolve(true);
    lastBodyRef.current = content;
    const request = (pendingRef.current ? pendingRef.current.then(() => send(body)) : send(body)).then((ok) => {
      if (!ok && lastBodyRef.current === content) lastBodyRef.current = null; // 다음에 다시 보낸다
      if (pendingRef.current === request) pendingRef.current = null;
      return ok;
    });
    pendingRef.current = request;
    return request;
  }, [send]);

  const { enabled } = options;
  useEffect(() => {
    if (!enabled) return;
    const onBeforeUnload = () => { void save(); };
    const onVisibility = () => { if (document.hidden) void save(); };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onVisibility);
      const request = save(); // 사이트 안 이동
      if (!request) return;
      // 저장이 끝나기 전에 새 글을 열어도 같은 초안을 이어받지 않게 먼저 놓는다
      // eslint-disable-next-line react-hooks/exhaustive-deps -- 떠나는 순간의 최신 값을 써야 한다
      const { release, hold } = optionsRef.current;
      release();
      void request.then((ok) => { if (!ok) hold(); });
    };
  }, [enabled, save]);

  const settled = useCallback(async () => { await pendingRef.current; }, []);
  return { settled };
}

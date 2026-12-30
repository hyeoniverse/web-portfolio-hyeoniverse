"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSyncRef } from "@/hooks/useSyncRef";
import { draftKey, readLocalDraft } from "@/hooks/useEditorDraft";

type EntityType = "post" | "work";

const API = { post: "/api/posts", work: "/api/works" } as const;
/** 쓰는 중인 새 글의 id 를 적어 두는 칸. sessionStorage 는 이 탭, localStorage 는 이 브라우저에서 마지막 것 */
const pendingKey = (type: EntityType) => `new-draft-id:${type}`;

/* 저장소를 못 쓰는 브라우저에서도 편집은 된다 */
function attempt<T>(fn: () => T): T | null {
  try { return fn(); } catch { return null; }
}

/** 처음 쓸 id. 이 브라우저에 쓰던 초안이 있으면 그 id 이고, 그때는 이미 글로 저장됐는지 서버에 물어야 한다. */
function pickInitial(type: EntityType, enabled: boolean): { id: string; check: boolean; sameTab: boolean } {
  if (enabled && typeof window !== "undefined") {
    const inTab = attempt(() => sessionStorage.getItem(pendingKey(type)));
    const id = inTab ?? attempt(() => localStorage.getItem(pendingKey(type)));
    if (id && readLocalDraft(draftKey(type, id))) return { id, check: true, sameTab: !!inTab };
  }
  return { id: crypto.randomUUID(), check: false, sameTab: false };
}

/**
 * 새 글 · 새 작업물에 저장 전부터 id 를 준다. 이 id 로 저장하므로 저장 전의 초안과 리비전이 저장한 뒤에도 그 글의 것이다.
 *
 * 예전에는 모든 새 글이 `draft-new-post` 하나를 함께 썼다. 그래서 저장이 끝난 글의 초안이 다음 새 글에 나타나고,
 * 다른 기기와 다른 멤버의 새 글에도 같은 초안이 떴다.
 *
 * 쓰던 초안이 있을 때:
 * - 서버에 없는 글이면 이어 쓴다.
 * - 이미 저장된 글이고 같은 탭을 새로고침한 것이면 `onContinue` 로 그 글의 편집 화면에 보낸다.
 * - 이미 저장된 글이고 새로 연 것이면 새 id 로 시작한다.
 */
export function useNewDraftId(type: EntityType, enabled: boolean, onContinue: (id: string) => void) {
  const [initial] = useState(() => pickInitial(type, enabled));
  const [id, setId] = useState(initial.id);
  const [ready, setReady] = useState(!initial.check);
  const onContinueRef = useRef(onContinue);
  useSyncRef(onContinueRef, onContinue);

  /** 이 id 를 쓰는 중이라고 적어 둔다 — 새로고침하거나 탭이 꺼져도 이어 쓸 수 있게. */
  const hold = useCallback(() => {
    attempt(() => sessionStorage.setItem(pendingKey(type), id));
    attempt(() => localStorage.setItem(pendingKey(type), id));
  }, [type, id]);

  /** 이 초안을 놓는다 — 다음 새 글은 새 id 로 시작한다. */
  const release = useCallback(() => {
    for (const storage of [sessionStorage, localStorage]) {
      attempt(() => { if (storage.getItem(pendingKey(type)) === id) storage.removeItem(pendingKey(type)); });
    }
  }, [type, id]);

  useEffect(() => {
    if (!enabled || !initial.check) return;
    let cancelled = false;
    const { id: prev, sameTab } = initial;
    fetch(`${API[type]}/${prev}`)
      .then(async (res) => (res.ok ? ((await res.json()) as { updated_at?: string }) : null))
      .catch(() => null) // 확인하지 못했으면 초안을 살리는 쪽을 고른다
      .then((saved) => {
        if (cancelled) return;
        if (saved && sameTab) { onContinueRef.current(prev); return; }
        if (saved) {
          const key = draftKey(type, prev);
          const local = readLocalDraft(key);
          // 저장본보다 새로운 초안은 남긴다. 그 글을 열면 이어진다
          if (local && saved.updated_at && local.savedAt <= new Date(saved.updated_at).getTime()) {
            attempt(() => localStorage.removeItem(key));
          }
          setId(crypto.randomUUID());
        }
        setReady(true);
      });
    return () => { cancelled = true; };
  }, [type, enabled, initial]);

  useEffect(() => {
    if (enabled && ready) hold();
  }, [enabled, ready, hold]);

  return { id, ready, hold, release };
}

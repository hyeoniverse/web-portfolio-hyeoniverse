/** 떠 있는 것(메뉴 · 서랍 · 창)의 키보드 초점 — 안으로 옮기기, 안에서 돌기, 닫으면 돌려주기를 한곳에서 정한다 */

const FOCUSABLE = [
  "button:not(:disabled)",
  "input:not(:disabled):not([type='hidden'])",
  "textarea:not(:disabled)",
  "select:not(:disabled)",
  "a[href]",
  "[contenteditable]:not([contenteditable='false'])",
  "[tabindex]",
].map((s) => `${s}:not([tabindex='-1'])`).join(", ");

/* jsdom 에는 checkVisibility 가 없다 — 모르면 보인다고 본다 */
const isVisible = (el: HTMLElement) => el.checkVisibility?.({ visibilityProperty: true }) ?? true;

/** root 안에서 Tab 이 멈추는 것들, 문서 순서 */
export function tabStops(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isVisible);
}

/** Tab 이 root 밖으로 나가려 하면 반대쪽 끝으로 돌린다. root 안에서 난 키만 다룬다(안에서 연 portal 은 제 일을 한다) */
export function wrapTab(e: Pick<KeyboardEvent, "key" | "shiftKey" | "target" | "preventDefault">, root: HTMLElement | null) {
  if (e.key !== "Tab" || !root?.contains(e.target as Node)) return;
  const items = tabStops(root);
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.target !== (e.shiftKey ? first : last)) return;
  e.preventDefault();
  (e.shiftKey ? last : first).focus();
}

/**
 * 지금 초점이 있는 자리를 기억하고, 돌려놓는 함수를 준다.
 * 그 자리가 그사이 지워졌으면(창에서 "지우기"를 눌러 연 단추까지 사라진 경우) 가장 가까이 남은 것으로 간다.
 * 이미 다른 곳에 초점이 있으면 빼앗지 않는다.
 */
export function rememberFocus(): () => void {
  const chain: HTMLElement[] = [];
  for (let el = document.activeElement as HTMLElement | null; el && el !== document.body; el = el.parentElement) chain.push(el);
  return () => {
    const now = document.activeElement;
    if (chain.length === 0 || (now && now !== document.body)) return;
    const [opener, ...parents] = chain;
    if (opener.isConnected && isVisible(opener)) { opener.focus({ preventScroll: true }); return; }
    for (const parent of parents) {
      const next = parent.isConnected ? tabStops(parent)[0] : undefined;
      if (next) { next.focus({ preventScroll: true }); return; }
    }
  };
}

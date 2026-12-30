/**
 * 설정을 저장하면 열려 있는 다른 탭에 새로고침하라고 알린다.
 *
 * BroadcastChannel 은 채널 객체가 다르면 같은 탭에도 전달된다. 보낸 탭까지 새로고침하면
 * 저장하지 않은 다른 변경이 사라지므로, 탭마다 번호를 붙여 자기가 보낸 신호는 거른다.
 */
const CHANNEL = "settings-updated";
const TAB_ID = Math.random().toString(36).slice(2);

export function notifySettingsUpdated(): void {
  try {
    const bc = new BroadcastChannel(CHANNEL);
    bc.postMessage({ type: CHANNEL, from: TAB_ID });
    bc.close();
  } catch {
    // BroadcastChannel 미지원 브라우저 — 무시
  }
}

/** 다른 탭이 설정을 저장하면 부른다. 돌려주는 함수로 구독을 푼다. */
export function onSettingsUpdated(callback: () => void): () => void {
  try {
    const bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = (event) => {
      if (event.data?.type === CHANNEL && event.data.from !== TAB_ID) callback();
    };
    return () => bc.close();
  } catch {
    return () => {};
  }
}

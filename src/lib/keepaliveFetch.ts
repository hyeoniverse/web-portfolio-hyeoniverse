/* 브라우저는 keepalive 요청과 sendBeacon 의 본문을 모두 합쳐 64KB 까지만 받는다. 넘으면 보내지 않고 거절한다.
   떠나면서 요청을 둘 이상 보내므로 조금 낮게 잡는다. */
const KEEPALIVE_MAX_BYTES = 60_000;

/**
 * 페이지를 떠나도 끝까지 가는 요청(keepalive). 본문이 커서 keepalive 로 못 보내면 보통 요청으로 보낸다.
 * 보통 요청은 탭을 가리거나 사이트 안에서 옮길 때는 끝까지 가지만, 탭을 닫으면 끊길 수 있다.
 */
export async function keepaliveFetch(url: string, init: RequestInit & { body: string }): Promise<Response> {
  if (new Blob([init.body]).size > KEEPALIVE_MAX_BYTES) return fetch(url, init);
  try {
    return await fetch(url, { ...init, keepalive: true });
  } catch {
    // 다른 keepalive 요청이 한도를 먼저 썼으면 여기로 온다
    return fetch(url, init);
  }
}

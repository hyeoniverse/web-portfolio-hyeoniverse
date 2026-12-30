/**
 * 목록 조회용 GET — 거절(4xx · 5xx) · 연결 실패 · JSON 이 아닌 응답이면 null.
 * 응답을 보지 않고 `data.posts ?? []` 로 받으면 실패가 빈 목록으로 보인다. null 이면 부르는 쪽이 실패로 그린다.
 */
export async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

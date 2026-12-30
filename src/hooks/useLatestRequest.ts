import { useCallback, useRef } from "react";

/**
 * 늦게 온 옛 응답을 버린다. 필터를 연달아 바꾸면 먼저 보낸 요청이 나중에 끝나 방금 그린 목록을 덮거나 오류로 바꿀 수 있다.
 * 요청 직전에 부르고, 응답을 받은 뒤 돌려받은 함수가 false 면 아무것도 바꾸지 않는다.
 *
 * supersede: false 는 뒤에서 조용히 맞추는 요청용이다. 진행 중인 요청을 밀어내지 않고, 새 요청이 시작되면 자기만 버려진다.
 */
export function useLatestRequest() {
  const latest = useRef(0);
  return useCallback(({ supersede = true }: { supersede?: boolean } = {}) => {
    if (supersede) latest.current += 1;
    const id = latest.current;
    return () => id === latest.current;
  }, []);
}

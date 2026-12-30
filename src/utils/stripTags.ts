/** `<` 부터 다음 `>` 까지를 지운다. 결과는 `replace(/<[^>]*>/g, "")` 와 같다.
 *
 *  정규식을 쓰지 않는 이유: 닫히지 않은 `<` 가 이어지면 정규식은 `<` 마다 글 끝까지 훑어 글자 수의 제곱만큼 걸린다.
 *  로그인 없이 보내는 댓글도 이 함수를 거치므로 글 하나로 서버를 붙잡을 수 있었다. 닫는 `>` 가 더 없으면 바로 멈춘다.
 *
 *  `keepEmpty` 는 글자로 쓴 `<>`(SQL 의 `a <> b` 등)를 남긴다 — `/<[^>]+>/g` 와 같다. */
export function stripTags(text: string, keepEmpty = false): string {
  let out = "";
  let from = 0;
  for (;;) {
    const open = text.indexOf("<", from);
    const close = open === -1 ? -1 : text.indexOf(">", open);
    if (close === -1) return out + text.slice(from);
    out += text.slice(from, keepEmpty && close === open + 1 ? close + 1 : open);
    from = close + 1;
  }
}

// @vitest-environment node
import { describe, it, expect } from "vitest";
import { stripTags } from "@/utils/stripTags";
import { sanitizeContent, validateNickname } from "@/utils/commentValidation";
import { parseSearchQuery } from "@/lib/searchQuery";
import { checkRequiredSettings } from "@/lib/api/validateRequiredSettings";

/* 예전 정규식으로는 아래 길이에서 수십 초에서 몇 분이 걸린다. 지금은 몇 ms 라 1초 기준이 느린 CI 에서도 흔들리지 않는다 */
const ms = (run: () => unknown) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe("stripTags", () => {
  it.each([
    ["", ""],
    ["글자만", "글자만"],
    ["<b>굵게</b> 보통", "굵게 보통"],
    ["1 < 2 이고 3 > 2", "1  2"],
    ["닫히지 않은 <b", "닫히지 않은 <b"],
    ["> 인용 <i>x</i>", "> 인용 x"],
    ["<scr<b>ipt>x", "ipt>x"],
    ["<<<a>>>", ">>"],
    ["줄<br\n/>바꿈", "줄바꿈"],
  ])("%j → %j", (text, expected) => {
    expect(stripTags(text)).toBe(expected);
    expect(stripTags(text, true)).toBe(expected);
  });

  it("글자로 쓴 <> 는 keepEmpty 일 때만 남긴다", () => {
    expect(stripTags("a<>b <i>c</i>")).toBe("ab c");
    expect(stripTags("a<>b <i>c</i>", true)).toBe("a<>b c");
  });
});

describe("긴 입력에도 바로 끝난다", () => {
  it("닫히지 않은 < 만 이어진 댓글", () => {
    const text = "<".repeat(500_000);
    expect(ms(() => expect(sanitizeContent(text).error).toBe("CONTENT_TOO_LONG"))).toBeLessThan(1000);
    expect(ms(() => expect(validateNickname(text).error).toBe("NICKNAME_TOO_LONG"))).toBeLessThan(1000);
  });

  it("공백이 길게 이어진 검색어", () => {
    expect(ms(() => parseSearchQuery(`a${" ".repeat(200_000)}b`))).toBeLessThan(1000);
  });

  it("점이 길게 이어진 이메일", () => {
    const cfg = { contact: { email: `!@${"!.".repeat(100_000)} !` } };
    expect(ms(() => expect(checkRequiredSettings(cfg)).toBe("이메일 형식이 올바르지 않습니다."))).toBeLessThan(1000);
  });
});

describe("parseSearchQuery — OR", () => {
  it("앞뒤 공백 수와 상관없이 나눈다", () => {
    for (const q of ["a OR b", "a   OR \t b"]) {
      expect(parseSearchQuery(q).or.map((g) => g.required.map((t) => t.value))).toEqual([["a"], ["b"]]);
    }
    expect(parseSearchQuery("a OR  OR b").or).toHaveLength(2); // 빈 칸이 끼면 모든 글이 걸린다
    expect(parseSearchQuery("FOR ORDER").or).toEqual([]);
  });
});

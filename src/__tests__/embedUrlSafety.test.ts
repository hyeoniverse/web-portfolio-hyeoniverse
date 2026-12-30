import { describe, it, expect } from "vitest";
import { slateToHtml, type SlateNode } from "@/components/posts/plateSerializer";
import { postProcessMarkedHtml } from "@/components/posts/postProcessMarkedHtml";
import { getLqipUrl } from "@/utils/image";
import { validateContentSecurity } from "@/utils/contentSecurity";

const embed = (url: string) => slateToHtml([{ type: "media_embed", url, children: [{ text: "" }] }] as SlateNode[]);
const marker = (url: string) => postProcessMarkedHtml(`<p><a href="${url}">📺 영상</a></p>`);

describe("발행 HTML 의 임베드 주소", () => {
  it.each(["javascript:alert(1)", " JavaScript:alert(1)", "java\tscript:1/alert(1)", "\u0001javascript:1/alert(1)", "java\u0001script:1/alert(1)", "javascript: alert(1)", "data:text/html,<script>1</script>"])(
    "%j 는 iframe 에 넣지 않는다",
    (url) => {
      const src = embed(url).match(/<iframe src="([^"]*)"/)?.[1];
      if (src !== undefined) expect(src).toMatch(/^https:\/\//);
    },
  );

  it.each(["javascript:alert(1)//.pdf", " java\tscript:alert(1)//.pdf"])("파일 임베드도 %j 를 막는다", (url) => {
    const html = slateToHtml([{ type: "file_embed", url, fileName: "a.pdf", children: [{ text: "" }] }] as SlateNode[]);
    expect(html).toBe("<p>a.pdf</p>");
  });

  it("아는 서비스는 플레이어로, 모르는 주소는 링크로 나간다", () => {
    expect(embed("https://example.com/a?b=1&c=2")).toBe('<p><a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">https://example.com/a?b=1&amp;c=2</a></p>');
    expect(embed("https://youtu.be/abc123")).toContain('src="https://www.youtube.com/embed/abc123"');
    expect(embed("/demo/index.html")).toContain('<a href="/demo/index.html"');
  });

  it("에디터 미리보기와 같은 플레이어를 쓰고, 공백은 지우지 않고 인코딩한다", () => {
    expect(embed("https://www.youtube.com/watch?app=desktop&v=abc")).toContain('src="https://www.youtube.com/embed/abc"');
    expect(embed("이거 https://youtu.be/abc")).toContain('src="https://www.youtube.com/embed/abc"');
    expect(embed("https://www.youtube.com/embed/abc?start=30")).toContain('src="https://www.youtube.com/embed/abc?start=30"');
    expect(embed("https://example.com/my page")).toContain('href="https://example.com/my%20page"');
  });

  it("앞을 뺀 주소는 https 로 채운다", () => {
    expect(embed("example.com/a")).toContain('href="https://example.com/a"');
  });
});

describe("마크다운의 📺 링크", () => {
  it.each(["javascript:alert(1)", "&#106;avascript:1/alert(1)", "java&#9;script:1/alert(1)", "javascript&colon;1/alert(1)"])(
    "%j 는 링크로 남는다",
    (url) => expect(marker(url)).not.toContain("<iframe"),
  );

  it.each(["https://youtu.be/abc", "/demo", "youtube.com/watch?v=a"])("%j 는 iframe 이 된다", (url) =>
    expect(marker(url)).toContain(`<iframe src="${url}"`),
  );
});

describe("getLqipUrl", () => {
  it("unsplash 이미지 호스트만 바꾼다", () => {
    expect(getLqipUrl("https://images.unsplash.com/p?w=900&h=1")).toBe("https://images.unsplash.com/p?w=20&q=1");
    expect(getLqipUrl("https://evil.test/?u=images.unsplash.com")).toBeNull();
    expect(getLqipUrl("/local.png")).toBeNull();
  });
});

describe("발행 전 보안 검사의 iframe", () => {
  const safe = (html: string) => validateContentSecurity(html).safe;
  it("에디터가 만든 임베드와 파일 미리보기는 통과한다", () => {
    for (const url of ["https://youtu.be/abc", "https://soundcloud.com/a/b", "https://x.com/me/status/1", "https://www.figma.com/design/a/b"]) {
      expect(embed(url)).toContain("<iframe");
      expect(safe(embed(url))).toBe(true);
    }
    for (const url of ["/docs/a.pdf", "https://cdn.example/a.docx"]) {
      const html = slateToHtml([{ type: "file_embed", url, fileName: 'a "1" > b', children: [{ text: "" }] }] as SlateNode[]);
      expect(html).toContain("<iframe");
      expect(safe(html)).toBe(true);
    }
  });

  it.each([
    '<iframe src="javascript:alert(1)"></iframe>',
    '<iframe src="&#106;avascript:alert(1)"></iframe>',
    '<iframe src="data:text/plain,x"></iframe>',
    '<iframe src="https://a.b" srcdoc="x"></iframe>',
    '<iframe src="https://a.b" SRCDOC="x"></iframe>',
    "<iframe src='https://a.b'></iframe>",
    "<iframe/src=https://a.b></iframe>",
    "<iframe></iframe>",
    '<iframe data-src="https://a.b" src="x:y"></iframe>',
    '<iframe src="https://a.b"',
    '<iframe a\u00a0src="https://a.b" src="java&#115;cript:alert(1)"></iframe>',
    '<iframe a\u000bsrc="https://a.b" src="java&#115;cript:alert(1)"></iframe>',
  ])("%s 는 막는다", (html) => expect(safe(html)).toBe(false));
});

// @vitest-environment node
import { describe, it, expect } from "vitest";
import { parseEmbed } from "@/components/posts/plate/elements/parseEmbed";

const src = (url: string) => {
  const e = parseEmbed(url);
  return e?.type === "iframe" ? e.src : e;
};

describe("parseEmbed", () => {
  it.each([
    ["https://www.youtube.com/watch?v=abc-123&t=10", "https://www.youtube.com/embed/abc-123"],
    ["https://www.youtube.com/watch?app=desktop&v=abc-123", "https://www.youtube.com/embed/abc-123"],
    ["youtu.be/abc_1?si=x", "https://www.youtube.com/embed/abc_1"],
    ["https://m.youtube.com/shorts/abc", "https://www.youtube.com/embed/abc"],
    ["https://www.youtube-nocookie.com/embed/abc", "https://www.youtube.com/embed/abc"],
    ["https://vimeo.com/12345", "https://player.vimeo.com/video/12345"],
    ["https://vimeo.com/channels/staffpicks/123", "https://player.vimeo.com/video/123"],
    ["이 영상 보세요 https://youtu.be/abc?si=x", "https://www.youtube.com/embed/abc"],
    ["Watch: https://youtu.be/abc", "https://www.youtube.com/embed/abc"],
    ['<iframe width="560" src="https://www.youtube.com/embed/abc?si=x"></iframe>', "https://www.youtube.com/embed/abc"],
    ["https://www.google.com/maps/place/Seoul Tower", "https://maps.google.com/maps?q=https%3A%2F%2Fwww.google.com%2Fmaps%2Fplace%2FSeoul%2520Tower&output=embed"],
    ["https://open.spotify.com/intl-ko/track/aB1", "https://open.spotify.com/embed/track/aB1"],
    ["https://codepen.io/me/pen/xYz", "https://codepen.io/me/embed/xYz?default-tab=result"],
    ["https://codesandbox.io/p/sandbox/my-app-1", "https://codesandbox.io/embed/my-app-1?view=preview&hidenavigation=1"],
    ["https://stackblitz.com/edit/my-app?file=a.ts#x", "https://stackblitz.com/edit/my-app?embed=1&view=preview"],
    ["https://www.tiktok.com/@a.b/video/99", "https://www.tiktok.com/embed/v2/99"],
  ])("%s", (url, expected) => expect(src(url)).toBe(expected));

  it("주소를 통째로 넘기는 서비스", () => {
    expect(src("https://soundcloud.com/a/b")).toContain("w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb");
    expect(src("https://www.figma.com/design/a/b")).toContain("figma.com/embed");
    expect(src("https://www.google.com/maps/place/x")).toContain("maps.google.com/maps?q=");
    expect(src("https://www.facebook.com/me/posts/1/")).toContain("facebook.com/plugins/post.php");
    expect(parseEmbed("https://x.com/me/status/12")).toMatchObject({ type: "script", platform: "twitter", id: "12" });
    expect(parseEmbed("https://www.instagram.com/reel/a-b/")).toMatchObject({ type: "script", platform: "instagram", id: "a-b" });
  });

  it("올린 동영상은 상대 주소도 받는다", () => {
    expect(parseEmbed("/files/a.mp4")).toEqual({ type: "video", src: "/files/a.mp4" });
  });

  it.each([
    "https://evil.example/stackblitz.com/edit/x",
    "https://stackblitz.com.evil.example/edit/x",
    "https://evilstackblitz.com/edit/x",
    "javascript:alert(1)//stackblitz.com/edit/x",
    "javascript://x.com/me/status/1",
    "https://evil.example/?u=soundcloud.com/a",
    "https://vimeo.com/showcase/123",
    "그냥 글자",
    "",
  ])("다른 곳의 주소는 임베드하지 않는다 — %s", (url) => expect(parseEmbed(url)).toBeNull());
});

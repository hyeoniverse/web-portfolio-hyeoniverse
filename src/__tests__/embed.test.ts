// @vitest-environment node
import { describe, it, expect } from "vitest";
import { embedMessageHeight, parseEmbed, withYouTubeOptions } from "@/lib/embed";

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
    ["https://www.youtube-nocookie.com/embed/abc", "https://www.youtube-nocookie.com/embed/abc"],
    ["https://www.youtube.com/embed?listType=playlist&list=PL1", "https://www.youtube.com/embed?listType=playlist&list=PL1"],
    ["https://vimeo.com/video/123", "https://player.vimeo.com/video/123"],
    ["https://open.spotify.com/embed/track/a?theme=0", "https://open.spotify.com/embed/track/a?theme=0"],
    ["https://codepen.io/u/embed/preview/abc?default-tab=html", "https://codepen.io/u/embed/preview/abc?default-tab=html"],
    ["https://codesandbox.io/embed/github/a/b?view=editor", "https://codesandbox.io/embed/github/a/b?view=editor"],
    ["https://www.google.com/maps/d/u/0/embed?mid=x", "https://www.google.com/maps/d/u/0/embed?mid=x"],
    ["https://vimeo.com/12345", "https://player.vimeo.com/video/12345"],
    ["https://vimeo.com/channels/staffpicks/123", "https://player.vimeo.com/video/123"],
    ["이 영상 보세요 https://youtu.be/abc?si=x", "https://www.youtube.com/embed/abc"],
    ["Watch: https://youtu.be/abc", "https://www.youtube.com/embed/abc"],
    ['<iframe width="560" src="https://www.youtube.com/embed/abc?si=x"></iframe>', "https://www.youtube.com/embed/abc?si=x"],
    ["https://www.google.com/maps/place/Seoul Tower", "https://maps.google.com/maps?q=Seoul+Tower&output=embed"],
    ["https://www.google.com/maps/place/N+Seoul+Tower/@37.55,126.98,17z/data=!3m1", "https://maps.google.com/maps?q=N+Seoul+Tower&output=embed&ll=37.55%2C126.98&z=17"],
    ["https://www.google.co.kr/maps/@37.5,127,15.2z", "https://maps.google.com/maps?q=37.5%2C127&output=embed&ll=37.5%2C127&z=15"],
    ["https://maps.google.com/?q=%EC%84%9C%EC%9A%B8", "https://maps.google.com/maps?q=%EC%84%9C%EC%9A%B8&output=embed"],
    ["https://www.google.com/maps/embed?pb=!1m18", "https://www.google.com/maps/embed?pb=!1m18"],
    ["https://x.com/me/status/12", "https://platform.twitter.com/embed/Tweet.html?id=12&dnt=true"],
    ["https://www.instagram.com/me/reel/a-b/?igsh=1", "https://www.instagram.com/reel/a-b/embed/"],
    ["https://w.soundcloud.com/player/?url=x&color=red", "https://w.soundcloud.com/player/?url=x&color=red"],
    ["https://player.vimeo.com/video/1?h=ab", "https://player.vimeo.com/video/1?h=ab"],
    ["https://www.youtube.com/live/abc", "https://www.youtube.com/embed/abc"],
    ["https://open.spotify.com/intl-ko/track/aB1", "https://open.spotify.com/embed/track/aB1"],
    ["https://codepen.io/me/pen/xYz", "https://codepen.io/me/embed/xYz?default-tab=result"],
    ["https://codesandbox.io/p/sandbox/my-app-1", "https://codesandbox.io/embed/my-app-1?view=preview&hidenavigation=1"],
    ["https://stackblitz.com/edit/my-app?file=a.ts#x", "https://stackblitz.com/edit/my-app?file=a.ts&embed=1&view=preview"],
    ["https://www.tiktok.com/@a.b/video/99", "https://www.tiktok.com/embed/v2/99"],
  ])("%s", (url, expected) => expect(src(url)).toBe(expected));

  it("주소를 통째로 넘기는 서비스", () => {
    expect(src("https://soundcloud.com/a/b")).toContain("w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb");
    expect(src("https://www.figma.com/design/a/b")).toContain("figma.com/embed");
    expect(src("https://www.facebook.com/me/posts/1/")).toContain("facebook.com/plugins/post.php");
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
    "https://www.google.com/maps",
    "https://www.google.com/maps/dir/Seoul/Busan/@36.3,127.5,7z",
    "https://google.evil.example/maps/place/x",
    "그냥 글자",
    "",
  ])("다른 곳의 주소는 임베드하지 않는다 — %s", (url) => expect(parseEmbed(url)).toBeNull());
});

describe("withYouTubeOptions", () => {
  it("주소에 붙은 옵션과 에디터에서 고른 옵션을 합친다", () => {
    const yt = "https://www.youtube.com/embed/abc";
    expect(withYouTubeOptions(yt, {})).toBe(yt);
    expect(withYouTubeOptions(`${yt}?start=30`, { ytLoop: true, ytControls: false })).toBe(`${yt}?start=30&loop=1&playlist=abc&controls=0`);
    expect(withYouTubeOptions(`${yt}?autoplay=1&start=30&loop=1&playlist=abc&controls=0&si=x`, { ytAutoplay: false, ytStart: 0, ytLoop: false, ytControls: true })).toBe(`${yt}?si=x`);
    expect(withYouTubeOptions("https://player.vimeo.com/video/1", { ytMute: true })).toBe("https://player.vimeo.com/video/1");
  });
});

describe("embedMessageHeight", () => {
  const tweet = (height: unknown) => ({ "twttr.embed": { method: "twttr.private.resize", params: [{ width: 365, height }] } });
  it("X 와 Instagram 이 알려 준 높이만 읽는다", () => {
    expect(embedMessageHeight("https://platform.twitter.com", tweet(224.4))).toBe(225);
    expect(embedMessageHeight("https://www.instagram.com", '{"type":"MEASURE","details":{"height":573}}')).toBe(573);
    expect(embedMessageHeight("https://evil.example", tweet(224))).toBeNull();
    for (const data of [null, "", "글자", {}, tweet("9px"), tweet(99999)]) expect(embedMessageHeight("https://platform.twitter.com", data)).toBeNull();
    expect(embedMessageHeight("https://www.instagram.com", "깨진 json")).toBeNull();
  });
});

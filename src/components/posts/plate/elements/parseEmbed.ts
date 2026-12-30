type EmbedInfo =
  | { type: "iframe"; src: string; aspect?: string }
  | { type: "script"; platform: string; id: string; href: string }
  | { type: "video"; src: string }
  | null;

const VIDEO_EXTENSIONS = /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i;

/** 붙여 넣은 글자를 웹 주소로 읽는다. http(s) 가 아니면 null.
 *  `youtube.com/…` 처럼 앞을 뺀 것도, 공유 문구나 `<iframe src="…">` 코드 안에 든 주소도 받는다.
 *  쓰는 쪽은 받은 글자가 아니라 돌려준 URL 의 href 를 넣어야 한다 — 그래야 검사한 주소와 실제로 열리는 주소가 같다. */
export function toWebUrl(raw: string): URL | null {
  const text = raw.trim();
  const candidate = /^[a-z][a-z\d+.-]*:\S/i.test(text)
    ? text
    : /[\s<]/.test(text) && text.match(/https?:\/\/[^\s"'<>]+/i)?.[0] || `https://${text.replace(/^\/\//, "")}`;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** 주소 → 임베드 방식. 어느 서비스인지는 글자가 들어 있는지가 아니라 호스트로 가린다 —
 *  `https://다른곳/stackblitz.com/edit/x` 같은 주소가 그대로 iframe 에 들어가지 않게 */
export function parseEmbed(raw: string): EmbedInfo {
  // 직접 업로드된 비디오 파일
  if (VIDEO_EXTENSIONS.test(raw)) return { type: "video", src: raw };

  const u = toWebUrl(raw);
  if (!u) return null;
  const url = u.href;
  const path = u.pathname;
  const on = (...domains: string[]) => domains.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));

  let m: RegExpMatchArray | null;
  if (on("youtube.com", "youtube-nocookie.com", "youtu.be")) {
    const id = on("youtu.be")
      ? path.match(/^\/([\w-]+)/)?.[1]
      : path.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1] ?? (path === "/watch" ? u.searchParams.get("v")?.match(/^[\w-]+/)?.[0] : undefined);
    if (id) return { type: "iframe", src: `https://www.youtube.com/embed/${id}` };
  }
  if (on("vimeo.com") && (m = path.match(/^\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d+)/))) return { type: "iframe", src: `https://player.vimeo.com/video/${m[1]}` };
  if (on("open.spotify.com") && (m = path.match(/\/(track|album|playlist|episode|show)\/(\w+)/))) {
    return { type: "iframe", src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, aspect: m[1] === "track" ? "352/80" : "352/380" };
  }
  if (on("soundcloud.com")) return { type: "iframe", src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=false`, aspect: "100/166" };
  // X (Twitter)
  if (on("twitter.com", "x.com") && (m = path.match(/\/.+\/status\/(\d+)/))) return { type: "script", platform: "twitter", id: m[1], href: url };
  if (on("instagram.com") && (m = path.match(/\/(?:p|reel)\/([\w-]+)/))) return { type: "script", platform: "instagram", id: m[1], href: url };
  // Facebook post/video
  if ((on("facebook.com") && /\/.+\/(posts|videos|photos)\//.test(path)) || on("fb.watch")) {
    return { type: "iframe", src: `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}&show_text=true&width=500`, aspect: "500/600" };
  }
  if (on("tiktok.com") && (m = path.match(/\/@[\w.]+\/video\/(\d+)/))) return { type: "iframe", src: `https://www.tiktok.com/embed/v2/${m[1]}`, aspect: "325/580" };
  if (on("figma.com") && /^\/(file|design|proto)\//.test(path)) {
    return { type: "iframe", src: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url)}` };
  }
  if (on("codepen.io") && (m = path.match(/^\/([\w-]+)\/pen\/(\w+)/))) return { type: "iframe", src: `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result` };
  // CodeSandbox — /s/<id>, /embed/<id>, /p/sandbox/<id>
  if (on("codesandbox.io") && (m = path.match(/^\/(?:s|embed|p\/sandbox)\/([\w-]+)/))) {
    return { type: "iframe", src: `https://codesandbox.io/embed/${m[1]}?view=preview&hidenavigation=1`, aspect: "16/11" };
  }
  // StackBlitz — /edit/<slug>, /github/<owner>/<repo>
  if (on("stackblitz.com") && /^\/(edit|github)\//.test(path)) {
    return { type: "iframe", src: `https://stackblitz.com${path}?embed=1&view=preview`, aspect: "16/11" };
  }
  // Google Maps
  if (/(^|\.)google\.\w+(\.\w+)?$/.test(u.hostname) && path.startsWith("/maps")) {
    return { type: "iframe", src: `https://maps.google.com/maps?q=${encodeURIComponent(url)}&output=embed` };
  }
  return null;
}

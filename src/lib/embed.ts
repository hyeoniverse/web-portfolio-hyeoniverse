/* 본문 임베드 — 붙여 넣은 주소를 서비스의 플레이어 주소와 크기로 바꾼다.
   에디터 미리보기(MediaEmbedElement)와 발행 HTML(plateSerializer)이 같이 쓴다. 따로 두면 편집할 때는 보이던 것이 발행하면 빈칸이 된다 —
   대부분의 서비스는 원래 페이지를 다른 사이트의 iframe 에 못 뜨게 막고 플레이어 주소만 열어 둔다.
   서비스를 더하면 next.config.ts 의 frame-src 에도 그 호스트를 적는다. */

export type FrameEmbed = {
  type: "iframe";
  src: string;
  /** 가로세로 비율. height 도 없으면 16/9 */
  aspect?: string;
  /** 높이가 폭을 따라가지 않는 플레이어(px) */
  height?: number;
  /** 넓게 늘리면 빈 곳이 생기는 카드의 최대 폭(px). 작성자가 폭을 정했으면 그 폭을 쓴다 */
  maxWidth?: number;
};
export type EmbedInfo = FrameEmbed | { type: "video"; src: string } | null;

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

/** 구글 지도 주소 → 임베드 주소. 지도는 주소를 통째로 넘기면 세계 지도만 보여 줘서 장소 이름과 좌표를 뽑아 넘긴다 */
function googleMapsSrc(u: URL): string | null {
  if (/^\/maps\/(?:d\/(?:u\/\d+\/)?)?embed/.test(u.pathname)) return u.href;
  if (u.pathname.startsWith("/maps/dir")) return null; // 길찾기는 지도 한 점으로 줄일 수 없다 — 링크로 둔다
  const place = u.pathname.match(/^\/maps\/(?:place|search)\/([^/@]+)/)?.[1];
  const at = u.pathname.match(/@(-?[\d.]+),(-?[\d.]+)(?:,([\d.]+)z)?/);
  const query = place ? new URLSearchParams(`q=${place.replace(/&/g, "%26")}`).get("q") : u.searchParams.get("q") || u.searchParams.get("query");
  if (!query && !at) return null;
  const params = new URLSearchParams({ q: query || `${at![1]},${at![2]}`, output: "embed" });
  if (at) {
    params.set("ll", `${at[1]},${at[2]}`);
    if (at[3]) params.set("z", String(Math.round(Number(at[3]))));
  }
  return `https://maps.google.com/maps?${params}`;
}

/** 주소 → 임베드 방식. 어느 서비스인지는 글자가 들어 있는지가 아니라 호스트로 가린다 —
 *  `https://다른곳/stackblitz.com/edit/x` 같은 주소가 그대로 iframe 에 들어가지 않게.
 *  공유 창에서 복사한 플레이어 주소는 붙어 있는 옵션까지 그대로 쓴다. 모르는 주소는 null(링크로 보여 준다) */
export function parseEmbed(raw: string): EmbedInfo {
  // 직접 업로드된 비디오 파일
  if (VIDEO_EXTENSIONS.test(raw)) return { type: "video", src: raw };

  const u = toWebUrl(raw);
  if (!u) return null;
  const url = u.href;
  const path = u.pathname;
  const on = (...domains: string[]) => domains.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));

  let m: RegExpMatchArray | null;
  if (on("youtube.com", "youtube-nocookie.com") && /^\/embed(\/|$)/.test(path)) {
    return { type: "iframe", src: `https://www.${on("youtube.com") ? "youtube" : "youtube-nocookie"}.com${path}${u.search}` };
  }
  if (on("youtube.com", "youtube-nocookie.com", "youtu.be")) {
    const id = on("youtu.be")
      ? path.match(/^\/([\w-]+)/)?.[1]
      : path.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1] ?? (path === "/watch" ? u.searchParams.get("v")?.match(/^[\w-]+/)?.[0] : undefined);
    if (id) return { type: "iframe", src: `https://www.youtube.com/embed/${id}` };
  }
  if (u.hostname === "player.vimeo.com") return { type: "iframe", src: url };
  if (on("vimeo.com") && (m = path.match(/^\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d+)/))) return { type: "iframe", src: `https://player.vimeo.com/video/${m[1]}` };
  if (on("open.spotify.com") && (m = path.match(/\/(track|album|playlist|episode|show)\/(\w+)/))) {
    return { type: "iframe", src: path.startsWith("/embed/") ? url : `https://open.spotify.com/embed/${m[1]}/${m[2]}`, height: m[1] === "track" ? 152 : 352 };
  }
  if (on("soundcloud.com")) {
    const src = u.hostname === "w.soundcloud.com" ? url : `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=false`;
    return { type: "iframe", src, height: 166 };
  }
  // X · Instagram — 높이는 어림값. 카드가 다 그려지면 스스로 알려 준 높이로 맞춘다(attachEmbedResize)
  if (on("twitter.com", "x.com") && (m = path.match(/\/.+\/status\/(\d+)/))) {
    return { type: "iframe", src: `https://platform.twitter.com/embed/Tweet.html?id=${m[1]}&dnt=true`, height: 400, maxWidth: 550 };
  }
  if (on("instagram.com") && (m = path.match(/\/(p|reel)\/([\w-]+)/))) {
    return { type: "iframe", src: `https://www.instagram.com/${m[1]}/${m[2]}/embed/`, height: 640, maxWidth: 540 };
  }
  // Facebook post/video
  if (on("facebook.com") && path.startsWith("/plugins/")) return { type: "iframe", src: url, aspect: "500/600", maxWidth: 500 };
  if ((on("facebook.com") && /\/.+\/(posts|videos|photos)\//.test(path)) || on("fb.watch")) {
    return { type: "iframe", src: `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}&show_text=true&width=500`, aspect: "500/600", maxWidth: 500 };
  }
  if (on("tiktok.com") && (m = path.match(/^\/(?:@[\w.]+\/video|embed\/v2)\/(\d+)/))) {
    return { type: "iframe", src: `https://www.tiktok.com/embed/v2/${m[1]}`, aspect: "325/580", maxWidth: 325 };
  }
  if (u.hostname === "embed.figma.com" || (on("figma.com") && path === "/embed")) return { type: "iframe", src: url };
  if (on("figma.com") && /^\/(file|design|proto|board)\//.test(path)) {
    return { type: "iframe", src: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url)}` };
  }
  if (on("codepen.io") && /^\/[\w-]+\/embed\//.test(path)) return { type: "iframe", src: url };
  if (on("codepen.io") && (m = path.match(/^\/([\w-]+)\/pen\/(\w+)/))) return { type: "iframe", src: `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result` };
  // CodeSandbox — /s/<id>, /p/sandbox/<id>
  if (on("codesandbox.io") && path.startsWith("/embed/")) return { type: "iframe", src: url, aspect: "16/11" };
  if (on("codesandbox.io") && (m = path.match(/^\/(?:s|p\/sandbox)\/([\w-]+)/))) {
    return { type: "iframe", src: `https://codesandbox.io/embed/${m[1]}?view=preview&hidenavigation=1`, aspect: "16/11" };
  }
  // StackBlitz — /edit/<slug>, /github/<owner>/<repo>
  if (on("stackblitz.com") && /^\/(edit|github)\//.test(path)) {
    const params = new URLSearchParams(u.search);
    params.set("embed", "1");
    if (!params.has("view")) params.set("view", "preview");
    return { type: "iframe", src: `https://stackblitz.com${path}?${params}`, aspect: "16/11" };
  }
  if (/(^|\.)google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(u.hostname) && (path.startsWith("/maps") || u.hostname.startsWith("maps."))) {
    const src = googleMapsSrc(u);
    if (src) return { type: "iframe", src };
  }
  return null;
}

/** YouTube 재생 옵션 — 에디터 노드(ytStart …)에 저장된 값. 정하지 않은 것(undefined)은 주소에 붙은 옵션을 따르고, 끈 것(false · 0)은 뺀다 */
export function withYouTubeOptions(src: string, el: Record<string, unknown>): string {
  const m = src.match(/^(https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]+))(?:\?(.*))?$/);
  if (!m) return src;
  const [, base, id, own] = m;
  const params = new URLSearchParams(own);
  const apply = (option: unknown, key: string, value: string) => {
    if (option === undefined) return;
    if (option) params.set(key, value); else params.delete(key);
  };
  apply(el.ytStart, "start", String(el.ytStart));
  apply(el.ytAutoplay, "autoplay", "1");
  apply(el.ytLoop, "loop", "1");
  if (el.ytLoop) params.set("playlist", id);
  else if (el.ytLoop === false && params.get("playlist") === id) params.delete("playlist");
  apply(el.ytMute, "mute", "1");
  apply(el.ytControls === undefined ? undefined : !el.ytControls, "controls", "0");
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/** 메시지를 보낸 임베드가 알려 준 높이(px). X 와 Instagram 의 형식만 안다 */
export function embedMessageHeight(origin: string, data: unknown): number | null {
  try {
    let height: unknown;
    if (origin === "https://platform.twitter.com") {
      const msg = (data as { "twttr.embed"?: { method?: string; params?: { height?: number }[] } } | null)?.["twttr.embed"];
      if (msg?.method === "twttr.private.resize") height = msg.params?.[0]?.height;
    } else if (origin === "https://www.instagram.com" && typeof data === "string" && data) {
      const msg = JSON.parse(data) as { type?: string; details?: { height?: number } };
      if (msg.type === "MEASURE") height = msg.details?.height;
    }
    return typeof height === "number" && height > 0 && height < 5000 ? Math.ceil(height) : null;
  } catch {
    return null;
  }
}

/** root 안의 X · Instagram 카드를 내용 높이에 맞춘다. 돌려준 함수로 뗀다 */
export function attachEmbedResize(root: HTMLElement): () => void {
  const onMessage = (e: MessageEvent) => {
    const height = embedMessageHeight(e.origin, e.data);
    if (!height) return;
    for (const frame of root.querySelectorAll("iframe")) {
      if (frame.contentWindow === e.source) frame.style.height = `${height}px`;
    }
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

import { test as base, type APIRequestContext, type BrowserContext } from "@playwright/test";

/**
 * 우리 API 로 가는 쓰기 요청을 모두 막는다. 로컬 빌드도 실제 데이터베이스에 연결돼 있어, 막지 않으면 테스트가
 * 방문자 수와 조회수를 올리고 자동 번역을 부른다.
 */
export async function blockWrites(context: BrowserContext) {
  await context.route(/\/api\//, (route) =>
    ["GET", "HEAD", "OPTIONS"].includes(route.request().method()) ? route.fallback() : route.abort());
}

/**
 * CSS 모듈 클래스를 이름으로 찾는 선택자. 빌드가 붙이는 이름은 `PostCard-module__a1b2__card` 였다가 `K5crCa_card` 로 바뀐 적이 있어,
 * 모듈 이름과 해시에 기대지 않고 맨 끝의 이름만 본다. 여러 모듈이 같이 쓰는 이름(card · item)은 다른 조건과 함께 쓴다.
 */
export const cls = (name: string) => `:is([class$="_${name}"], [class*="_${name} "])`;

/** HTML 글자열에서 같은 클래스를 찾는 정규식 조각. class 속성 하나와 맞는다 */
export const clsAttr = (name: string) => `class="(?:[^"]* )?[\\w-]+_${name}(?: [^"]*)?"`;

/** 공개 화면 테스트용. `browser.newContext()` 로 직접 만든 context 에는 적용되지 않으니 그때는 `blockWrites` 를 부른다 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await blockWrites(context);
    await provide(context);
  },
});

type PublicPost = { slug: string; series_id?: string | null; cover_image?: string | null; tags?: string[] | null };
type PublicWork = { id: string; slug?: string | null };

async function getList<T>(request: APIRequestContext, path: string, key: string): Promise<T[]> {
  const res = await request.get(path);
  if (!res.ok()) throw new Error(`${path} 응답 상태 ${res.status()}`);
  return ((await res.json()) as Record<string, T[] | undefined>)[key] ?? [];
}

/*
 * 상세 화면의 주소는 지금 공개된 것에서 고른다. slug 를 적어 두면 그 글이 지워질 때마다 검사가 404 로 멈춘다.
 * 조건에 맞는 것이 없으면 null — 부르는 쪽에서 건너뛴다. API 가 실패하면 건너뛰지 않고 실패한다.
 */

/** 시리즈에 속한 글. 시리즈 패널과 이전 · 다음 글을 볼 수 있다. `withCover` 면 커버도 있는 글을 고른다 */
export async function pickPostPath(request: APIRequestContext, { withCover = false } = {}): Promise<string | null> {
  const posts = await getList<PublicPost>(request, "/api/posts?sort=newest&limit=50", "posts");
  const post = posts.find((p) => p.series_id && (!withCover || p.cover_image));
  return post ? `/posts/${post.slug}` : null;
}

export async function pickTagPath(request: APIRequestContext): Promise<string | null> {
  const posts = await getList<PublicPost>(request, "/api/posts?sort=newest&limit=50", "posts");
  const tag = posts.flatMap((p) => p.tags ?? [])[0];
  return tag ? `/posts/tags/${encodeURIComponent(tag)}` : null;
}

export async function pickWorkPath(request: APIRequestContext): Promise<string | null> {
  const work = (await getList<PublicWork>(request, "/api/works", "works"))[0];
  return work ? `/works/${work.slug || work.id}` : null;
}

import { expect, devices, type Locator, type Page, type Route } from "@playwright/test";
import { blockWrites, cls, clsAttr, pickPostPath, pickWorkPath, test } from "./fixtures";

/**
 * 글·작업물 상세에서 다른 글로 가는 링크(#933 ②). 이전·다음 글, 추천 글 목록, 추천 알림은 예전에 div 에 클릭 처리만 있어
 * 새 탭으로 열 수 없고 키보드로 닿지 않았다. 지금은 주소를 가진 링크이고, 그냥 누르면 커버가 커지는 연출로 넘어간다.
 * 쓰기 요청(방문 기록 등)은 fixtures 가 막는다.
 */

const ADJACENT = `nav a${cls("card")}`;
const RECOMMENDED = `a${cls("recommendedItem")}`;
const RELATED_WORK = `a${cls("relatedCard")}`;

/** 공개된 글 하나를 열고 그 주소를 돌려준다 */
async function openPost(page: Page, options?: { withCover: boolean }): Promise<string> {
  const path = await pickPostPath(page.request, options);
  test.skip(!path, options?.withCover ? "시리즈에 속하고 커버가 있는 글이 없다" : "시리즈에 속한 글이 없다");
  await page.goto(path!, { waitUntil: "load" });
  return path!;
}

test.describe("상세의 글 링크", () => {
  test.setTimeout(90_000);


  async function clickAndLand(page: Page, link: Locator) {
    await link.scrollIntoViewIfNeeded();
    const href = await link.getAttribute("href");
    expect(href).toMatch(/^\/(posts|works)\/.+/);
    await link.click({ position: { x: 10, y: 10 } });
    await page.waitForURL((url) => url.pathname === href);
  }

  test("작업물 상세의 다음 작업물은 미리 그린 HTML 에 주소 링크로 있다", async ({ request }) => {
    const path = await pickWorkPath(request);
    test.skip(!path, "공개 작업물이 없다");
    const html = await (await request.get(path!)).text();
    expect(html.match(new RegExp(`<a[^>]*${clsAttr("nextLink")}[^>]*href="/works/[^"]+"`, "g")) ?? [], "다음 작업물 링크").not.toHaveLength(0);
  });

  test("글 상세의 이전·다음 글은 그냥 누르면 넘어간다", async ({ page }) => {
    await openPost(page);
    const link = page.locator(ADJACENT).first();
    await expect(link).toBeVisible({ timeout: 30_000 });
    await clickAndLand(page, link);
  });

  test("관련 작업물은 작업물 slug 주소 링크이고, 끌어 넘기면 이동하지 않고 그냥 누르면 넘어간다", async ({ page }) => {
    const path = await openPost(page);
    const link = page.locator(RELATED_WORK).first();
    const shown = await link.waitFor({ state: "visible", timeout: 30_000 }).then(() => true, () => false);
    test.skip(!shown, "관련 작업물이 없다");
    await link.scrollIntoViewIfNeeded();
    // 캐러셀은 마우스로 끌어 넘긴다 — 링크 위에서 끌어도 링크 끌기나 이동이 일어나지 않아야 한다
    const box = await link.boundingBox();
    if (!box) throw new Error("관련 작업물 카드가 없다");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(800);
    expect(new URL(page.url()).pathname, "끌어 넘긴 뒤").toBe(path);
    await clickAndLand(page, link);
  });

  test("추천 글은 그냥 누르면 넘어간다", async ({ page }) => {
    await openPost(page);
    const link = page.locator(RECOMMENDED).first();
    const shown = await link.waitFor({ state: "attached", timeout: 30_000 }).then(() => true, () => false);
    test.skip(!shown, "추천 글이 없다");
    await clickAndLand(page, link);
  });
});

/* 상세 커버는 로딩 경계 바깥, 레이아웃에서 그린다(#946). 페이지는 loading.tsx 의 Suspense 경계 안이라, 미리 그린 HTML 에서
   셸 뒤에 감춘 채(<div hidden id="S:…">) 실리고 React 19.2 가 첫 칠부터 300ms 뒤에 공개한다. 그 안에 있던 커버(LCP)가 그만큼
   늦게 나왔다. HTML 에서 커버가 셸 끝 표시($RT)와 감춘 경계보다 앞에 있어야 첫 칠에 함께 나온다. */
const HERO_COVER = 'img[class*="heroCover"]';

test.describe("상세 커버", () => {
  test.setTimeout(90_000);

  test("미리 그린 HTML 에서 커버가 로딩 경계 바깥, 셸 안에 있다", async ({ request }) => {
    // 작업물 상세는 랜딩이 제 장면을 그려 커버가 없다
    const path = await pickPostPath(request, { withCover: true });
    test.skip(!path, "시리즈에 속하고 커버가 있는 글이 없다");
    const html = await (await request.get(path!)).text();
    const covers = [...html.matchAll(/<img[^>]*class="[^"]*heroCover/g)].map((m) => m.index ?? -1);
    expect(covers, `${path} 커버 수`).toHaveLength(1);
    for (const marker of ["$RT=", '<div hidden id="S:']) {
      const at = html.indexOf(marker);
      if (at >= 0) expect(covers[0], `${path} 커버가 ${marker} 앞`).toBeLessThan(at);
    }
  });

  test("다 그린 뒤에도 커버는 하나이고 제목 바로 위에 있으며, 받지 못하면 빈 커버로 바뀐다", async ({ page }) => {
    await openPost(page, { withCover: true });
    const cover = page.locator(HERO_COVER);
    await expect(cover).toHaveCount(1);
    const header = page.locator(cls("headerSection")).first();
    await expect(header).toBeVisible({ timeout: 30_000 });
    const place = () => page.evaluate(([heroSelector, headSelector]) => {
      const hero = document.querySelector('img[class*="heroCover"]')?.parentElement?.closest(heroSelector);
      const head = document.querySelector(headSelector);
      return hero && head ? Math.abs(head.getBoundingClientRect().top - hero.getBoundingClientRect().bottom) : Infinity;
    }, [cls("hero"), cls("headerSection")]);
    expect(await place(), "커버 아래 끝과 제목 머리 사이").toBeLessThanOrEqual(2);
    await page.waitForTimeout(1_500);
    await expect(cover, "하이드레이션 뒤").toHaveCount(1);

    // 커버 이미지를 받지 못하면 같은 자리에 아이콘만 있는 빈 커버를 둔다
    await page.route(/\/_next\/image/, (route) => route.abort());
    await page.reload({ waitUntil: "load" });
    await expect(page.locator(`${cls("heroPlaceholder")} svg`)).toBeVisible({ timeout: 30_000 });
    await expect(cover).toHaveCount(0);
  });

  /* 커버는 레이아웃이 그리지만 alt 는 페이지가 정한다 — 글 보기 언어(KO/EN)는 페이지만 안다. 번역이 없으면 자동 번역 POST 가 나가므로 막는다 */
  test("커버 alt 는 제목과 같고, 글의 보기 언어를 바꾸면 함께 바뀐다", async ({ page }) => {
    await page.route("**/*", readOnly);
    await openPost(page, { withCover: true });
    const cover = page.locator(HERO_COVER);
    const title = page.locator("main h1").first();
    await expect(title).toBeVisible({ timeout: 30_000 });
    const first = (await title.textContent())?.trim() ?? "";
    await expect(cover).toHaveAttribute("alt", first);
    const toggle = page.locator('main [role="switch"]').first();
    test.skip((await toggle.count()) === 0, "보기 언어 단추가 없다");
    await toggle.click();
    await expect(title).not.toHaveText(first);
    await expect(cover).toHaveAttribute("alt", (await title.textContent())?.trim() ?? "");
  });
});

/* 새 탭은 전체 Chromium 으로 본다 — 기본 headless shell 은 ⌘·가운데 클릭으로 탭을 만들지 않는다(postsindex 의 새 탭 검사 참고) */
test.describe("상세의 글 링크 — 새 탭", () => {
  test.setTimeout(120_000);

  test("이전·다음 글·추천 글·관련 작업물은 ⌘·Ctrl·가운데 클릭으로 새 탭에 열린다", async ({ playwright, baseURL }) => {
    const browser = await playwright.chromium.launch({ channel: "chromium" });
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL });
      await blockWrites(context);
      const page = await context.newPage();
      const path = await openPost(page);
      for (const [name, selector] of [["이전·다음 글", ADJACENT], ["추천 글", RECOMMENDED], ["관련 작업물", RELATED_WORK]] as const) {
        const link = page.locator(selector).first();
        // 관련 작업물은 서버 HTML 에 담겨 온다. 연결한 작업물이 없는 글이면 건너뛴다
        if (selector === RELATED_WORK && (await link.count()) === 0) continue;
        await expect(link, name).toBeVisible({ timeout: 30_000 });
        await link.scrollIntoViewIfNeeded();
        const href = await link.getAttribute("href");
        for (const how of [{ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] as ("Meta" | "Control")[] }, { button: "middle" as const }]) {
          const opened = context.waitForEvent("page");
          await link.click({ position: { x: 10, y: 10 }, ...how });
          const tab = await opened;
          await tab.waitForLoadState("domcontentloaded");
          expect(new URL(tab.url()).pathname, `${name} — 새 탭의 주소`).toBe(href);
          expect(new URL(page.url()).pathname, `${name} — 지금 탭은 그대로`).toBe(path);
          await tab.close();
        }
      }
    } finally {
      await browser.close();
    }
  });
});

/* 작업물 배치(#933 ③) — 지금 사이트 설정의 배치가 원통이면, 판을 누르면 옛 id 주소를 거치지 않고 slug 주소로 바로 간다.
   예전에는 /works/<id> 로 넘어간 뒤 proxy 가 slug 로 돌려보냈다. 원통은 3D 캔버스라 판 자체는 링크가 아니다.
   그래서 판의 보조 키·가운데 클릭은 캔버스가 새 탭으로 열고, 키보드는 초점이 오면 보이는 작업물 목록으로 닿는다(#938).
   /works 는 방문 기록을 POST 하므로 읽기가 아닌 요청은 막는다. */
const WORK_LIST = `nav${cls("workList")}`;
const CYLINDER = `div:has(> ${WORK_LIST})`;
const META_TITLE = cls("metaTitle");
const CTA = `a${cls("ctaInline")}`;

const readOnly = (route: Route) => (["GET", "HEAD", "OPTIONS"].includes(route.request().method()) ? route.continue() : route.abort());

async function openCylinder(page: Page, url = "/works") {
  await page.goto(url, { waitUntil: "load" });
  test.skip((await page.locator(CYLINDER).count()) === 0, "원통 배치가 아니다");
  // 캔버스는 브라우저에서만 붙는다
  await page.locator(`${CYLINDER} canvas`).first().waitFor({ state: "attached", timeout: 30_000 });
  // 로딩 화면이 걷히기 전에는 누름·끌기가 로딩 화면에 닿는다
  await page.locator('[class*="loadingScreen"]').first().waitFor({ state: "detached", timeout: 30_000 }).catch(() => {});
}

/** 앞면 슬롯 번호(0 = 인트로) — 오른쪽 인디케이터의 켜진 점. 도는 동안에는 화면에 걸친 판이 둘이라 점도 둘 켜진다. 그때는 -1 */
const frontSlot = (page: Page) => page.locator("[data-indicator-item]").evaluateAll((dots) => {
  const on = dots.flatMap((dot, i) => (Array.from(dot.classList).some((c) => c.endsWith("_indicatorDotActive")) ? [i] : []));
  return on.length === 1 ? on[0] : -1;
});

/** 화면 가운데 왼쪽(인트로 판 제목을 비껴간 자리)의 평균 밝기. 캔버스는 스크린샷으로만 읽을 수 있어 페이지 안에서 풀어 잰다 */
async function introBrightness(page: Page) {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const clip = { x: Math.round(width * 0.15), y: Math.round(height * 0.4), width: Math.round(width * 0.2), height: Math.round(height * 0.1) };
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 255;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
    return sum / (data.length / 4);
  }, png);
}

test.describe("작업물 원통 배치", () => {
  test.setTimeout(90_000);
  test.beforeEach(async ({ page }) => {
    await page.route("**/*", readOnly);
  });

  test("판을 누르면 slug 주소로 바로 넘어간다", async ({ page }) => {
    await openCylinder(page);
    const requested: string[] = [];
    page.on("request", (req) => { const path = new URL(req.url()).pathname; if (path.startsWith("/works/")) requested.push(path); });
    // 처음 앞면은 인트로 판이라, 휠로 돌려 작업물 판을 가운데로 가져온다
    await page.waitForTimeout(2_000);
    await page.mouse.move(720, 450);
    await expect.poll(async () => {
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(1_200);
      return frontSlot(page);
    }, { message: "작업물 판이 앞면으로", timeout: 20_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1_500);
    await page.mouse.click(720, 450);
    await page.waitForURL((url) => url.pathname.startsWith("/works/"), { timeout: 15_000 });
    const uuid = /^\/works\/[0-9a-f]{8}-[0-9a-f]{4}-/;
    expect(uuid.test(new URL(page.url()).pathname), "slug 주소").toBe(false);
    expect(requested.filter((path) => uuid.test(path)), "id 주소 요청").toEqual([]);
  });

  test("키보드로 작업물 목록에 닿고, 초점이 간 작업물로 원통이 돌며, Enter 로 넘어간다", async ({ page }) => {
    await openCylinder(page);
    const list = page.locator(WORK_LIST);
    const second = list.locator("a").nth(1);
    const href = await second.getAttribute("href");
    expect(href).toMatch(/^\/works\/[^/]+$/);
    expect(await (await page.request.get("/works")).text(), "서버 HTML 의 작업물 주소").toContain(`href="${href}"`);
    expect((await list.boundingBox())?.width, "초점 전에는 감춘다").toBeLessThanOrEqual(1);
    await second.focus();
    expect((await list.boundingBox())?.width ?? 0, "초점이 오면 보인다").toBeGreaterThan(50);
    await expect.poll(() => frontSlot(page), { message: "두 번째 작업물이 앞면으로", timeout: 10_000 }).toBe(2);
    await page.keyboard.press("Enter");
    await page.waitForURL((url) => url.pathname === href, { timeout: 15_000 });
  });

  /* 새 탭은 전체 Chromium 으로 본다 — 기본 headless shell 은 새 탭을 만들지 않는다 */
  test("판을 ⌘·Ctrl·가운데 클릭하면 새 탭으로 열고, 제목을 눌러도 넘어간다", async ({ playwright, baseURL }) => {
    test.setTimeout(120_000);
    const browser = await playwright.chromium.launch({ channel: "chromium" });
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.route("**/*", readOnly);
      const page = await context.newPage();
      await openCylinder(page, `${baseURL}/works`);
      // 목록 링크에 초점을 주면 원통이 그 작업물로 돈다. 초점을 거두면 목록은 다시 감춘다
      const link = page.locator(`${WORK_LIST} a`).first();
      const href = await link.getAttribute("href");
      await link.focus();
      await expect.poll(() => frontSlot(page), { timeout: 10_000 }).toBe(1);
      await link.blur();
      await page.waitForTimeout(2_000);
      // 앞면 작업물 제목의 한가운데 — 제목은 누름을 뒤의 판으로 넘긴다
      const box = await page.locator(META_TITLE).first().boundingBox();
      if (!box) throw new Error("앞면 작업물 제목이 없다");
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const modifier = process.platform === "darwin" ? "Meta" : "Control";
      for (const how of ["modifier", "middle"] as const) {
        const opened = context.waitForEvent("page");
        if (how === "modifier") await page.keyboard.down(modifier);
        await page.mouse.click(x, y, { button: how === "middle" ? "middle" : "left" });
        if (how === "modifier") await page.keyboard.up(modifier);
        const tab = await opened;
        await tab.waitForLoadState("domcontentloaded");
        expect(new URL(tab.url()).pathname, `${how} — 새 탭의 주소`).toBe(href);
        expect(new URL(page.url()).pathname, `${how} — 지금 탭은 그대로`).toBe("/works");
        await tab.close();
      }
      await page.mouse.click(x, y);
      await page.waitForURL((url) => url.pathname === href, { timeout: 15_000 });
    } finally {
      await browser.close();
    }
  });

  /* #940 — 폭 358px 이하에서는 카메라가 원통 벽 밖으로 물러나, 카메라 바로 앞의 판이 화면을 통째로 덮었다.
     처음 앞면은 인트로 판이다. 밝은 테마에서 바탕(크림색)의 평균 밝기는 243, 인트로 판은 219 쯤이라 그 사이로 판이 보이는지 가린다 */
  test("좁은 화면(358px)에서도 인트로 판이 보인다", async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("theme", "light"); } catch { /* 저장소를 못 쓰면 기본 테마 */ } });
    await page.setViewportSize({ width: 358, height: 740 });
    await openCylinder(page);
    await expect.poll(() => introBrightness(page), { message: "인트로 판 자리의 밝기", timeout: 30_000 }).toBeLessThan(230);
  });

  test("터치 화면에서 위로 끌면 다음 작업물로 돌고, 누르면 그 작업물로 간다", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ ...devices["iPhone 13"], baseURL });
    try {
      await context.route("**/*", readOnly);
      const page = await context.newPage();
      await openCylinder(page);
      const href = await page.locator(`${WORK_LIST} a`).first().getAttribute("href");
      const { width, height } = page.viewportSize() ?? { width: 390, height: 664 };
      const x = width / 2;
      // 한 손가락으로 판 한 칸 조금 못 되게 위로 끌고, 멈췄다가 뗀다 — 놓으면 가까운 다음 판에 멈춰야 한다
      const cdp = await context.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: height * 0.75 }] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: height * 0.75 - (height * 0.45 * i) / 12 }] });
      }
      await page.waitForTimeout(200);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(() => frontSlot(page), { message: "첫 작업물이 앞면으로", timeout: 10_000 }).toBe(1);
      expect(await page.evaluate(() => window.scrollY), "페이지는 스크롤되지 않는다").toBe(0);
      await page.waitForTimeout(1_500);
      await page.touchscreen.tap(x, height * 0.4);
      await page.waitForURL((url) => url.pathname === href, { timeout: 15_000 });
    } finally {
      await context.close();
    }
  });

  test("제목 아래 화살표 단추를 누르면 작업물로 간다", async ({ page }) => {
    await openCylinder(page);
    const link = page.locator(`${WORK_LIST} a`).first();
    const href = await link.getAttribute("href");
    await link.focus();
    await expect.poll(() => frontSlot(page), { timeout: 10_000 }).toBe(1);
    await link.blur();
    await page.waitForTimeout(2_000);
    await page.locator(CTA).first().click();
    await page.waitForURL((url) => url.pathname === href, { timeout: 15_000 });
  });
});

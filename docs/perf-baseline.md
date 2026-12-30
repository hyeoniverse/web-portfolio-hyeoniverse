# 성능 baseline

**리팩토링이 번들 크기를 키우지 않았는지 판단하는 기준을 담은 문서다.**
화면이 깨지지 않았는지는 스모크 e2e 가 본다([testing.md](testing.md#e2e-playwright)).

성능 작업을 할 때는 [refactoring-guide.md](refactoring-guide.md) 의 원칙 P3 에 따라
**여기 적힌 수치에 대고 전/후를 비교**하고 그 결과를 PR 에 적는다.

### 어디를 보면 되나

| 하려는 일 | 볼 곳 |
| --- | --- |
| 번들이 커졌는지/작아졌는지 확인 | [라우트별 First Load JS](#라우트별-first-load-js) · [Phase 2 진행 결과](#phase-2-진행-결과) · [2026-10 재측정](#2026-10-라우트별-재측정) · [2026-12 재측정](#2026-12-재측정) · [2026-12 의존성 업데이트 뒤](#2026-12-의존성-업데이트-뒤) |
| 페이지가 실제로 얼마나 빨리 뜨는지 확인 | [2026-12 의존성 업데이트 뒤](#2026-12-의존성-업데이트-뒤) · [로딩 화면이 걷히는 시각](#2026-12-로딩-화면이-걷히는-시각) · [재는 방법](#다시-잴-때) |
| "이 정도면 큰 건가?" 판단 | [이 프로젝트에서 "적당한 크기"란](#이-프로젝트에서-적당한-크기란) |
| 다음에 뭘 줄일지 고르기 | [공통 shell 의 구성](#착수-시점-공통-shell-380-kb-의-구성) · [Phase 2 타깃](#phase-2-타깃-gzip-절감-순) |
| 화면이 깨졌는지 검사 | [testing.md](testing.md#e2e-playwright) |

### 이 문서의 수치를 읽는 법

- **모든 크기는 gzip 기준**이다 (= 실제로 네트워크를 타는 양).
  소스맵의 원본 크기는 압축 전이라 8~10배 크게 보이므로 목표·성과에 쓰지 않는다
- **번들 크기의 1 kB 는 1,024바이트다.** 1,000으로 나누면 2.4% 크게 나와, 바뀐 것이 없어도 늘어난 것처럼 보인다
- **"착수 시점" 표는 갱신하지 않는다.** 비교 기준이므로 고정해두고,
  개선 성과는 [Phase 2 진행 결과](#phase-2-진행-결과) 에 누적한다

### 측정 조건

| | |
| --- | --- |
| 측정일 | 2026-07-23 |
| 기준 커밋 | `878560ab` (현재는 master 에 머지됨) |
| 명령 | `npx next build --experimental-analyze` |
| 환경 | Next.js 16.2.11 (Turbopack), Node 23.10.0, darwin |
| gzip 계산 | `firstLoadChunkPaths` 의 각 chunk 를 gzip -9 로 압축해 합산 |

## 번들을 측정할 때 — `npm run analyze` 를 쓰면 안 된다

`package.json` 에 `analyze` 스크립트가 있지만 **이 프로젝트에서는 아무것도 만들어내지 않는다.**
실행해도 조용히 끝나서 "분석이 안 되나 보다" 하고 넘어가기 쉽다.

이유는 이렇다. 그 스크립트는 `@next/bundle-analyzer` 를 쓰는데, 이건 **webpack 플러그인**이다.
그런데 Next 16 부터 `next build` 는 **Turbopack 이 기본**이라 webpack 설정 자체를 타지 않는다.
같은 이유로 `next.config.ts` 의 `webpack:` 훅도 죽어 있다.

→ Turbopack 전용 플래그를 쓴다:

```bash
npx next build --experimental-analyze
# 산출물: .next/diagnostics/route-bundle-stats.json
#         .next/diagnostics/analyze/
```

## 라우트별 First Load JS

`shell 초과분` = 전 라우트 공통 shell(380 kB)을 뺀, 그 라우트만의 비용.

| 라우트 | gzip (kB) | 비압축 (MB) | shell 초과분 (kB) |
| --- | ---: | ---: | ---: |
| /admin/settings | 1578 | 5.10 | 1198 |
| /design-system | 950 | 3.34 | 570 |
| /admin/works/[id]/edit | 824 | 2.86 | 444 |
| /admin/works/new | 823 | 2.86 | 443 |
| /posts/[slug] | 783 | 2.77 | 404 |
| /admin/works/preview | 783 | 2.77 | 404 |
| /admin/posts/preview | 776 | 2.74 | 396 |
| /works/[slug] | 774 | 2.74 | 394 |
| /admin/posts/[id]/edit | 774 | 2.76 | 394 |
| /admin/posts/new | 773 | 2.76 | 393 |
| /profile | 650 | 2.24 | 270 |
| /admin | 550 | 1.80 | 171 |
| /privacy | 537 | 1.84 | 157 |
| /admin/posts/series/[id]/edit | 537 | 1.80 | 157 |
| /admin/posts/series/new | 536 | 1.80 | 157 |
| /admin/login | 524 | 1.69 | 144 |
| /admin/posts | 499 | 1.67 | 120 |
| /admin/works | 496 | 1.65 | 116 |
| /admin/notifications | 479 | 1.60 | 99 |
| /admin/comments | 476 | 1.59 | 96 |
| /admin/reports | 466 | 1.55 | 87 |
| /posts | 463 | 1.48 | 83 |
| /posts/history | 463 | 1.48 | 83 |
| /posts/tags/[tag] | 438 | 1.39 | 58 |
| /about | 429 | 1.34 | 49 |
| /works | 406 | 1.28 | 26 |
| /posts/series | 398 | 1.26 | 18 |
| /posts/tags | 398 | 1.26 | 18 |
| /posts/categories | 393 | 1.24 | 14 |
| / | 386 | 1.21 | 6 |
| /admin/denied | 381 | 1.20 | 1 |
| /_not-found | 380 | 1.20 | 0 |

### 이 프로젝트에서 "적당한 크기"란

흔히 인용되는 **"First Load JS 100~200 kB"** 기준을 이 프로젝트에 그대로 대면 안 된다.
그 수치는 React·프레임워크를 **포함한 총량**이고 대개 Next 13~15 시절 기준인데,
**Next 16 + React 19 는 바닥 자체가 160.7 kB 다** (아래 참고). 빈 프로젝트를 새로 만들어도
여기서 시작하므로, 100~200 kB 는 도달할 수 없는 목표다.

**앱 코드(= 총량 − 프레임워크 바닥)를 기준으로 판단한다.**

| | 값 |
| --- | ---: |
| 프레임워크 바닥 (React + Next, 손댈 수 없음) | 160.7 kB |
| 착수 시점 shell | 380.0 kB → 앱 코드 **219 kB** |
| 최저 라우트(`/_not-found`)조차 | 380 kB |

즉 문제는 "380 이 크다"가 아니라 **모든 페이지가 앱 코드 219 kB 를 무조건 받는다**는 것이다.

## 착수 시점 공통 shell 380 kB 의 구성

> 아래는 **착수 시점(380 kB) 기준**이다. 현재 값은 318 kB —
> 어떻게 줄었는지는 [Phase 2 진행 결과](#phase-2-진행-결과) 참조.

전 32개 라우트에 예외 없이 로드되는 20개 chunk.

> **원본 크기와 gzip 을 혼동하지 말 것.** 소스맵 `sourcesContent` 기준 원본 크기는 압축 전이라
> 실제 전송량보다 8~10배 크게 보인다. **개선 효과는 gzip 열로 판단한다.**
> (gzip 열 = chunk 의 실측 gzip 크기를 그 chunk 안 모듈의 원본 비중대로 배분한 추정치)

| gzip | 비중 | 원본 | 모듈 | 메모 |
| ---: | ---: | ---: | --- | --- |
| 160 kB | 42.2% | 1753 kB | `next` | 프레임워크. 대상 아님 |
| **43 kB** | 11.3% | 368 kB | `gsap` | **단독 chunk.** home/about/works/profile 전용인데 전 라우트 로드 |
| 39 kB | 10.2% | 397 kB | `motion-dom` | framer-motion 런타임 |
| 26 kB | 6.7% | 80 kB | `src/config/site.config.ts` | 설정 파일이 클라이언트 번들에 통째로 |
| 24 kB | 6.4% | 63 kB | `src/locales/en.json` | |
| 19 kB | 5.0% | 50 kB | `src/locales/ko.json` | **두 언어 동시 로드** |
| 16 kB | 4.3% | 154 kB | `framer-motion` | |
| 12 kB | 3.1% | 80 kB | `src/components/layout` | Navigation 등 |
| 9 kB | 2.3% | 128 kB | `tailwind-merge` | CSS Modules 기반인데 전 라우트 로드 |
| 4 kB | 1.1% | 30 kB | `@swc/helpers` | |
| 4 kB | 1.0% | 26 kB | `src/components/ui` | |

### Phase 2 타깃 (gzip 절감 순)

| 순위 | 타깃 | 절감 상한 | 난이도 |
| --- | --- | ---: | --- |
| 1 | **gsap 격리** | 43 kB | 낮음 — 단독 chunk 라 깔끔히 분리됨 |
| 2 | **framer-motion + motion-dom** | 55 kB | 높음 — 페이지 전환·홈 애니메이션에 광범위하게 쓰임 |
| 3 | **locales 언어별 분리** | ~20 kB | 중간 — 두 언어 중 하나만 로드 |
| 4 | **site.config.ts 경계** | 26 kB | 중간 — 서버 전용 필드가 클라이언트로 새는지 확인 |
| 5 | **tailwind-merge** | 9 kB | 낮음 — 실사용처 확인 후 `clsx` 대체 검토 |

#### `next` 160.7 kB 의 정체 — 여기가 바닥이다

| 내용 | gzip |
| --- | ---: |
| `next/compiled/react-dom` (React 19) | 62.9 kB |
| `next/compiled/react` | 7.2 kB |
| Next 클라이언트 런타임 (라우터 · RSC · 하이드레이션) | ~90.6 kB |
| **합계** | **160.7 kB** |

페이지를 하나도 안 만들어도 깔리는 값이다. **줄일 수 있는 대상이 아니다.**

#### 목표 — 220~250 kB

앱 코드에서 gsap(42.9)과 framer-motion 계열(54.9)이 **97.8 kB, 62%** 를 차지한다.
둘 다 전 라우트에 필요하지 않으므로 격리하면:

```
380 kB  착수 시점
−62     Phase 2 완료분 (tailwind-merge · site.config · admin 번역)
─────
318 kB  현재
−43     gsap 격리
−55     framer-motion 격리
─────
220 kB  ← 현실적 하한 (그중 160.7 이 프레임워크, 앱 코드 59 kB)
```

앱 코드 59 kB 는 이 규모 사이트에서 건강한 수준이다.
여유를 두어 **목표는 220~250 kB** 로 잡는다.

### 그 외 확인된 낭비

- **소스맵 90 MB vs JS 25 MB** — `productionBrowserSourceMaps: true`.
  배포 산출물이 3.6배가 되고, 프로덕션 소스가 그대로 노출된다. Phase 2에서 재검토
- `next.config.ts` 의 `optimizePackageImports` 에 **미사용 `@tiptap/*` 12개** 잔재 (의존성에 없음)
- `next.config.ts` 의 `webpack:` 훅 — Turbopack 빌드에서 무시됨 (`.md` asset/source 룰이 죽어 있음)

## Phase 2 진행 결과

> 위 baseline 표는 **착수 시점 기준선이므로 갱신하지 않는다.** 성과는 여기에 누적한다.

| 단계 | 공통 shell | 앱 코드 (shell − 160.7) | 변화 |
| --- | ---: | ---: | ---: |
| 기준선 | 380.0 kB | 219.3 kB | — |
| tailwind-merge 제거 | 371.1 kB | 210.4 kB | −8.9 |
| SiteConfigProvider 기본값 제거 | 345.5 kB | 184.8 kB | −25.6 |
| admin 번역 지연 로드 | **318.0 kB** | **157.3 kB** | −27.5 |

**누적 −62.0 kB.** shell 기준 −16.3% 지만, **판단 기준인 앱 코드로는 −28.3%** 다
(219.3 → 157.3). 32개 라우트 전부에 적용되고 라우트 평균 −53.5 kB.

| 라우트 | 전 | 후 | Δ |
| --- | ---: | ---: | ---: |
| /admin/settings | 1578 | 1542 | −36 |
| /design-system | 950 | 889 | −61 |
| /posts/[slug] | 783 | 747 | −36 |
| /works/[slug] | 774 | 712 | −62 |
| /profile | 650 | 614 | −36 |
| /privacy | 537 | 501 | −36 |
| /posts | 463 | 427 | −36 |
| /about | 429 | 367 | −62 |
| /works | 406 | 344 | −62 |
| / | 386 | 324 | −62 |
| /_not-found | 380 | 318 | −62 |

−36 kB 그룹과 −62 kB 그룹으로 갈리는 이유: `/posts`·`/profile`·`/privacy`·`/posts/[slug]` 는
`useCategories.ts` / `data/privacy.ts` / `data/profile.ts` 가 `site.config` 를 직접 import 해
라우트 번들에 따로 싣기 때문이다. 이들에서 필요한 값만 추리는 건 남은 작업.

### 세 건 모두 "쓰지 않는 것을 전 라우트가 받고 있던" 문제였다

- `cn()` 의 `twMerge` — CSS Modules 프로젝트라 병합할 Tailwind 클래스가 없었다
- `SiteConfigProvider` 의 context **기본값** — Provider 가 `<body>` 전체를 감싸 한 번도 안 쓰였다
- `admin.*` 번역 — 사전의 66%인데 방문자는 쓰지 않는다

기능을 줄인 게 아니라 **죽은 비용을 걷어낸 것**이라 당시의 시각 회귀 스냅샷 40장이 전부 그대로 통과했다.

### 검증에서 배운 것

`/design-system` 이 `PeriodPicker` 를 전시하는데 그 컴포넌트가 라벨을 `admin.settings.profile.*`
키로 읽는다. admin 사전을 지연 로드로 돌리자 이 페이지에서 번역 키가 노출될 상황이었는데,
**`/design-system` 은 당시 시각 회귀에서 제외한 페이지라 자동으로 잡히지 않았다.**
`grep` 으로 admin 키 사용처를 훑다가 발견했다.

→ 이후 번역·설정처럼 **전역 사전을 건드리는 변경은 자동 테스트만 믿지 말고**
아래처럼 키 누출을 직접 확인한다.

```js
// 각 라우트에서 실행 — 번역 누락 시 getNestedValue 가 키를 그대로 반환한다
document.body.innerText.match(/\b(admin|editor)\.[a-zA-Z0-9_.]+/g)
```

## 2026-10 라우트별 재측정

| | |
| --- | --- |
| 측정일 | 2026-10-24 |
| 기준 커밋 | `50e6fcab` (master, #1584 머지 직후) |
| 명령 | `npx next build --experimental-analyze` — gzip 계산은 위와 같다 |
| 환경 | Next.js 16.4.2 (Turbopack), Node 26.12.0, darwin |

공통 shell 은 **350 kB** 다(Phase 2 끝 318 kB 에서 늘었다 — 아래 '남은 것'). 라우트마다 그 라우트만의 묶음에서
큰 것을 소스맵으로 나눠 보니, 대부분이 **상수 하나 · 함수 하나를 가져오려고 큰 모듈을 통째로 import** 한 것이었다.

| 라우트 | 원인 | 고친 방법 |
| --- | --- | --- |
| `/about` | `SceneApi` 가 `ACCESS_LEVELS` 를 `lib/about/apiMap` 에서 가져왔는데 그 파일이 `typescript`(파서) 를 import — **컴파일러 1 MB** | 상수 · 타입을 `apiMapShape.ts` 로 |
| `/works` | 원통 배치가 각도 상수를 `cylinder/scene.ts` 에서 가져왔는데 그 파일이 `three` 를 import(3D 캔버스는 이미 따로 받는데도) | three 를 쓰는 곡면 지오메트리만 `curvedPlane.ts` 로 |
| `/profile` | 마스코트 캔버스(`three` · `@react-three/fiber`)를 바로 import / `PINNED_REPO_LIMIT` 하나 때문에 서버 전용 `githubShowcase`(Supabase 관리자 · 비밀값)가 번들에 / GitHub 로고 하나에 `react-icons/si` | 캔버스는 `FloatingCanvas` 로 떼어 `ssr: false` · 상수는 `githubRepoKey.ts` · 로고는 `GithubIcon` |
| 글 상세 · TIL | `headingUtils` 가 `slugify` 를 `MarkdownRenderer` 에서 가져와 richtext 글에도 `marked` · `katex` 가 실렸다 | `slugify` 를 `headingUtils` 로, `MarkdownRenderer` 는 markdown 글일 때만(dynamic) |
| 글 상세 · `/privacy` · 작업물 상세 | `DetailLayout` 이 `EmojiIcon` 을 `EmojiPicker` 묶음(index)에서 가져와 이모지 사전(`@emoji-mart/data`)까지 / 댓글 툴바가 고르기 창을 바로 import | `EmojiIcon` 파일에서 직접 · 고르기 창은 처음 열 때 |
| `/admin/settings` · `/admin/login` | 서비스 탭이 `lib/ai/models`(서버) 에서 기본값을 / 로그인이 `react-icons/si` | `modelDefaults.ts` · `GithubIcon` |
| 모든 페이지(공통 shell) | `LenisProvider` 가 부드러운 스크롤을 gsap ticker 로 돌리고 ScrollTrigger 를 맞추느라 gsap(43 kB)을 import. `scrollerProxy(document.body)` 는 아무 트리거도 `scroller` 를 지정하지 않아 쓰이지 않았다 | Lenis 는 `requestAnimationFrame` 으로, ScrollTrigger 동기화는 쓰는 화면(홈 · 작업물)에서 `hooks/useScrollTriggerLenis` 로 |

공통 shell **350 → 307 kB**(−43). 아래는 라우트 전체(shell 포함).

| 라우트 | 전 (kB) | 후 (kB) | Δ |
| --- | ---: | ---: | ---: |
| /about | 1594 | 590 | −1004 |
| /profile | 776 | 397 | −379 |
| /posts/[slug] | 700 | 397 | −303 |
| /admin/posts/preview | 665 | 362 | −304 |
| /privacy | 533 | 350 | −184 |
| /works/[slug] | 521 | 338 | −183 |
| /posts/til | 516 | 352 | −164 |
| /admin/login | 485 | 378 | −106 |
| /works | 475 | 378 | −97 |
| 그 밖의 모든 라우트 | | | −43 (shell) |

### 실제 로딩(느린 4G · CPU 4배 느리게, 3회 중앙값)

Lighthouse 와 같은 조건(RTT 150ms · 1.6 Mbps · CPU ×4)을 Playwright Chromium 에 걸어 `next start` 두 벌(master / 이 작업)을 비교했다.

| 라우트 | LCP 전 → 후 | TBT 전 → 후 | 받은 JS 전 → 후 |
| --- | --- | --- | --- |
| / | 5.4s → **1.5s** | 1438 → 1145ms | 1074 → 1274 kB |
| /works | 5.1s → **3.2s** | 410 → 445ms | 1303 → 1267 kB |
| /works/hyeoniverse | 8.3s → **1.5s** | 15 → 12ms | 940 → 882 kB |
| 글 상세 | 9.3s → **2.8s** | 848 → 816ms | 1964 → 1733 kB |
| /about | 12.3s → **4.3s** | 291 → 92ms | 2457 → 1046 kB |
| /privacy | 6.2s → **1.6s** | 63 → 45ms | 1269 → 998 kB |
| /profile | 8.9s → 7.0s | 520 → 735ms | 1109 → 1224 kB |
| /posts | 9.8s → 9.6s | 187 → 254ms | 936 → 713 kB |

**LCP 가 늦던 가장 큰 이유는 JS 가 아니라 로딩 화면의 워드마크였다.** 이미지 워드마크는 비율을 CSS 로 낼 수 없다며 자바스크립트가 잴 때까지
숨겼고(`visibility: hidden`), 그다음 framer 가 투명에서 나타나게 했다. 그래서 하이드레이션이 끝나야 LCP 가 찍혔다.
기본 워드마크는 비율(1861 × 266)을 알므로 글자 로고처럼 서버 HTML 부터 CSS(`.logoCssLoadingImage`)로 한가운데에 키워 두고,
등장도 CSS 로 흐릿함에서 선명해지게 했다(투명에서 시작하지 않는다). 그림은 `loading="eager"` · `fetchPriority="high"` 로 받는다 —
기본(lazy)이면 작업물 상세의 첫 장면 그림들에 밀려 5초 넘게 걸렸다. 업로드 로고는 비율을 몰라 예전처럼 잰 뒤에 보인다.
`/privacy` 는 본문이 framer 로 투명에서 나타나 하이드레이션을 기다렸다 — 머리글은 CSS 애니메이션으로, 섹션은 첫 화면 아래 것만 숨겼다가 보이게 바꿨다.

- 홈의 받은 JS 가 늘어 보이는 건 측정 창(로드 + 6초) 안에 다음 화면 미리 받기가 더 들어오기 때문이다(첫 로드 묶음은 −43 kB).
- `/profile` 의 TBT · 받은 JS 는 마스코트 캔버스를 늦게 받으며 측정 창 안에 들어온 몫이다. LCP 는 "about me" 워터마크인데,
  헤드라인 웹폰트가 바뀌어 다시 그려지는 시각(약 7초)이 잡힌다 — 이 페이지는 폰트 파일을 25개 넘게 받는다.
- `/posts` 는 배너 슬라이드가 자동으로 넘어가며 다음 그림이 새 LCP 로 잡혀 측정마다 2.8 ~ 9.6초로 흔들린다.

### 메인 스레드 막힘(TBT) — 보이지 않는 것을 로드 직후에 그리던 두 곳

CPU 프로파일(Chrome DevTools Protocol `Profiler`, 같은 조건)을 소스맵으로 원래 파일까지 짚어 보니, 긴 작업의 대부분이
**아직 화면에 없는 것**을 로드 직후에 그리는 일이었다.

| 라우트 | 원인 | 고친 방법 |
| --- | --- | --- |
| 홈 | 맨 아래 CTA 의 커피 3D(`CoffeeCanvas`)가 페이지를 열자마자 마운트돼 셰이더를 컴파일 — 긴 작업 하나가 1.2초 | CTA 가 한 화면 앞까지 다가오면 띄운다(`useNearViewport`, rootMargin 100%) |
| 글 상세 | 본문의 mermaid 다이어그램을 로드 직후 한꺼번에 그림 — mermaid · elkjs 가 약 1초. 다이어그램이 화면 밖이어도 묶음(약 700 kB)을 받았다 | 코드 블록이 화면 위아래 600px 안에 오면 그린다(`readerExtras/islands` 의 `whenNear`). 그 전까지는 코드 블록이 보인다 |

| 라우트 | TBT 전 → 후 (5회 중앙값) | 측정 창 안에 받은 JS |
| --- | --- | --- |
| 홈 | 1193 → 81 ~ 327ms | 1274 → 1238 kB |
| 글 상세(다이어그램 4개) | 806 → 136ms | 1733 → 1033 kB |
| 글 상세(다른 글) | 519 → 139ms | 1698 → 1033 kB |

`/works` 는 원통 무대 루프(`useCylinderStage`)가 원통이 멈춰 있어도 매 프레임 모든 판의 스타일을 다시 쓰고 판 높이(`offsetHeight`)를
읽어, 다른 연출이 흐트러 놓은 레이아웃을 그때마다 강제로 다시 계산했다(같은 조건에서 JS 1.3초). 값이 바뀔 때만 쓰고 높이는
`ResizeObserver` 로 받아 두게 바꿔 JS 는 0.19초가 됐지만, TBT 는 520 → 458ms 로 조금만 줄었다. 남은 몫은 원통 3D 의 첫 렌더다.

**헤드리스 측정의 한계** — Playwright 의 Chromium 은 WebGL 을 GPU 가 아니라 CPU(SwiftShader)로 그린다. 그래서 3D 가 있는 화면(`/works` ·
`/profile` 의 원통 · 마스코트)의 TBT 는 실제 기기보다 크게 잡힌다. 스로틀 없이 멈춰 있는 원통을 3초 재면 레이아웃 3ms · 스타일 100ms 안팎이다.
`/profile` LCP 는 #1585 의 워드마크 수정 뒤 2.1초다(그 전 측정의 7초는 워드마크가 늦게 오던 몫). 폰트 26개는 대부분 한글 글자 범위별로
필요할 때만 받는 Pretendard · 나눔명조 조각이다.

남은 긴 작업은 목차(`TOC`)가 매 프레임 제목 위치를 읽으며 앞당기는 문서 레이아웃(~150ms)과 네비 밑줄 위치 재기(~100ms)다.
둘 다 어차피 해야 하는 레이아웃을 일찍 하는 몫이라 줄여도 절감이 작다. 푸터 밑줄을 화면 근처에서만 재게 바꿔 봤지만 측정상 차이가 없어 되돌렸다.

### 다시 새지 않게

`src/__tests__/clientImportBoundary.test.ts` — `"use client"` 파일에서 값 import 를 따라가다 `typescript` 나 서버 전용
모듈(`lib/supabase/admin` · `lib/getSecret`)에 닿으면 실패한다. 위 원인 중 세 건(apiMap · githubShowcase · ai/models)을 잡는다.

### 남은 것

- 공통 shell 의 `culori`(15 kB) — 테마 색 계산(`themeColors` · `BarColorSync`)
- `/about` 의 화면 코드(`src/app/about/_components` 107 kB) · 생성 데이터(44 kB) — 장면별로 나눠 받을 수 있다
- `/profile` 의 폰트 — 첫 화면에 쓰지 않는 폰트까지 받는다
- 관리자 편집기(820 kB 안팎)

## 2026-12 재측정

| | |
| --- | --- |
| 측정일 | 2026-12-30 |
| 기준 커밋 | `4d77e8a08` (master, #1610 머지 직후) |
| 번들 | `npx next build --experimental-analyze`, gzip 계산은 위와 같다 |
| 로딩 | `next start` 를 Playwright 헤드리스 Chromium 156 으로 연다. RTT 150ms · 1.6 Mbps · CPU ×4, 화면 1440×900, 페이지마다 새 컨텍스트로 3회 재고 중앙값을 쓴다 |
| 환경 | Next.js 16.4.6 (Turbopack), Node 26.12.0, Apple M4 Pro |

공통 shell 은 **310 kB** 로 10월(307 kB)보다 2.6 kB 늘었다. 원인은 아래 'shell 이 늘어난 원인'에 적는다.

First Load JS 는 shell 을 포함한 gzip 크기다.

| 라우트 | First Load JS (10월 → 12월) | LCP | TBT (3회) | CLS |
| --- | ---: | ---: | ---: | ---: |
| / | 360 kB | 1.6s | 133ms (169 / 106 / 133) | 0 |
| /works | 378 → 381 kB | 1.6s | 551ms (559 / 467 / 551) | 0 |
| /works/hyeoniverse | 338 → 340 kB | 1.6s | 16ms (16 / 7 / 19) | 0.007 |
| /posts/path-prefix-match-blog-slug | 397 → 402 kB | 2.4s | 191ms (174 / 191 / 342) | 0.016 |
| /about | 590 → 593 kB | 1.9s | 139ms (125 / 139 / 141) | 0.067 |
| /privacy | 350 → 354 kB | 1.6s | 58ms (44 / 58 / 74) | 0 |
| /profile | 397 → 399 kB | 2.2s | 854ms (790 / 854 / 925) | 0 |
| /posts | 393 kB | 2.2s | 289ms (251 / 304 / 289) | 0 |

10월 표에 값이 없는 라우트는 12월 값만 적었다. 관리자 화면은 글 편집기 826 kB, 작업물 편집기 793 kB, 설정 521 kB 다.

### shell 이 늘어난 원인

| 커밋 | 공통 shell | 늘어난 양 | 원인 |
| --- | ---: | ---: | --- |
| `926c79975` (10월, #1585) | 307.2 kB | | |
| `4d77e8a08` (12월 재측정) | 309.8 kB | +2.6 | `framer-motion` 14.3 → 14.14. 대부분 내부 패키지 `motion-dom` 이 커진 몫이다 |
| `60e56fda9` (#1622 머지 뒤) | 312.1 kB | +2.3 | Next.js 16.4.6 → 16.5.3 |

앞의 것은 커밋마다 빌드해 shell 묶음을 소스맵으로 나눠 확인했다. 뒤의 것은 `60e56fda9` 에서 Next.js 만 16.4.6 으로 되돌려 빌드하니 309.8 kB 로 돌아갔다.
늘어난 몫이 대부분 라이브러리 업데이트에서 왔으므로 앱 코드에서 고칠 것은 없다. shell 을 더 줄이려면 [Phase 2 타깃](#phase-2-타깃-gzip-절감-순)에 남은 `framer-motion` 분리를 먼저 본다.

### 수치를 볼 때 주의할 점

- `/privacy` 를 뺀 모든 페이지에서 LCP 요소가 로딩 화면의 워드마크였다. 본문이 보이는 시각은 이 LCP 보다 늦을 수 있다.
- `/works` 와 `/profile` 의 TBT 에는 WebGL 을 CPU 로 그리는 비용이 섞여 있다(위 '헤드리스 측정의 한계').
- 10월 로딩 측정은 화면 크기와 글 주소를 남기지 않았다. 10월 값과의 작은 차이는 회귀로 보지 않는다.

### 다시 잴 때

- 페이지를 한 번에 하나씩 연다. 여러 개를 같이 열면 CPU 를 나눠 써서 TBT 가 커진다.
- 로컬 빌드도 `/api/page-views` 로 방문을 기록한다. CDP `Network.setBlockedURLs` 로 이 주소와 `/auto-translate` 를 막고, `navigator.sendBeacon` 도 빈 함수로 바꾼다.
- 직전 측정과 같은 Chromium 버전으로 연다. Playwright 를 올리면 브라우저도 바뀌는데, 같은 빌드라도 156 과 161 의 TBT 가 두 배까지 차이 난다.
- `next build` 를 직접 부르면 `prebuild` 가 돌지 않아 새 worktree 에는 `public/content/` 가 없다. 그림이 404 라 로드가 짧게 나오므로 `npx tsx scripts/sync-content-assets.ts` 를 먼저 돌린다.
- TBT 는 FCP 뒤부터 로드가 끝나고 6초가 지날 때까지, 50ms 를 넘긴 긴 작업의 초과분을 더한 값이다.

## 2026-12 의존성 업데이트 뒤

위 재측정 뒤에 Next.js 16.5.3(#1622), `framer-motion` 15(#1628), `mermaid` 13(#1627)이 들어와 다시 쟀다.

| | |
| --- | --- |
| 측정일 | 2026-12-30 |
| 기준 커밋 | `ec71a7ae7` (master, #1633 머지 직후) |
| 환경 | Next.js 16.5.3 (Turbopack), `framer-motion` 15.0.3, `mermaid` 13.0.0. 나머지 조건은 위 재측정과 같다 |

공통 shell 은 310 → **318 kB** 로 늘었다. LCP 는 거의 그대로고, TBT 는 `/works` 만 551ms 에서 118ms 로 크게 줄었다.

| 라우트 | First Load JS | LCP | TBT (3회) | CLS | TBT, Chromium 161 |
| --- | ---: | ---: | ---: | ---: | ---: |
| / | 360 → 367 kB | 1.6s | 133 → 145ms (206 / 145 / 112) | 0 | 59ms |
| /works | 381 → 389 kB | 1.6s | 551 → 118ms (118 / 129 / 110) | 0 | 61ms |
| /works/hyeoniverse | 340 → 348 kB | 1.6s | 16 → 16ms (23 / 16 / 7) | 0.007 | 0ms |
| /posts/path-prefix-match-blog-slug | 402 → 409 kB | 2.4s | 191 → 121ms (139 / 121 / 118) | 0.016 | 141ms |
| /about | 593 → 601 kB | 1.8s | 139 → 133ms (133 / 134 / 108) | 0.049 | 78ms |
| /privacy | 354 → 362 kB | 1.7s | 58 → 57ms (43 / 59 / 57) | 0 | 35ms |
| /profile | 399 → 407 kB | 2.1s | 854 → 830ms (830 / 909 / 708) | 0 | 648ms |
| /posts | 393 → 401 kB | 2.1s | 289 → 270ms (293 / 270 / 258) | 0 | 187ms |

LCP · TBT · CLS 는 위 재측정과 같은 Chromium 156 으로 잰 값이다. 마지막 열은 지금 Playwright 가 쓰는 161 로 같은 빌드를 잰 것으로, 다음에 161 로 잴 때 비교할 기준이다. 대부분 더 낮은데 사이트가 빨라진 것이 아니라 브라우저가 달라서다.

관리자 화면은 글 편집기 840 kB, 작업물 편집기 801 kB, 설정 531 kB 다.

### 무엇이 바뀌었나

- **shell +7.8 kB**: 2.3 kB 는 Next.js 16.5.3 이고(위 'shell 이 늘어난 원인'), 나머지 5.5 kB 는 `framer-motion` 15 다. `60e56fda9` 에서 `framer-motion` 만 15.0.3 으로 올려 빌드하니 312.1 kB 가 317.6 kB 가 됐다.
- **`/works` TBT**: 12월 기준 커밋을 다시 빌드해 번갈아 재도 444~634ms 와 105~138ms 로 갈렸다. `60e56fda9` 에서 이미 129~205ms 라 `framer-motion` 15 이전에 들어온 변경이 줄인 것이다. 로드가 끝나기 전에 받던 200 kB 짜리 스크립트 하나도 그때부터 보이지 않는다. 패키지 40개를 함께 올린 #1622 에 Next.js 16.5.3 이 들어 있지만, 어느 패키지 덕분인지는 나눠 보지 않았다.
- **`/about` CLS 0.067 → 0.049**: 위 재측정은 `public/content/` 없이 쟀으므로 그림이 빠진 영향일 수 있다. 개선으로 보지 않는다.

## 2026-12 로딩 화면이 걷히는 시각

`/profile` 과 `/works` 의 로딩 화면은 3D 장면이 준비될 때까지 기다린다. 그런데 그동안 내비게이션 링크가 다른 페이지를 미리 받고(약 500 kB) 문의 서랍 · 커서 같은 부품도 내려받아(약 150 kB), 느린 망에서는 3D 코드가 회선을 나눠 쓰고 있었다. `/profile` 은 243 kB 짜리 three 청크 하나를 받는 데 4.1초가 걸렸다.

이 둘을 로딩 화면이 걷힌 뒤에 받도록 미뤘다(`useCoverLifted`). 방문 집계와 커스텀 폰트는 그대로 먼저 올린다.

| 라우트 | 느린 망, 전 → 후 | 중간 망, 전 → 후 |
| --- | ---: | ---: |
| /profile | 12.8~13.1 → 10.5~10.7s | 3.2 → 3.1~3.2s |
| /works | 11.6~11.8 → 8.8~8.9s | 2.7~3.0 → 2.6~2.7s |
| /about | 9.1 → 9.1s | 2.9 → 3.0s |
| / | 7.3 → 7.3s | 2.7 → 2.7s |

페이지를 열고 로딩 화면이 마지막으로 보인 시각이다. 기준 커밋은 `4bdddbd0e`, 브라우저는 Chromium 156 이다. 느린 망은 왕복 150ms · 1.6Mbps · CPU 4배 느리게, 중간 망은 60ms · 10Mbps · 2배 느리게 잡았다. `/profile` 과 `/works` 의 느린 망은 전후 각각 3회 이상, `/about` 과 `/` 는 한 번씩 쟀다.

TBT 는 줄지 않았다. `/profile` 은 전 812 · 996ms, 후 880 · 906ms 다. WebGL 을 끄면 404~423ms 로 떨어져 절반쯤은 마스코트를 처음 그리는 비용으로 보인다. 헤드리스 브라우저는 GPU 없이 그리므로 실제 기기에서는 이보다 작을 수 있다.

## 화면 안전망

번들 측정과 함께 쓰던 픽셀 단위 시각 회귀 테스트는 없앴다. '변경 OK · 깨짐만 방지' 방침과 맞지 않았고, 스냅샷을 갱신하지 않아 기준이 낡았다. 지금은 픽셀 비교 없이 로드 · 런타임 에러 · 에러 바운더리 · 빈 화면만 보는 스모크 e2e 를 쓴다. 대상 라우트와 실행 방법은 [testing.md](testing.md#e2e-playwright) 에 있다.

알려진 결함 하나가 스모크의 허용 목록에 있다. `/profile` 은 가끔 hydration mismatch(`Hydration failed because the server rendered text didn't match the client`)를 낸다. 원인은 아직 특정하지 못했다. `e2e/routes.ts` 의 `knownPageErrors` 로 걸러 두었고, 고치면 그 항목을 지운다.

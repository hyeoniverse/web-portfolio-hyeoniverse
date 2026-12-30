@AGENTS.md

# 스킬 · 플러그인 사용

아래 상황이면 사용자가 이름을 말하지 않아도 **작업을 시작하기 전에** Skill 도구로 부른다.

- 상황에 가장 가까운 것 하나를 먼저 고른다. 다른 상황이 함께 걸릴 때만 더 부른다.
- 같은 일을 하는 스킬이 여럿이면 표에 적힌 것을 쓴다. 나머지는 사용자가 이름을 말할 때만 부른다.
- 스킬 목록에 없는 것은 건너뛰고 작업을 계속한다.
- 글자 하나, 값 하나를 바꾸는 수정과 단순한 질문에는 부르지 않는다. `superpowers:using-superpowers` 가 "1% 라도 해당하면 부르라"고 해도 이 문서를 따른다.
- 검토 스킬이 범위 밖의 문제를 찾으면 고치지 말고 알린다.

## 이 저장소의 규칙이 먼저다

스킬의 지시가 아래와 다르면 아래를 따른다.

- 스타일: `docs/design-system.md`, 토큰 값은 `docs/tokens.md`. CSS Modules 와 디자인 토큰만 쓴다. Tailwind 클래스, 새 색 · 간격 값, 새 이징 값을 들여오지 않는다.
- 컴포넌트: `docs/components.md`. 새로 만들기 전에 있는 것을 찾는다. raw `<button>` 대신 `Pressable` · `Button` 을 쓴다.
- 관리자 편집 화면: `docs/editor-ui.md`
- 디자인 시스템 문서는 이미 있다. 스킬이 요구해도 `DESIGN.md` 를 새로 만들지 않고 위 문서를 읽힌다.
- 라이브러리는 사용자에게 묻지 않고 설치하지 않는다. 모션은 이미 있는 `framer-motion` · `gsap` 으로 만든다.
- 커밋 · 푸시 · PR 은 사용자가 시킬 때만 한다. 스킬이 설계 문서나 계획을 커밋하라고 해도 하지 않는다.
- PR 본문은 `.github/pull_request_template.md` 에 맞춘다. 커밋과 PR 에 Claude 표시를 넣지 않는다.

## 만들기 전에

| 상황 | 스킬 |
| --- | --- |
| 요구가 덜 정해진 새 기능 | `superpowers:brainstorming` |
| 여러 단계로 나눠야 하는 구현 | `superpowers:writing-plans` |
| 새 기능의 데이터 모델 · API 를 설계한다 | `engineering:system-design` |
| 라이브러리 · 구조를 고르고 이유를 남긴다 | `engineering:architecture` |

처음 보는 영역을 여러 파일에 걸쳐 따라가야 하면 `feature-dev:code-explorer` 에이전트에 맡긴다.

## 화면을 만들거나 고칠 때

| 상황 | 스킬 |
| --- | --- |
| 새 페이지 · 새 구획의 시각 방향을 잡는다 | `frontend-design` |
| 화면 구조 · 위계 · 폼 · 반응형 배치를 정한다 | `ui-ux-pro-max` |
| 다른 제품은 어떻게 푸는지 찾아본 뒤 정한다 | `ui-research`, Mobbin 이 연결돼 있으면 `mobbin:search` |
| 있는 화면이 어색하다, 정렬이 안 맞는다, 다듬어 달라 | `make-interfaces-feel-better` |
| 애니메이션 · 호버 · 누름 효과를 하나 만든다 | `emil-design-eng` |
| 여러 요소가 함께 움직인다(순차 등장, 화면 전환) | `choreograph` |
| 있는 모션이 끊기거나 느리거나 과하다 | `improve-animations` |
| 끌기 · 쓸어 넘기기 · 시트 · 드로어 | `gestures` |
| 스프링 · 관성 · 반투명 재질을 다룬다 | `apple-design` |
| 모바일에서 어색하다, 터치 화면용으로 만든다 | `mobile-native` |
| 로딩 중에 내용이 밀린다, CLS 를 줄인다 | `fix-layout-shift` |
| 차트 · 통계 화면 | `dataviz` |
| 단추 · 오류 · 빈 화면 · 확인 창의 문구 | `design:ux-copy` |
| 디자인 토큰 · 공용 컴포넌트를 점검한다 | `design:design-system` |
| 효과의 정확한 이름을 모른다 | `animation-vocabulary` |

## 화면 작업을 마치기 전에

UI 를 새로 만들었거나 눈에 띄게 바꿨으면 바뀐 화면만 대상으로 검토한다.

1. Playwright 도구(`browser_*`)로 화면을 띄워 데스크톱과 모바일 너비에서 직접 본다. 관리자 화면처럼 로그인이 필요해 볼 수 없으면 못 봤다고 말한다.
2. `web-design-guidelines` 로 바뀐 코드의 간격 · 글자 · 위계 · 상태를 본다.
3. 누르거나 입력하는 것, 색, 제목 구조가 바뀌었으면 `accessibility` 로 대비 · 키보드 · 시맨틱을 본다.
4. DB 나 사용자가 넣은 값을 그리는 화면이면 `break-ui` 로 긴 글 · 빈 값 · 큰 수를 넣어 본다. 이때 쓴 토글과 가짜 데이터는 커밋하지 않는다.

사용자가 화면 전체를 평가해 달라고 하면 `ui-design-review:ui-review` 를 부르고, 고칠 항목을 고르면 `ui-design-review:ui-polish` 로 고친다. 스크린샷이나 Figma 시안에 의견만 줄 때는 `design:design-critique` 를 쓴다.

## 코드를 고치고 검토할 때

| 상황 | 스킬 |
| --- | --- |
| 원인을 모르는 오류 · 가끔 나는 문제 · 테스트 실패 | `superpowers:systematic-debugging` |
| `src/lib` 같은 순수 로직을 만들거나 그 버그를 고친다 | `superpowers:test-driven-development` |
| 무엇을 어떻게 테스트할지 정한다 | `engineering:testing-strategy` |
| 동작은 그대로 두고 코드를 정리한다 | `simplify` |
| 여러 파일에 걸친 변경을 PR 로 올리기 전 | `code-review` |
| 인증 · 권한 · RLS · 업로드 · 공개 API 를 바꿨다 | `security-review` |
| 끝났다고 말하기 전 | `superpowers:verification-before-completion` |
| 리뷰 의견을 받아 반영한다 | `superpowers:receiving-code-review` |
| 정리할 기술 부채를 찾고 순서를 정한다 | `engineering:tech-debt` |
| 마이그레이션 · 환경변수가 걸린 배포, 1.0.0 같은 릴리스 | `engineering:deploy-checklist` |
| 운영 사이트 장애 | `engineering:incident-response` |

`code-review` 로 모자란 부분만 `pr-review-toolkit` 에이전트에 맡긴다. 오류 처리와 대체 동작을 바꿨으면 `silent-failure-hunter`, 테스트가 충분한지 볼 때는 `pr-test-analyzer`, 새 타입을 설계했으면 `type-design-analyzer` 다.

`security-guidance` 플러그인은 수정 · 커밋 · 푸시 뒤에 스스로 보안 검토를 돌려 결과를 알려 온다. 지적이 맞으면 고치고, 틀렸으면 이유를 말한다. 자동 검토가 있어도 위 표의 `security-review` 는 따로 부른다.

## 글을 쓸 때

PR · 커밋 · 문서 · 블로그 글 · 화면 문구처럼 남이 읽을 글은 내기 전에 AI 말투를 걷어 낸다.

- 블로그 글, 새 문서처럼 긴 한국어 글: `humanize-korean:humanize-korean`
- PR 본문, 커밋 메시지, 화면 문구처럼 짧은 글: 스킬 없이 번역투, 과장, 되풀이하는 맺음말을 직접 걷어 낸다
- 이미 있는 글을 고칠지 판단할 때: `humanize-korean:humanize-scan`
- `docs/` 문서를 새로 쓸 때: `engineering:documentation` 으로 짜임을 잡는다

## 그 밖의 도구

| 상황 | 스킬 · 도구 |
| --- | --- |
| 함수 · 타입을 쓰는 곳이나 정의를 찾는다 | `LSP` 도구. 켜진 직후에는 결과가 일부만 나오고 `scripts/` 는 빠지므로, 지우거나 이름을 바꾸기 전에는 `grep` 으로도 확인한다 |
| 라이브러리의 최신 사용법을 확인한다 | `context7` 도구. Next.js 는 `node_modules/next/dist/docs/` 를 먼저 읽는다 |
| Notion 의 글을 찾거나 정리한다 | `Notion:find`, `Notion:knowledge-capture` |
| Claude API · 모델을 쓰는 코드 | `claude-api` |
| PDF 를 읽거나 만든다 / 뷰어로 열어 함께 표시한다 | `anthropic-skills:pdf` / `pdf-viewer:view-pdf` |
| 여러 출처를 조사해 보고서를 쓴다 | `anthropic-skills:deep-research` |
| 맞는 스킬이 없어 새로 찾는다 | `find-skills` |
| 스킬을 직접 만들거나 고친다 | `skill-creator:skill-creator` |

## 사용자가 시킬 때만 쓴다

- `superdesign:superdesign`: 외부 서비스에 로그인해 화면과 코드를 보낸다. 무엇을 보내는지 먼저 알린다.
- `code-review:code-review --comment`: GitHub PR 에 댓글을 남긴다.
- `superpowers:subagent-driven-development`, `pr-review-toolkit:review-pr`, `feature-dev:feature-dev`: 에이전트를 여럿 띄워 사용량이 크다.

## 쓰지 않는다

- `commit-commands:clean_gone`: worktree 를 `--force` 로 지워 커밋하지 않은 작업까지 사라진다. 브랜치는 머지 여부를 확인하고 하나씩 지운다.
- `commit-commands:commit-push-pr`: PR 템플릿을 따르지 않는다.
- `design-skills:design-elevation`: Tailwind 를 전제로 한다.
- `animate-expo`, `write-swift`, `ask-sonner`, `pcbkit`, `text-to-cad`: 이 저장소에 해당 코드가 없다.

## 사용자가 직접 입력해야 하는 것

Claude 가 부를 수 없으니, 도움이 될 상황이면 한 줄로 권한다.

- `/prototype`: 같은 UI 를 여러 안으로 만들어 비교한다
- `/pick-ui-library`: UI 라이브러리를 고른다
- `/learn-taste`: 세션에서 나온 디자인 지적을 규칙으로 남긴다
- `/ask-emil`: Emil 스킬 가운데 무엇을 쓸지 고른다
- `/ship`, `/steward`: PR 을 올리고 머지될 때까지 지켜본다

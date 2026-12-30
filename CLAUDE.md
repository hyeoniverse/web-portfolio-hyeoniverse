@AGENTS.md

# 스킬 사용

아래 상황이면 사용자가 스킬 이름을 말하지 않아도 **작업을 시작하기 전에** Skill 도구로 부른다.

- 상황에 가장 가까운 것 하나를 먼저 고른다. 다른 상황이 함께 걸릴 때만 더 부른다.
- 스킬 목록에 없는 것은 건너뛰고 작업을 계속한다.
- 글자 하나, 값 하나를 바꾸는 수정에는 부르지 않는다.
- 검토 스킬이 범위 밖의 문제를 찾으면 고치지 말고 알린다.

## 이 저장소의 규칙이 먼저다

스킬의 제안이 아래 문서와 다르면 문서를 따른다.

- 스타일: `docs/design-system.md`, 토큰 값은 `docs/tokens.md`. CSS Modules 와 디자인 토큰만 쓴다. Tailwind 클래스, 새 색 · 간격 값, 새 이징 값을 들여오지 않는다.
- 컴포넌트: `docs/components.md`. 새로 만들기 전에 있는 것을 찾는다. raw `<button>` 대신 `Pressable` · `Button` 을 쓴다.
- 관리자 편집 화면: `docs/editor-ui.md`
- 스킬이 권하는 라이브러리는 사용자에게 묻지 않고 설치하지 않는다. 모션은 이미 있는 `framer-motion` · `gsap` 으로 만든다.

## 화면을 만들거나 고칠 때

| 상황 | 스킬 |
| --- | --- |
| 새 페이지 · 새 구획의 시각 방향을 잡는다 | `frontend-design` |
| 화면 구조 · 위계 · 폼 · 차트 · 반응형 배치를 정한다 | `ui-ux-pro-max` |
| 다른 제품은 어떻게 푸는지 찾아본 뒤 정한다 | `ui-research` |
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
| 효과의 정확한 이름을 모른다 | `animation-vocabulary` |

## 화면 작업을 마치기 전에

UI 를 새로 만들었거나 눈에 띄게 바꿨으면 바뀐 파일만 대상으로 검토한다.

1. `web-design-guidelines` 로 간격 · 글자 · 위계 · 상태를 본다.
2. 누르거나 입력하는 것, 색, 제목 구조가 바뀌었으면 `accessibility` 로 대비 · 키보드 · 시맨틱을 본다.
3. DB 나 사용자가 넣은 값을 그리는 화면이면 `break-ui` 로 긴 글 · 빈 값 · 큰 수를 넣어 본다. 이때 쓴 토글과 가짜 데이터는 커밋하지 않는다.

## 그 밖의 작업

| 상황 | 스킬 |
| --- | --- |
| 원인을 모르는 오류 · 가끔 나는 문제 | `engineering:debug` |
| 여러 파일에 걸친 변경을 PR 로 올리기 전 | `code-review` |
| 인증 · 권한 · RLS · 업로드 · 공개 API 를 바꿨다 | `security-review` |
| 동작은 그대로 두고 코드를 정리한다 | `simplify` |
| 무엇을 어떻게 테스트할지 정한다 | `engineering:testing-strategy` |
| 라이브러리 · 구조를 고르고 이유를 남긴다 | `engineering:architecture` |
| 새 기능의 데이터 모델 · API 를 설계한다 | `engineering:system-design` |
| 정리할 기술 부채를 찾고 순서를 정한다 | `engineering:tech-debt` |
| 마이그레이션 · 환경변수가 걸린 배포, 1.0.0 같은 릴리스 | `engineering:deploy-checklist` |
| 운영 사이트 장애 | `engineering:incident-response` |
| `docs/` 문서를 새로 쓴다 | `engineering:documentation` |
| 디자인 토큰 · 공용 컴포넌트를 점검한다 | `design:design-system` |
| 스크린샷 · Figma 시안에 의견을 준다 | `design:design-critique` |
| Claude API · 모델을 쓰는 코드 | `claude-api` |
| PDF 를 읽거나 만든다 / 뷰어로 열어 함께 표시한다 | `anthropic-skills:pdf` / `pdf-viewer:open` |
| 여러 출처를 조사해 보고서를 쓴다 | `anthropic-skills:deep-research` |
| 맞는 스킬이 없어 새로 찾는다 | `find-skills` |

PR · 커밋 · 문서 · 블로그 글 · 화면 문구처럼 남이 읽을 글은 `humanizer` 가 있으면 그것으로 다듬는다. 없으면 번역투, 과장, 되풀이하는 맺음말을 직접 걷어 낸다.

## 사용자가 직접 입력해야 하는 것

Claude 가 부를 수 없으니, 도움이 될 상황이면 한 줄로 권한다.

- `/prototype`: 같은 UI 를 여러 안으로 만들어 비교한다
- `/pick-ui-library`: UI 라이브러리를 고른다
- `/learn-taste`: 세션에서 나온 디자인 지적을 규칙으로 남긴다
- `/ask-emil`: Emil 스킬 가운데 무엇을 쓸지 고른다
- `/ship`, `/steward`: PR 을 올리고 머지될 때까지 지켜본다

## 쓰지 않는 것

이 저장소에는 해당 코드가 없다: `animate-expo`(React Native), `write-swift`(Swift), `ask-sonner`(Sonner, 토스트는 직접 만든 것을 쓴다).

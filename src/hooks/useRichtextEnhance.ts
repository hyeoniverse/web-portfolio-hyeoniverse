import { useEffect, useRef, type RefObject } from "react";
import { useBodyLabels } from "@/components/posts/BodyLabelsContext";
import { attachEmbedResize } from "@/lib/embed";
import { attachImageFallback } from "@/lib/imageFallback";

/** 후처리 적용 표식 — React 가 innerHTML 을 다시 세팅하면 사라져서 재적용 신호가 된다 */
const ENHANCED_FLAG = "data-reader-enhanced";

/**
 * 리더뷰 richtext 후처리 — 글(posts)과 작업물(works) 상세·미리보기가 같이 쓴다.
 *
 * 수식(KaTeX) / 코드 하이라이트(서버 Shiki 가 못 칠한 블록만) / 코드블록 상단 바(복사·줄바꿈) /
 * 인라인 코드 색 스와치·하이라이트 / 특수 블록 island(mermaid·목차·달력 …) / 깨진 그림 대체.
 *
 * 전부 dangerouslySetInnerHTML 로 만든 DOM 위에 얹는 작업이라, React 가 그 DOM 을 다시 세팅하면
 * 통째로 날아간다. 그래서 "한 번 적용"이 아니라 **컨테이너를 계속 소유**한다 — 표식(sentinel)이
 * 사라지면 다시 건다.
 *
 * 라벨은 deps 에 넣지 않는다. 예전 t 는 언어가 확정될 때 identity 가 바뀌었는데, 그때마다 후처리를
 * 다시 돌리면 줄바꿈 단추의 라벨을 새로 만들어 버려, 누른 직후 라벨을 바꾸려던 처리가 떨어져 나간
 * 옛 라벨에 가서 단추가 엉뚱한 상태로 남았다(작업물 상세에서 가끔 보이던 버그). 라벨은 ref 로 최신값을 읽는다.
 * 라벨은 화면 언어 라벨, 번역해 볼 때는 번역 라벨(BodyLabelsContext) — 번역이 걸리거나 풀리면 본문 html 도
 * 같이 바뀌어(같은 응답) 이 효과가 다시 돌며 새 라벨을 읽는다.
 *
 * @param html 컨테이너에 넣은 HTML — 바뀌면 다시 건다
 * @param enabled richtext 일 때만 — 마크다운은 MarkdownRenderer 가 스스로 처리한다
 */
export function useRichtextEnhance(
  ref: RefObject<HTMLElement | null>,
  html: string,
  enabled = true,
) {
  const body = useBodyLabels();
  const bodyRef = useRef(body);
  useEffect(() => { bodyRef.current = body; }, [body]);

  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;

    let cancelled = false;
    let extrasCleanup: (() => void) | undefined;
    let detachFallback: (() => void) | undefined;
    let togglesCleanup: (() => void) | undefined;

    const apply = async () => {
      if (cancelled || !el.isConnected) return;
      const [{ renderMathNodes }, code, { enhanceReaderExtras }, { enhanceToggles }] = await Promise.all([
        import("@/components/posts/renderMathNodes"),
        import("@/components/posts/highlightCodeBlocks"),
        import("@/components/posts/enhanceReaderExtras"),
        import("@/components/posts/enhanceToggles"),
      ]);
      if (cancelled || !el.isConnected) return;
      const { labels: lb, translated } = bodyRef.current;

      /* 수식 오류 문구의 언어 — 이 효과는 언어가 바뀌어도 다시 돌지 않게 되어 있어(위 bodyRef 와 같은 이유) html lang 을 읽는다.
         번역 라벨이 걸렸으면 그 틀로 */
      renderMathNodes(el, document.documentElement.lang === "en" ? "en" : "ko", translated ? lb : undefined);
      // 서버 Shiki 가 칠하지 못한 블록만 Prism 으로 — 칠해진 것(.shiki)은 건드리지 않는다
      code.highlightCodeBlocks(el);
      code.attachCodeWrapToggle(el, {
        wrap: lb.codeWrap,
        scroll: lb.codeScroll,
        wrapTitle: lb.codeWrapTitle,
        scrollTitle: lb.codeScrollTitle,
        copy: lb.codeCopy,
        copied: lb.codeCopied,
      });
      // 인라인 코드 색상값(`#hex`·`rgb()`·`hsl()`) 앞에 색 스와치
      code.applyColorSwatches(el);
      // 인라인 코드도 syntax highlight (명확히 코드로 추론될 때만)
      code.highlightInlineCode(el);
      extrasCleanup?.();
      extrasCleanup = enhanceReaderExtras(el, {
        viewCode: lb.mermaidViewCode,
        hideCode: lb.mermaidHideCode,
        copyCode: lb.codeCopy,
        copied: lb.codeCopied,
        diagram: lb.mermaidDiagram,
        code: lb.mermaidCode,
        split: lb.mermaidSplit,
      }, lb);
      detachFallback?.();
      detachFallback = attachImageFallback(el);
      togglesCleanup?.();
      togglesCleanup = enhanceToggles(el);

      // 재적용 판정용 sentinel — React 가 innerHTML 을 다시 세팅하면 이것도 같이 지워진다.
      if (!el.querySelector(`:scope > [${ENHANCED_FLAG}]`)) {
        const mark = document.createElement("span");
        mark.setAttribute(ENHANCED_FLAG, "");
        mark.hidden = true;
        el.appendChild(mark);
      }
    };

    /* 카드가 먼저 그려지면 높이 메시지를 놓치므로 아래 도구를 불러오기 전에 건다 */
    const detachEmbedResize = attachEmbedResize(el);
    void apply();

    /* 방어 — React 가 이 컨테이너의 innerHTML 을 다시 세팅하면 위 후처리가 전부 사라진다.
       sentinel 이 없어진 걸 신호로 재적용한다.
       island 의 host.replaceWith 는 sentinel 을 안 건드리므로 우리 변경엔 반응하지 않는다(루프 없음). */
    const mo = new MutationObserver(() => {
      if (cancelled) return;
      if (!el.querySelector(`:scope > [${ENHANCED_FLAG}]`)) void apply();
    });
    mo.observe(el, { childList: true });

    return () => {
      cancelled = true;
      mo.disconnect();
      detachEmbedResize();
      extrasCleanup?.();
      detachFallback?.();
      togglesCleanup?.();
    };
  }, [ref, enabled, html]);
}

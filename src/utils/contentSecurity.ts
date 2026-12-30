/**
 * 게시물/작업 콘텐츠 보안 검증
 * - XSS 벡터 탐지: <script>, event handlers, javascript: URL
 * - 위험한 iframe/embed/object 태그 감지 (임베드 · 파일 미리보기가 만드는 iframe 은 통과)
 * - base64 인코딩된 data URI 내 스크립트 감지
 */

const DANGEROUS_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /<script[\s>]/i, label: "<script>" },
  { pattern: /\bon\w+\s*=/i, label: "inline event handler (onclick, onerror, ...)" },
  { pattern: /javascript\s*:/i, label: "javascript: URL" },
  { pattern: /vbscript\s*:/i, label: "vbscript: URL" },
  { pattern: /<object[\s>]/i, label: "<object>" },
  { pattern: /<embed[\s>]/i, label: "<embed>" },
  { pattern: /<form[\s>]/i, label: "<form>" },
  { pattern: /data\s*:\s*text\/html/i, label: "data:text/html URI" },
  { pattern: /expression\s*\(/i, label: "CSS expression()" },
  { pattern: /-moz-binding\s*:/i, label: "CSS -moz-binding" },
  { pattern: /url\s*\(\s*['"]?\s*javascript:/i, label: "CSS url(javascript:)" },
];

export interface ContentSecurityResult {
  safe: boolean;
  warnings: string[];
}

/** 에디터가 만드는 모양의 iframe 만 통과시킨다 — src 는 http(s) 나 사이트 안 주소, srcdoc 없음.
 *  공백은 HTML 이 속성을 나누는 것만 적는다 — \s 는 NBSP 도 공백으로 봐서 브라우저와 다른 src 를 읽는다.
 *  속성을 큰따옴표로 감싼 태그만 읽고 나머지는 위험한 것으로 본다. 엔티티로 가린 주소도 http(s):// · / 로 시작하지 않으니 걸린다 */
function hasUnsafeIframe(content: string): boolean {
  return (content.match(/<iframe\b[^>]*>?/gi) ?? []).some((tag) => {
    if (!/^<iframe([ \t\n\f\r]+[\w-]+(="[^"<>]*")?)*[ \t\n\f\r]*>$/i.test(tag)) return true;
    const src = tag.match(/[ \t\n\f\r]src="([^"]*)"/i)?.[1] ?? "";
    return /[ \t\n\f\r]srcdoc\b/i.test(tag) || !/^(https?:\/\/|\/)/i.test(src);
  });
}

/** 콘텐츠에서 위험한 패턴을 감지 */
export function validateContentSecurity(content: string): ContentSecurityResult {
  const warnings: string[] = [];

  for (const { pattern, label } of DANGEROUS_PATTERNS) {
    if (pattern.test(content)) {
      warnings.push(label);
    }
  }

  if (hasUnsafeIframe(content)) warnings.push("<iframe>");

  return {
    safe: warnings.length === 0,
    warnings,
  };
}

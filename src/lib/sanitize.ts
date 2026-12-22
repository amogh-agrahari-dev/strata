/**
 * Lightweight allowlist HTML sanitizer for rich project documentation pages.
 * Strips script/style/iframe/object/event handlers/javascript: URLs while preserving
 * clean typography, lists, tables, callouts, code blocks, links, and images.
 */
export function sanitizeDocHtml(input: string): string {
  if (!input) return "";
  let clean = input;

  // Remove dangerous container tags and their contents
  clean = clean.replace(/<(script|style|iframe|object|embed|form|textarea|select|button)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  clean = clean.replace(/<(script|style|iframe|object|embed|meta|link|base)\b[^>]*\/?>/gi, "");

  // Remove inline event handlers (onclick=, onerror=, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Neutralize javascript: / vbscript: / data:text/html URIs in href/src
  clean = clean.replace(
    /\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
    '$1=""'
  );

  return clean;
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

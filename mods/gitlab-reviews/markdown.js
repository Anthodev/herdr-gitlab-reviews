// GitLab's Markdown for a TextView that shows raw HTML as text. An image becomes a link: loading it
// would call a server its author chose, and GitLab's own uploads need a browser session.
const PARTS = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)|<!--[\s\S]*?-->|!\[([^\]]*)\]\(\s*([^)\s]+)[^)]*\)(?:\{[^}]*\})?|<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>|<(?:br|\/?(?:details|summary|p|div))\b[^>]*>/gi;

export const previewMarkdown = (text) => String(text ?? "").replace(PARTS, (all, code, alt, src, htmlSrc) => {
  if (code) return code;
  if (src || htmlSrc) return `[🖼 ${alt || "image"}](${src || htmlSrc})`;
  return all.startsWith("<!--") ? "" : "\n\n";
}).trim();

// "/uploads/…" is relative to the project, any other "/…" to the instance.
export function linkUrl(url, mrUrl) {
  if (!url.startsWith("/") || url.startsWith("//")) return url;
  const base = url.startsWith("/uploads/") ? mrUrl.split("/-/")[0] : /^https?:\/\/[^/]+/i.exec(mrUrl)?.[0] ?? "";
  return base + url;
}

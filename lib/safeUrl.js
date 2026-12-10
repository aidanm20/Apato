// Listing links come from users and are rendered as <a href>. Only plain
// http(s) URLs are allowed, so a stored "javascript:" or "data:" link can never
// run script in another viewer's browser (e.g. on a public share page).
export function safeHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

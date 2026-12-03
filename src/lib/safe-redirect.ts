/** Returns a same-origin path, or "/" for anything that could leave the app. */
export function safeRedirect(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 2000) return "/";
  // Backslashes, control characters and whitespace are normalised by browsers into "//host" bypasses.
  if (!raw.startsWith("/") || raw.startsWith("//") || /[\\\u0000-\u001f\u007f\s]/.test(raw)) return "/";
  try {
    const base = "https://app.invalid";
    const u = new URL(raw, base);
    if (u.origin !== base) return "/";
    return `${u.pathname}${u.search}${u.hash}`;
  } catch { return "/"; }
}

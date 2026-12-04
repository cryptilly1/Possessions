/** Read one cookie from a plain Request. Keeps route handlers testable without Next's request context. */
export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Every cookie whose name starts with `prefix`, as [name, value] pairs. */
export function readCookiesWithPrefix(req: Request, prefix: string): [string, string][] {
  const header = req.headers.get("cookie");
  if (!header) return [];
  const out: [string, string][] = [];
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    if (!name.startsWith(prefix)) continue;
    try {
      out.push([name, decodeURIComponent(part.slice(i + 1).trim())]);
    } catch {
      // a cookie that cannot be decoded is ignored
    }
  }
  return out;
}

/** Constant-time comparison, for anti-forgery tokens. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// GitLab's rate limit (HTTP 429) as glab reports it, and how long to wait after one. Pure:
// tests/ratelimit.test.mjs runs it in node.
//
// glab api writes "glab: HTTP 429" (or "glab: <message> (HTTP 429)") to stderr, and since its
// rate-limit hint, a second line "glab: rate limited by <name>, retry after 1m30s" built from
// the Retry-After or RateLimit-Reset header (Go's duration format). GitLab's own body is
// "Retry later", on stdout. glab doesn't retry by itself.

export const MAX_BACKOFF = 30 * 60; // s, when GitLab didn't say how long

const LIMITED = /\bHTTP 429\b|\b429 Too Many Requests\b|\brate limited\b|^Retry later\b/im;

export const isRateLimited = (r) => Boolean(r) && r.code !== 0 && LIMITED.test(`${r.stderr ?? ""}\n${r.stdout ?? ""}`);

// The wait glab read from GitLab's headers, in seconds; null when it didn't say.
export function retryAfter(r) {
  const m = /retry after (\d+h)?(\d+m(?!s))?([\d.]+s)?/i.exec(String(r?.stderr ?? ""));
  if (!m || !(m[1] || m[2] || m[3])) return null;
  const n = (part) => Number.parseFloat(part ?? "0") || 0;
  return Math.ceil(n(m[1]) * 3600 + n(m[2]) * 60 + n(m[3]));
}

// Seconds to wait after the level-th 429 in a row (1, 2, …): what GitLab asked for (at least
// 30 s, at most a day), else twice the refresh delay (at least a minute), doubling each time,
// up to MAX_BACKOFF.
export function backoffSeconds(level, refreshSeconds, asked) {
  if (asked !== null && asked !== undefined) return Math.min(Math.max(asked + 1, 30), 86_400);
  return Math.min(MAX_BACKOFF, Math.max(refreshSeconds, 60) * 2 ** Math.max(1, level));
}

// 45 → "45 s", 240 → "4 min", 5400 → "1 h 30 min"
export function duration(s) {
  if (s < 60) return `${Math.max(0, Math.round(s))} s`;
  if (s < 3600) return `${Math.ceil(s / 60)} min`;
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

// A time of day, "14:05" (local).
export function clock(ms) {
  const d = new Date(ms), two = (n) => String(n).padStart(2, "0");
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

// The panel's sentence while it waits `wait` seconds after a 429.
export const pausedText = (wait, now = Date.now()) => `GitLab's rate limit is reached. Next try at ${clock(now + wait * 1000)} (in ${duration(wait)}).`;

// The sentence for a 429 (an action's toast, or glabError).
export function rateLimitText(r) {
  const s = retryAfter(r);
  return `GitLab's rate limit is reached${s === null ? ": try again in a few minutes" : `: try again in ${duration(s)}`}`;
}

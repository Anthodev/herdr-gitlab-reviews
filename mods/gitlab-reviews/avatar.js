// Authors' avatars: the URL to download, the file it is kept in, what kind of image the bytes
// are, and the initials drawn while there is none. Pure: tests/avatar.test.mjs runs it in node.
//
// Herdr's image() reads only files under its own folder, and fetch() gives text, not bytes:
// avatar-cache.js downloads with curl into data/gitlab-reviews/avatars/ and checks the bytes here.

// GitLab's avatarUrl → an absolute http(s) URL, or null. A self-managed instance answers a
// path ("/uploads/-/system/user/avatar/12/avatar.png?v=…"); Gravatar's are absolute. GitLab
// resizes its own uploads on request (width), so a 48 px copy is asked (sharp at 2×).
export function absoluteAvatar(url, host) {
  const u = String(url ?? "").trim();
  if (!u) return null;
  let abs;
  if (/^https?:\/\//i.test(u)) abs = u;
  else if (u.startsWith("/") && !u.startsWith("//") && host) abs = `https://${host}${u}`;
  else return null;
  if (/\/uploads\/-\/system\/user\/avatar\//.test(abs) && !/[?&]width=/.test(abs)) abs += `${abs.includes("?") ? "&" : "?"}width=48`;
  return abs;
}

// A stable file name (no extension) for a URL: cyrb53, 14 hex digits.
export function avatarName(url) {
  const s = String(url);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

// The image format the bytes start with, as a file extension; null for anything else (a
// sign-in page from a private instance, an error body).
export function imageExt(bytes) {
  const b = bytes ?? [];
  const at = (i, ...v) => v.every((x, k) => b[i + k] === x);
  if (b.length < 12) return null;
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "png";
  if (at(0, 0xff, 0xd8, 0xff)) return "jpg";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "gif";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  if (at(0, 0x42, 0x4d)) return "bmp";
  return null;
}

// "Ada Lovelace" → "AL", "cher" → "C"; the username when the name has no letter.
export function initials(name, username) {
  const words = (s) => String(s ?? "").split(/[\s._-]+/).map((w) => w.match(/\p{L}|\p{N}/u)?.[0]).filter(Boolean);
  const w = words(name).length ? words(name) : words(username);
  if (!w.length) return "?";
  return (w.length > 1 ? w[0] + w.at(-1) : w[0]).toUpperCase();
}

// Queue avatar downloads while drawing; only the panel tick starts them.
// Failed URLs are not retried until the app restarts.

import { exec, appHome, checking } from "herdr";
import * as fs from "fs/promises";
import { avatarName, imageExt } from "./avatar.js";

const DIR = "data/gitlab-reviews/avatars"; // under appHome: what image() can read
const AT_ONCE = 3;

const root = () => `${String(appHome()).replace(/\\/g, "/")}/${DIR}`;

export class AvatarCache {
  constructor() {
    this.files = null; // name → file name, once the folder was read
    this.reading = false;
    this.failed = new Set(); // names
    this.wanted = new Map(); // name → url, asked by a drawing
    this.running = new Set(); // names
  }

  path(url) {
    if (!url) return null;
    const name = avatarName(url), file = this.files?.get(name);
    if (file) return `${DIR}/${file}`;
    if (!this.failed.has(name) && !this.running.has(name)) this.wanted.set(name, url);
    return null;
  }

  pump(cx) {
    if (checking()) return;
    if (!this.files) { this.readFolder(cx); return; }
    for (const [name, url] of this.wanted) {
      if (this.running.size >= AT_ONCE) break;
      this.wanted.delete(name);
      if (this.files.has(name) || this.failed.has(name)) continue;
      this.running.add(name);
      cx.spawn(async (cx) => {
        const file = await download(name, url).catch(() => null);
        this.running.delete(name);
        if (file) { this.files.set(name, file); cx.notify(); } else this.failed.add(name);
      });
    }
  }

  readFolder(cx) {
    if (this.reading) return;
    this.reading = true;
    cx.spawn(async (cx) => {
      const files = new Map();
      try {
        for (const f of await fs.readdir(root())) {
          const m = /^([0-9a-f]{14})\.(png|jpg|gif|webp|bmp)$/.exec(f);
          if (m) files.set(m[1], f);
        }
      } catch { /* no folder yet */ }
      this.files = files;
      this.reading = false;
      cx.notify();
    });
  }
}

async function download(name, url) {
  if (!/^https?:\/\//i.test(url)) return null;
  const dir = root(), part = `${dir}/${name}.part`;
  await fs.mkdir(dir, { recursive: true });
  try {
    const r = await exec("curl", ["-sfL", "--max-time", "15", "--max-filesize", "2000000", "--proto", "=https,http", "-o", part, url], { timeout: 20_000 });
    if (r.code !== 0) return null;
    const bytes = await fs.readFile(part);
    const ext = imageExt(bytes);
    if (!ext) return null;
    await fs.writeFile(`${dir}/${name}.${ext}`, bytes);
    return `${name}.${ext}`;
  } finally {
    await fs.unlink(part).catch(() => {});
  }
}

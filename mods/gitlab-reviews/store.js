import { appHome, readTextFile, writeTextFile, shared, setShared } from "herdr";
import * as fs from "fs/promises";
import { parseConfig, serializeConfig } from "./config.js";
import { changeId, withOwn } from "./changes.js";

export const NAME = "gitlab-reviews";
export const ICON = (name) => `mods/${NAME}/${name}.svg`;

export const KEY = {
  rev: `${NAME}.rev`,
  stale: `${NAME}.stale`, // a dialog changed an MR: panels fetch again
  // { gitlab, host, path, root } of the focused folder, for other mods (a toolbar's icon).
  here: `${NAME}.here`,
  button: `${NAME}.button`, // { icon, tint } for a toolbar's button (Kumi), or null: its default
  changes: `${NAME}.changes`, // changes.js's state; `changed` is what no shown panel listed yet
  drafts: `${NAME}.drafts`, // merge request → the comment being written
  hosts: `${NAME}.hosts`, // [host]: hosts GitLab's API answered for
  update: `${NAME}.update`,
  size: `${NAME}.size`, // .<dialog>: [width, height]; localStorage is per props, so per merge request
};

/** @returns {string[]} */
export const knownHosts = () => { const v = shared(KEY.hosts); return Array.isArray(v) ? v : []; };

/** @returns {{ latest?: string }} */
export const updateState = () => shared(KEY.update) ?? {};

/** @returns {{ seen?: Record<string, any>, changed?: any[], own?: Record<string, number> } | null} */
export const changesState = () => shared(KEY.changes) ?? null;

const mrId = (host, mr) => changeId(host, { key: `${mr.project}!${mr.iid}` });
export const markOwn = (host, mr) => setShared(KEY.changes, withOwn(changesState(), mrId(host, mr)));

const drafts = () => /** @type {Record<string, string>} */ (shared(KEY.drafts) ?? {});
export const readDraft = (host, mr) => drafts()[mrId(host, mr)] ?? "";

export function saveDraft(host, mr, text) {
  const { [mrId(host, mr)]: had = "", ...rest } = drafts(), next = text.trim() ? text : "";
  if (next !== had) setShared(KEY.drafts, next ? { ...rest, [mrId(host, mr)]: next } : rest);
}

const slash = (p) => String(p ?? "").replace(/\\/g, "/");
export const dataDir = () => `${slash(appHome())}/data`;
export const configPath = () => `${dataDir()}/gitlab-reviews.json`;

export async function installedVersion() {
  try { return JSON.parse(await readTextFile(`${slash(appHome())}/mods/${NAME}/mod.json`) ?? "{}").version ?? null; } catch { return null; }
}

export async function iconNames() {
  const files = await fs.readdir(`${slash(appHome())}/mods/${NAME}/icons`);
  return files.filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));
}

export async function readConfigText() {
  try { return await readTextFile(configPath()); } catch { return null; }
}

export async function loadConfig() { return parseConfig(await readConfigText()); }

export async function saveConfig(cfg) {
  const text = serializeConfig(cfg);
  try { await fs.mkdir(dataDir(), { recursive: true }); } catch { /* exists */ }
  for (let i = 0; i < 2; i++) {
    const before = await readTextFile(configPath()).catch(() => null);
    try { await writeTextFile(configPath(), text, before); break; } catch (e) { if (i) throw e; }
  }
  setShared(KEY.rev, Date.now());
}

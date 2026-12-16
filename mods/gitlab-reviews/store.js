// Where the settings live, and the shared keys every copy of the mod listens to.
//
// <appHome>/data/gitlab-reviews.json   the settings (config.js). People may edit it by hand; a
//                                      copy reads it again when shared(KEY.rev) changes.

import { appHome, readTextFile, writeTextFile, shared, setShared } from "herdr";
import * as fs from "fs/promises";
import { parseConfig, serializeConfig } from "./config.js";

export const NAME = "gitlab-reviews";
export const ICON = (name) => `mods/${NAME}/${name}.svg`;

export const KEY = {
  rev: `${NAME}.rev`, // changes when the settings were saved
  stale: `${NAME}.stale`, // changes when a dialog changed an MR (comment): panels fetch again
  // { gitlab, host, path, root }: whether the focused folder's repository is on GitLab, published
  // by the probe (a 0-px copy with props { part: "probe" }) for other mods (a toolbar's icon).
  here: `${NAME}.here`,
  hosts: `${NAME}.hosts`, // [host]: hosts GitLab's API answered for (shared, saved)
};

/** @returns {string[]} */
export const knownHosts = () => { const v = shared(KEY.hosts); return Array.isArray(v) ? v : []; };

const slash = (p) => String(p ?? "").replace(/\\/g, "/");
export const dataDir = () => `${slash(appHome())}/data`;
export const configPath = () => `${dataDir()}/gitlab-reviews.json`;

// The file's text (null: absent or unreadable).
export async function readConfigText() {
  try { return await readTextFile(configPath()); } catch { return null; }
}

export async function loadConfig() { return parseConfig(await readConfigText()); }

// Writes the settings, then tells every copy.
export async function saveConfig(cfg) {
  const text = serializeConfig(cfg);
  try { await fs.mkdir(dataDir(), { recursive: true }); } catch { /* exists */ }
  for (let i = 0; i < 2; i++) {
    const before = await readTextFile(configPath()).catch(() => null);
    try { await writeTextFile(configPath(), text, before); break; } catch (e) { if (i) throw e; }
  }
  setShared(KEY.rev, Date.now());
}

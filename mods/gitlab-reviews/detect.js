// Whether a folder's repository lives on GitLab (gitlab.com or a self-managed instance), and
// the folder → repository → remote → host resolution the panel and the probe share. Pure
// (`exec` injected): tests/detect.test.mjs runs it in node.

import { findRepo, findRemote } from "./repo.js";

// Hosts that are known not to be GitLab: no request is made for them.
export const NOT_GITLAB = ["github.com", "bitbucket.org", "codeberg.org", "git.sr.ht", "gitea.com", "dev.azure.com", "ssh.dev.azure.com", "vs-ssh.visualstudio.com", "source.developers.google.com"];

// What the name tells: true (GitLab), false (not GitLab), null (ask GitLab's API through glab).
// known: hosts already confirmed (a list).
export function hostVerdict(host, cfg, known = []) {
  const h = String(host ?? "").toLowerCase();
  if (!h) return false;
  if (known.includes(h)) return true;
  if (cfg?.hostname && h === cfg.hostname.toLowerCase()) return true;
  if (/(^|[.-])gitlab([.-]|$)/.test(h)) return true;
  if (NOT_GITLAB.includes(h) || h.endsWith(".github.com") || h.endsWith(".bitbucket.org")) return false;
  return null;
}

// The argv that asks a host's GitLab API for its version: it answers only on GitLab, with a
// login glab has for that host.
export const versionArgs = (host) => ["api", "--hostname", host, "version"];

// glab's answer to versionArgs → whether it is GitLab's.
export function isVersionAnswer(r) {
  if (!r || r.code !== 0) return false;
  try { return typeof JSON.parse(r.stdout)?.version === "string"; } catch { return false; }
}

// A folder → { root, vcs, remote, host, path, on }; root and remote null outside a repository
// or without a parsable remote. host: the settings' hostname, else the remote's.
export async function resolveHere(exec, cfg, loc) {
  const repo = await findRepo(exec, loc.cwd, loc.on);
  const remote = repo ? await findRemote(exec, repo, cfg.remote, loc.on) : null;
  return { root: repo?.root ?? null, vcs: repo?.vcs ?? null, remote, host: cfg.hostname || remote?.host || "", path: remote?.path ?? null, on: loc.on ?? null };
}

// Whether `cwd` is `root` or below it.
export const inside = (cwd, root) => Boolean(cwd && root) && (cwd === root || cwd.startsWith(root.endsWith("/") ? root : `${root}/`));

// known hosts plus one, sorted, without duplicates (a new array only when it changed).
export function addHost(known, host) {
  const h = String(host ?? "").toLowerCase();
  if (!h || known.includes(h)) return known;
  return [...known, h].sort();
}

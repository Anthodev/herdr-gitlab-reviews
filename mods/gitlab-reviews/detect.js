import { findRepo, findRemote } from "./repo.js";

export const NOT_GITLAB = ["github.com", "bitbucket.org", "codeberg.org", "git.sr.ht", "gitea.com", "dev.azure.com", "ssh.dev.azure.com", "vs-ssh.visualstudio.com", "source.developers.google.com"];

// What the name tells: true (GitLab), false (not GitLab), null (ask GitLab's API through glab).
export function hostVerdict(host, cfg, known = []) {
  const h = String(host ?? "").toLowerCase();
  if (!h) return false;
  if (known.includes(h)) return true;
  if (cfg?.hostname && h === cfg.hostname.toLowerCase()) return true;
  if (/(^|[.-])gitlab([.-]|$)/.test(h)) return true;
  if (NOT_GITLAB.includes(h) || h.endsWith(".github.com") || h.endsWith(".bitbucket.org")) return false;
  return null;
}

export const versionArgs = (host) => ["api", "--hostname", host, "version"];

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

export const inside = (cwd, root) => Boolean(cwd && root) && (cwd === root || cwd.startsWith(root.endsWith("/") ? root : `${root}/`));

export function addHost(known, host) {
  const h = String(host ?? "").toLowerCase();
  if (!h || known.includes(h)) return known;
  return [...known, h].sort();
}

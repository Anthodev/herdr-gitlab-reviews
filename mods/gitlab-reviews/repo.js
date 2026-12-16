// The repository behind a folder (jj first, then git), its GitLab remote, and the checkout of a
// merge request's branch. `exec` comes in as an argument ({ exec } from "herdr" or a fake), so
// tests/repo.test.mjs runs it in node.

import { parseRemote } from "./gitlab.js";

const ok = (r) => r && r.code === 0;
const run = async (exec, cmd, args, opts) => { try { return await exec(cmd, args, opts); } catch (e) { return { code: -1, stdout: "", stderr: String(e instanceof Error ? e.message : e) }; } };

// { root, vcs: "jj" | "git" } or null outside a repository.
export async function findRepo(exec, cwd, on) {
  if (!cwd) return null;
  const opts = { cwd, on, timeout: 10_000 };
  const jj = await run(exec, "jj", ["root", "--ignore-working-copy"], opts);
  if (ok(jj) && jj.stdout.trim()) return { root: jj.stdout.trim(), vcs: "jj" };
  const git = await run(exec, "git", ["rev-parse", "--show-toplevel"], opts);
  if (ok(git) && git.stdout.trim()) return { root: git.stdout.trim(), vcs: "git" };
  return null;
}

// "origin\tgit@…" lines (jj git remote list: "origin git@…") → [{ name, url }]
export function parseRemoteList(text) {
  return String(text ?? "").split("\n").map((l) => l.trim().split(/\s+/)).filter((p) => p.length >= 2 && p[0])
    .map(([name, url]) => ({ name, url })).filter((r, i, all) => all.findIndex((x) => x.name === r.name) === i);
}

// The remote to read: the configured name, else the only one, else the first that parses.
export function pickRemote(remotes, wanted) {
  const usable = remotes.filter((r) => parseRemote(r.url));
  return usable.find((r) => r.name === wanted) ?? (usable.length ? usable[0] : null);
}

// { name, url, host, path } or null.
export async function findRemote(exec, repo, wanted, on) {
  const opts = { cwd: repo.root, on, timeout: 10_000 };
  let list = [];
  const git = await run(exec, "git", ["remote", "-v"], opts);
  if (ok(git)) list = parseRemoteList(git.stdout);
  if (!list.length && repo.vcs === "jj") {
    const jj = await run(exec, "jj", ["git", "remote", "list", "--ignore-working-copy"], opts);
    if (ok(jj)) list = parseRemoteList(jj.stdout);
  }
  const r = pickRemote(list, wanted);
  return r ? { ...r, ...parseRemote(r.url) } : null;
}

// The tool's error: its "error:"/"fatal:" lines when it has some (git puts the cause there and
// the advice after), else its last lines.
function fail(r, what) {
  const lines = String(r.stderr || r.stdout || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const key = lines.filter((l) => /^(error|fatal):/i.test(l)).map((l) => l.replace(/^(error|fatal):\s*/i, ""));
  return new Error(`${what}: ${(key.length ? key : lines.slice(-3)).join(" ") || `exit ${r.code}`}`);
}

// Checks out the MR's source branch. jj: fetch the bookmark, track it, `jj new` on it.
// git: fetch it, switch to it (creating a tracking branch when absent). A fork's MR (source
// project ≠ target project) comes from GitLab's refs/merge-requests/<iid>/head, into mr-<iid>.
// Returns a short sentence of what was done. Throws with the tool's message.
export async function checkout(exec, repo, remote, mr, on) {
  const opts = { cwd: repo.root, on, timeout: 120_000 };
  const fork = mr.sourceProject && mr.sourceProject !== mr.project;
  const x = (cmd, args) => run(exec, cmd, args, opts);
  if (repo.vcs === "jj") {
    if (fork) throw new Error("This merge request comes from a fork: jj can't fetch GitLab's merge-request refs. Use git or `glab mr checkout`.");
    const b = mr.branch;
    let r = await x("jj", ["git", "fetch", "--remote", remote.name, "--branch", `exact:${b}`]);
    if (!ok(r)) throw fail(r, "jj git fetch failed");
    r = await x("jj", ["bookmark", "track", `exact:${b}`, "--remote", `exact:${remote.name}`]);
    if (!ok(r)) await x("jj", ["bookmark", "track", `${b}@${remote.name}`]); // older jj; "already tracked" is fine too
    const q = JSON.stringify(b);
    r = await x("jj", ["new", `bookmarks(exact:${q})`]);
    if (!ok(r)) r = await x("jj", ["new", `remote_bookmarks(exact:${q}, exact:${JSON.stringify(remote.name)})`]);
    if (!ok(r)) throw fail(r, "jj new failed");
    return `New change on bookmark ${b}`;
  }
  const local = fork ? `mr-${mr.iid}` : mr.branch;
  const tracking = `refs/remotes/${remote.name}/${local}`;
  const src = fork ? `refs/merge-requests/${mr.iid}/head` : `refs/heads/${mr.branch}`;
  let r = await x("git", ["fetch", remote.name, `+${src}:${tracking}`]);
  if (!ok(r)) throw fail(r, "git fetch failed");
  const exists = ok(await x("git", ["show-ref", "--verify", "--quiet", `refs/heads/${local}`]));
  if (exists) r = await x("git", ["switch", local]);
  else {
    // --track needs the ref to be under a configured refspec (not a fork's, nor a single-branch clone's).
    r = fork ? { code: 1 } : await x("git", ["switch", "--track", "-c", local, `${remote.name}/${local}`]);
    if (!ok(r) && !/already exists|would be overwritten|local changes/i.test(r.stderr ?? "")) r = await x("git", ["switch", "--no-track", "-c", local, tracking]);
  }
  if (!ok(r)) throw fail(r, "git switch failed");
  if (exists) {
    const ff = await x("git", ["merge", "--ff-only", `${remote.name}/${local}`]);
    if (!ok(ff)) return `Switched to ${local} (not fast-forwarded: it has diverged from ${remote.name})`;
  }
  return `Switched to ${local}`;
}

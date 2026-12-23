import { parseRemote } from "./gitlab.js";

const ok = (r) => r && r.code === 0;
const run = async (exec, cmd, args, opts) => { try { return await exec(cmd, args, opts); } catch (e) { return { code: -1, stdout: "", stderr: String(e instanceof Error ? e.message : e) }; } };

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

export function pickRemote(remotes, wanted) {
  const usable = remotes.filter((r) => parseRemote(r.url));
  return usable.find((r) => r.name === wanted) ?? (usable.length ? usable[0] : null);
}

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

// git puts the cause on its "error:"/"fatal:" lines and the advice after.
function fail(r, what) {
  const lines = String(r.stderr || r.stdout || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const key = lines.filter((l) => /^(error|fatal):/i.test(l)).map((l) => l.replace(/^(error|fatal):\s*/i, ""));
  return new Error(`${what}: ${(key.length ? key : lines.slice(-3)).join(" ") || `exit ${r.code}`}`);
}

const isFork = (mr) => Boolean(mr.sourceProject && mr.sourceProject !== mr.project);
const localBranch = (mr) => (isFork(mr) ? `mr-${mr.iid}` : mr.branch);
const slug = (s) => s.replace(/[^\p{L}\p{N}]+/gu, "-");

// The linked worktree that holds the merge request: { path, main, workspace }, or null.
// A detached one (jj's always are) is known by its commit, else by its folder: "review_feat_x" for feat/x.
export async function findWorktree(exec, repo, mr, on) {
  const opts = { cwd: repo.root, on, timeout: 10_000 };
  const r = await run(exec, "git", ["worktree", "list", "--porcelain"], opts);
  if (!ok(r)) return null;
  const all = r.stdout.trim().split(/\n\n+/).map((b) => {
    const get = (k) => b.split("\n").find((l) => l === k || l.startsWith(`${k} `))?.slice(k.length + 1);
    return { path: get("worktree"), head: get("HEAD"), branch: get("branch"), gone: get("prunable") !== undefined };
  });
  const main = all[0].path, linked = all.slice(1).filter((w) => !w.gone), detached = linked.filter((w) => !w.branch);
  const local = localBranch(mr), name = `-${slug(local)}`;
  const found = linked.find((w) => w.branch === `refs/heads/${local}`)
    ?? detached.find((w) => w.head === mr.sha)
    ?? detached.find((w) => `-${slug(w.path.split("/").pop())}`.endsWith(name));
  if (!found) return null;
  let workspace = null;
  if (repo.vcs === "jj") {
    const jj = await run(exec, "jj", ["workspace", "list", "--ignore-working-copy", "-T", 'name ++ "\t" ++ root ++ "\n"'], opts);
    if (ok(jj)) workspace = jj.stdout.split("\n").map((l) => l.split("\t")).find(([, root]) => root === found.path)?.[0] ?? null;
  }
  return { path: found.path, main, workspace };
}

// Removing the folder leaves its jj workspace listed. True once the worktree is gone and forgotten.
export async function forgetRemoved(exec, wt, on) {
  const opts = { cwd: wt.main, on, timeout: 10_000 };
  const r = await run(exec, "git", ["worktree", "list", "--porcelain"], opts);
  if (!ok(r) || r.stdout.split("\n").includes(`worktree ${wt.path}`)) return false;
  const jj = await run(exec, "jj", ["workspace", "forget", "--ignore-working-copy", wt.workspace], opts);
  if (!ok(jj)) throw fail(jj, "jj workspace forget failed");
  return true;
}

// A fork's branch is not in the target project: only refs/merge-requests/<iid>/head has it.
export async function checkout(exec, repo, remote, mr, on) {
  const opts = { cwd: repo.root, on, timeout: 120_000 };
  const fork = isFork(mr);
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
  const local = localBranch(mr);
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

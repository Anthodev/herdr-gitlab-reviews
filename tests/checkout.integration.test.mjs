// checkout() against real git and jj, on throwaway repositories: a bare "GitLab" with a branch
// and a merge-request ref, cloned once with git and once with jj. Skips jj when it is absent.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findRepo, checkout } from "../mods/gitlab-reviews/repo.js";

const ENV = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", JJ_USER: "t", JJ_EMAIL: "t@t", JJ_CONFIG: "/dev/null" };
// The shape of Herdr's exec: never rejects on a non-zero exit.
const exec = (cmd, args, opts = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd: opts.cwd, env: ENV, timeout: opts.timeout ?? 30_000 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const sh = async (cwd, cmd, ...args) => {
  const r = await exec(cmd, args, { cwd });
  if (r.code !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const hasJj = await exec("jj", ["--version"]).then((r) => r.code === 0, () => false);

let dir, bare;
const mr = { iid: "4", branch: "feat/x", project: "g/p", sourceProject: "g/p" };
const remote = { name: "origin" };

before(async () => {
  dir = await mkdtemp(join(tmpdir(), "glr-it-"));
  bare = join(dir, "remote.git");
  const seed = join(dir, "seed");
  await sh(dir, "git", "init", "-q", "--bare", "-b", "main", bare);
  await sh(dir, "git", "clone", "-q", bare, seed);
  await writeFile(join(seed, "a.txt"), "main\n");
  await sh(seed, "git", "add", ".");
  await sh(seed, "git", "commit", "-qm", "main");
  await sh(seed, "git", "push", "-q", "origin", "main");
  await sh(seed, "git", "switch", "-qc", "feat/x");
  await writeFile(join(seed, "a.txt"), "feature\n");
  await sh(seed, "git", "commit", "-qam", "feature");
  await sh(seed, "git", "push", "-q", "origin", "feat/x");
  // A fork's MR: only GitLab's refs/merge-requests/<iid>/head has it.
  await sh(seed, "git", "switch", "-qc", "fork-work", "main");
  await writeFile(join(seed, "b.txt"), "fork\n");
  await sh(seed, "git", "add", ".");
  await sh(seed, "git", "commit", "-qm", "fork");
  await sh(seed, "git", "push", "-q", "origin", "fork-work:refs/merge-requests/9/head");
});

after(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

test("git: new branch, then again when it exists, then a fork's MR", async () => {
  const clone = join(dir, "git-clone");
  await sh(dir, "git", "clone", "-q", bare, clone);
  const repo = await findRepo(exec, clone);
  assert.equal(repo.vcs, "git");
  assert.equal(await checkout(exec, repo, remote, mr), "Switched to feat/x");
  assert.equal(await sh(clone, "git", "branch", "--show-current"), "feat/x");
  assert.equal(await sh(clone, "git", "rev-parse", "--abbrev-ref", "@{upstream}"), "origin/feat/x");
  await sh(clone, "git", "switch", "-q", "main");
  assert.equal(await checkout(exec, repo, remote, mr), "Switched to feat/x");
  assert.equal(await checkout(exec, repo, remote, { ...mr, iid: "9", branch: "fork-work", sourceProject: "fork/p" }), "Switched to mr-9");
  assert.equal(await sh(clone, "git", "show", "HEAD:b.txt"), "fork");
});

test("git: local changes that would be overwritten fail with git's message", async () => {
  const clone = join(dir, "git-dirty");
  await sh(dir, "git", "clone", "-q", bare, clone);
  await writeFile(join(clone, "a.txt"), "dirty\n");
  await assert.rejects(checkout(exec, { root: clone, vcs: "git" }, remote, mr), /git switch failed.*overwritten/);
});

test("jj: fetch, track, new change on the bookmark", { skip: !hasJj && "jj not installed" }, async () => {
  const clone = join(dir, "jj-clone");
  await sh(dir, "jj", "git", "clone", "--colocate", bare, clone);
  const repo = await findRepo(exec, clone);
  assert.equal(repo.vcs, "jj");
  assert.match(await checkout(exec, repo, remote, mr), /bookmark feat\/x/);
  const parent = await sh(clone, "jj", "log", "--no-graph", "-r", "@-", "-T", "bookmarks.map(|b| b.name()).join(\",\")");
  assert.match(parent, /feat\/x/);
  assert.equal(await sh(clone, "jj", "file", "show", "-r", "@", "a.txt"), "feature");
  // Again: already tracked is fine.
  assert.match(await checkout(exec, repo, remote, mr), /bookmark feat\/x/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRemoteList, pickRemote, findRemote, findRepo, checkout } from "../mods/gitlab-reviews/repo.js";

// A fake exec: answers by "cmd arg0 arg1…" prefix, records every call.
function fake(answers) {
  const calls = [];
  const exec = async (cmd, args) => {
    const line = [cmd, ...args].join(" ");
    calls.push(line);
    const hit = Object.entries(answers).find(([k]) => line.startsWith(k));
    if (!hit) return { code: 1, stdout: "", stderr: `unexpected: ${line}` };
    const v = hit[1];
    if (v instanceof Error) throw v;
    return { code: 0, stdout: "", stderr: "", ...v };
  };
  return { exec, calls };
}

test("remote list parsing and picking", () => {
  const list = parseRemoteList("origin\tgit@gitlab.com:g/p.git (fetch)\norigin\tgit@gitlab.com:g/p.git (push)\nup https://x/y/z\n");
  assert.deepEqual(list, [{ name: "origin", url: "git@gitlab.com:g/p.git" }, { name: "up", url: "https://x/y/z" }]);
  assert.equal(pickRemote(list, "up").name, "up");
  assert.equal(pickRemote(list, "missing").name, "origin");
  assert.equal(pickRemote([{ name: "o", url: "/local" }], "o"), null);
});

test("findRepo: jj first, git next, jj missing is fine", async () => {
  assert.deepEqual(await findRepo(fake({ "jj root": { stdout: "/r\n" } }).exec, "/r/sub"), { root: "/r", vcs: "jj" });
  const f = fake({ "jj root": new Error("not installed"), "git rev-parse": { stdout: "/g\n" } });
  assert.deepEqual(await findRepo(f.exec, "/g"), { root: "/g", vcs: "git" });
  assert.equal(await findRepo(fake({}).exec, "/nowhere"), null);
});

test("findRemote falls back to jj's list", async () => {
  const f = fake({ "git remote": { code: 1 }, "jj git remote list": { stdout: "origin git@h.io:a/b.git\n" } });
  assert.deepEqual(await findRemote(f.exec, { root: "/r", vcs: "jj" }, "origin"), { name: "origin", url: "git@h.io:a/b.git", host: "h.io", path: "a/b" });
});

const remote = { name: "origin" };
const mr = { iid: "4", branch: "feat/x", project: "g/p", sourceProject: "g/p" };

test("jj checkout: fetch, track, new", async () => {
  const f = fake({ "jj git fetch": {}, "jj bookmark track": {}, "jj new": {} });
  assert.match(await checkout(f.exec, { root: "/r", vcs: "jj" }, remote, mr), /bookmark feat\/x/);
  assert.deepEqual(f.calls, [
    "jj git fetch --remote origin --branch exact:feat/x",
    "jj bookmark track exact:feat/x --remote exact:origin",
    'jj new bookmarks(exact:"feat/x")',
  ]);
  await assert.rejects(checkout(f.exec, { root: "/r", vcs: "jj" }, remote, { ...mr, sourceProject: "fork/p" }), /fork/);
});

test("git checkout: new branch tracks the remote one", async () => {
  const f = fake({ "git fetch": {}, "git show-ref": { code: 1 }, "git switch --track": {} });
  assert.equal(await checkout(f.exec, { root: "/r", vcs: "git" }, remote, mr), "Switched to feat/x");
  assert.deepEqual(f.calls, [
    "git fetch origin +refs/heads/feat/x:refs/remotes/origin/feat/x",
    "git show-ref --verify --quiet refs/heads/feat/x",
    "git switch --track -c feat/x origin/feat/x",
  ]);
});

test("git checkout: existing branch is switched and fast-forwarded; dirty tree fails", async () => {
  const f = fake({ "git fetch": {}, "git show-ref": {}, "git switch feat/x": {}, "git merge --ff-only": {} });
  assert.equal(await checkout(f.exec, { root: "/r", vcs: "git" }, remote, mr), "Switched to feat/x");
  const d = fake({ "git fetch": {}, "git show-ref": {}, "git switch": { code: 1, stderr: "error: Your local changes would be overwritten" } });
  await assert.rejects(checkout(d.exec, { root: "/r", vcs: "git" }, remote, mr), /local changes/);
});

test("git checkout of a fork's MR uses merge-request refs", async () => {
  const f = fake({ "git fetch": {}, "git show-ref": { code: 1 }, "git switch --no-track": {} });
  assert.equal(await checkout(f.exec, { root: "/r", vcs: "git" }, remote, { ...mr, sourceProject: "fork/p" }), "Switched to mr-4");
  assert.equal(f.calls[0], "git fetch origin +refs/merge-requests/4/head:refs/remotes/origin/mr-4");
  assert.equal(f.calls.at(-1), "git switch --no-track -c mr-4 refs/remotes/origin/mr-4");
});

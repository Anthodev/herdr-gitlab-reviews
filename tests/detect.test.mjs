import { test } from "node:test";
import assert from "node:assert/strict";
import { hostVerdict, versionArgs, isVersionAnswer, resolveHere, inside, addHost } from "../mods/gitlab-reviews/detect.js";

test("hostVerdict: names that tell, configured host, confirmed hosts, unknown", () => {
  assert.equal(hostVerdict("gitlab.com", {}), true);
  assert.equal(hostVerdict("GitLab.Corp.io", {}), true);
  assert.equal(hostVerdict("corp-gitlab.example", {}), true);
  assert.equal(hostVerdict("git.corp.io", { hostname: "git.corp.io" }), true);
  assert.equal(hostVerdict("git.corp.io", {}, ["git.corp.io"]), true);
  assert.equal(hostVerdict("github.com", {}), false);
  assert.equal(hostVerdict("ssh.github.com", {}), false);
  assert.equal(hostVerdict("", {}), false);
  assert.equal(hostVerdict("mygitlabby.io", {}), null);
  assert.equal(hostVerdict("git.corp.io", {}), null);
});

test("version probe argv and answer", () => {
  assert.deepEqual(versionArgs("git.corp.io"), ["api", "--hostname", "git.corp.io", "version"]);
  assert.equal(isVersionAnswer({ code: 0, stdout: '{"version":"17.5.1","revision":"x"}' }), true);
  assert.equal(isVersionAnswer({ code: 0, stdout: "<html>" }), false);
  assert.equal(isVersionAnswer({ code: 1, stdout: '{"version":"1"}' }), false);
  assert.equal(isVersionAnswer(null), false);
});

test("resolveHere: repository, remote and host", async () => {
  const exec = async (cmd, args) => {
    const line = [cmd, ...args].join(" ");
    if (line.startsWith("jj root")) return { code: 1, stdout: "", stderr: "" };
    if (line.startsWith("git rev-parse")) return { code: 0, stdout: "/r\n", stderr: "" };
    if (line.startsWith("git remote")) return { code: 0, stdout: "origin\tgit@gitlab.com:g/p.git (fetch)\n", stderr: "" };
    return { code: 1, stdout: "", stderr: "" };
  };
  const here = await resolveHere(exec, { remote: "origin", hostname: "" }, { cwd: "/r/x", on: null });
  assert.deepEqual({ ...here, remote: here.remote.name }, { root: "/r", vcs: "git", remote: "origin", host: "gitlab.com", path: "g/p", on: null });
  const other = await resolveHere(exec, { remote: "origin", hostname: "api.corp.io" }, { cwd: "/r", on: "vps" });
  assert.equal(other.host, "api.corp.io");
  assert.equal(other.on, "vps");
  const none = await resolveHere(async () => ({ code: 1, stdout: "", stderr: "" }), { remote: "origin" }, { cwd: "/tmp" });
  assert.deepEqual(none, { root: null, vcs: null, remote: null, host: "", path: null, on: null });
});

test("inside and addHost", () => {
  assert.equal(inside("/r", "/r"), true);
  assert.equal(inside("/r/a/b", "/r"), true);
  assert.equal(inside("/rx", "/r"), false);
  assert.equal(inside(null, "/r"), false);
  const k = ["b.io"];
  assert.equal(addHost(k, "B.io"), k);
  assert.deepEqual(addHost(k, "a.io"), ["a.io", "b.io"]);
});

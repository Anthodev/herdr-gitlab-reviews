import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { access, chmod, lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isNewer, latestVersion, install } from "../mods/gitlab-reviews/update.js";

const ID = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GIT_CONFIG_GLOBAL: "/dev/null" };
let dir, home, mod;
const exec = (cmd, args, opts = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd: opts.cwd, env: { ...process.env, ...ID, PATH: `${dir}/bin:${process.env.PATH}` } }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = async (cwd, ...args) => {
  const r = await exec("git", args, { cwd });
  assert.equal(r.code, 0, r.stderr);
  return r.stdout.trim();
};
const writeMod = async (at, version) => {
  await mkdir(at, { recursive: true });
  await writeFile(join(at, "main.js"), `// ${version}\n`);
  await writeFile(join(at, "mod.json"), `${JSON.stringify({ version }, null, 2)}\n`);
};
const installed = async (at = mod) => JSON.parse(await readFile(join(at, "mod.json"), "utf8")).version;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "glr update-"));
  home = join(dir, "home"); mod = join(home, "mods/gitlab-reviews");
  await mkdir(join(home, "mods"), { recursive: true });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

test("isNewer compares numbers, and a pre-release is older than its release", () => {
  assert.equal(isNewer("0.10.0", "0.9.9"), true);
  assert.equal(isNewer("0.2.0", "0.2.0"), false);
  assert.equal(isNewer("0.2.0", "0.3.0"), false);
  assert.equal(isNewer("0.3.0", "0.3.0-rc.1"), true);
  assert.equal(isNewer("0.2.0", "0.3.0-rc.1"), false);
  assert.equal(isNewer(null, "0.2.0"), false);
  assert.equal(isNewer("0.2.0", undefined), false);
});

test("latestVersion reads the tag in GitHub's redirect", async () => {
  const answer = (location, code = 0) => async () => ({ code, stdout: `HTTP/2 302 \r\nlocation: ${location}\r\n\r\n`, stderr: "" });
  assert.equal(await latestVersion(answer("https://github.com/a/b/releases/tag/v1.2.3")), "1.2.3");
  await assert.rejects(latestVersion(answer("https://github.com/a/b/releases")));
  await assert.rejects(latestVersion(answer("https://github.com/a/b/releases/tag/v1.2.3;rm")));
  await assert.rejects(latestVersion(answer("https://github.com/a/b/releases/tag/v1.2.3", 6)));
});

// A release in dir/release, served by a fake curl that copies the URL's last part.
async function release(version, { sum, holds = version } = {}) {
  const at = join(dir, "release"), name = `gitlab-reviews-v${version}.tar.gz`;
  await writeMod(join(at, "gitlab-reviews"), holds);
  assert.equal((await exec("tar", ["-czf", name, "gitlab-reviews"], { cwd: at })).code, 0);
  const hash = sum ?? createHash("sha256").update(await readFile(join(at, name))).digest("hex");
  await writeFile(join(at, "SHA256SUMS"), `${hash}  ${name}\n`);
  await mkdir(join(dir, "bin"));
  await writeFile(join(dir, "bin/curl"), `#!/bin/sh\nwhile [ $# -gt 1 ]; do [ "$1" = -o ] && out=$2; shift; done\ncp "${at}/\${1##*/}" "$out"\n`);
  await chmod(join(dir, "bin/curl"), 0o755);
}

test("a folder is replaced by the release's, the old one kept aside", async () => {
  await writeMod(mod, "0.2.0");
  await writeFile(join(mod, "gone.js"), "");
  await release("0.3.0");
  await install(exec, home, "0.3.0");
  assert.equal(await installed(), "0.3.0");
  await assert.rejects(access(join(mod, "gone.js")));
  assert.equal(await installed(join(home, "data/gitlab-reviews/update/previous")), "0.2.0");
  await writeMod(join(dir, "release/gitlab-reviews"), "0.3.0");
  await install(exec, home, "0.3.0"); // a second one replaces the kept copy
});

test("a wrong checksum or version installs nothing", async () => {
  await writeMod(mod, "0.2.0");
  await release("0.3.0", { sum: "0".repeat(64) });
  await assert.rejects(install(exec, home, "0.3.0"), /checksum/);
  await rm(join(dir, "bin"), { recursive: true });
  await release("0.3.0", { holds: "0.2.9" });
  await assert.rejects(install(exec, home, "0.3.0"), /does not hold version/);
  await assert.rejects(install(exec, home, "0.4.0")); // no such archive
  assert.equal(await installed(), "0.2.0");
});

// A repository tagged v0.3.0, with a clone at 0.2.0 linked as the mod.
async function linked() {
  const origin = join(dir, "origin"), clone = join(dir, "clone");
  await mkdir(origin);
  await git(origin, "init", "-q", "-b", "develop");
  const commit = async (v) => {
    await writeMod(join(origin, "mods/gitlab-reviews"), v);
    await git(origin, "add", "."); await git(origin, "commit", "-qm", v);
  };
  await commit("0.2.0");
  await git(dir, "clone", "-q", origin, clone);
  await commit("0.3.0");
  await git(origin, "tag", "-am", "0.3.0", "v0.3.0");
  await commit("0.4.0");
  await symlink(join(clone, "mods/gitlab-reviews"), mod);
  return { origin, clone };
}

test("a linked clone fast-forwards to the tag, not past it, and stays linked", async () => {
  const { origin, clone } = await linked();
  await install(exec, home, "0.3.0", origin);
  assert.equal(await installed(), "0.3.0");
  assert.equal((await lstat(mod)).isSymbolicLink(), true);
  assert.equal(await git(clone, "branch", "--show-current"), "develop");
});

test("a linked clone with work in it is left alone", async () => {
  const { origin, clone } = await linked();
  const main = join(clone, "mods/gitlab-reviews/main.js"), head = await git(clone, "rev-parse", "HEAD");
  await writeFile(main, "// mine\n");
  await assert.rejects(install(exec, home, "0.3.0", origin), /local changes/);
  assert.equal(await readFile(main, "utf8"), "// mine\n");
  await git(clone, "checkout", "-q", "--", ".");
  await mkdir(join(clone, ".jj"));
  await assert.rejects(install(exec, home, "0.3.0", origin), /jj repository/);
  await rm(join(clone, ".jj"), { recursive: true });
  assert.equal(await git(clone, "rev-parse", "HEAD"), head);
  await git(clone, "commit", "-q", "--allow-empty", "-m", "mine");
  await assert.rejects(install(exec, home, "0.3.0", origin), /fast-forward/);
  assert.equal(await installed(), "0.2.0");
});

test("a link outside a clone of the repository is left alone", async () => {
  await writeMod(join(dir, "elsewhere"), "0.2.0");
  await symlink(join(dir, "elsewhere"), mod);
  await assert.rejects(install(exec, home, "0.3.0"), /not into a git clone/);
  assert.equal(await installed(), "0.2.0");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, parseConfig, serializeConfig, labelList, DEFAULTS, MIN_REFRESH } from "../mods/gitlab-reviews/config.js";
import { fillPrompt, fillShell, envPairs, shellArgv } from "../mods/gitlab-reviews/template.js";

test("config: defaults, bounds, labels, actions", () => {
  const d = parseConfig(null);
  assert.equal(d.refreshSeconds, DEFAULTS.refreshSeconds);
  assert.equal(d.actions.length, 1);
  assert.equal(parseConfig("{nope").scope, "project");
  const c = normalizeConfig({ refreshSeconds: 5, scope: "nope", labels: "a, b,,a", hostname: "https://git.corp.io/", actions: [{ name: "x", command: "echo" }, { name: "", command: "y" }, null] });
  assert.equal(c.refreshSeconds, MIN_REFRESH);
  assert.equal(c.scope, "project");
  assert.deepEqual(c.labels, ["a", "b"]);
  assert.equal(c.statusMark, "bar");
  assert.equal(normalizeConfig({ statusMark: "both" }).statusMark, "both");
  assert.equal(normalizeConfig({ statusMark: "nope" }).statusMark, "bar");
  assert.deepEqual(c.hiddenButtons, []);
  assert.deepEqual(normalizeConfig({ hiddenButtons: "copy" }).hiddenButtons, []);
  assert.deepEqual(parseConfig(serializeConfig({ hiddenButtons: ["copy", "nope", "open", "copy"] })).hiddenButtons, ["open", "copy"]);
  assert.equal(c.hostname, "git.corp.io");
  assert.deepEqual(c.actions, [{ name: "x", icon: "", kind: "shell", agent: "", command: "echo", where: "terminal", resume: false, followUp: "" }]);
  const again = normalizeConfig({ actions: [{ name: "r", kind: "agent", command: "p", resume: true, followUp: " Look again at {ref} " }] }).actions[0];
  assert.equal(again.resume, true);
  assert.equal(again.followUp, "Look again at {ref}");
  assert.deepEqual(normalizeConfig({ actions: [] }).actions, []);
  assert.deepEqual(labelList([" x ", "x", ""]), ["x"]);
  assert.deepEqual(parseConfig(serializeConfig(c)), c);
});

const mr = { iid: "12", title: "Fix $(rm -rf ~) `x`", url: "https://h/g/p/-/merge_requests/12", branch: "feat/a", target: "main", project: "g/p", author: "bob" };

test("template: prompt is filled, shell gets quoted variables only", () => {
  assert.equal(fillPrompt("Review {ref} {url} on {branch} {unknown}", mr, {}), "Review !12 https://h/g/p/-/merge_requests/12 on feat/a {unknown}");
  assert.equal(fillShell("glab mr diff {iid} > /tmp/{branch}.diff"), 'glab mr diff "$MR_IID" > /tmp/"$MR_BRANCH".diff');
  assert.ok(envPairs(mr, { host: "h", root: "/r" }).includes("MR_TITLE=Fix $(rm -rf ~) `x`"));
  const argv = shellArgv("echo {title}", mr, { root: "/r" });
  assert.equal(argv[0], "env");
  const script = argv.at(-1);
  assert.match(script, /^echo "\$MR_TITLE"\n/);
  assert.doesNotMatch(script, /rm -rf/);
  assert.deepEqual(shellArgv("x", mr, {}, { keepOpen: false }).slice(-3), ["sh", "-c", "x"]);
});

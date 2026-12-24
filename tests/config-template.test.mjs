import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, parseConfig, serializeConfig, labelList, moved, actionShown, DEFAULTS, MIN_REFRESH } from "../mods/gitlab-reviews/config.js";
import { fillPrompt, fillShell, envPairs, shellArgv } from "../mods/gitlab-reviews/template.js";

test("config: button order keeps every button once, custom actions included", () => {
  const actions = [{ name: "x", command: "1" }, { id: "1", name: "y", command: "2" }, { id: "1", name: "z", command: "3" }];
  const all = ["open", "checkout", "approve", "merge", "pipeline", "retry", "rebase", "ready", "description", "comment", "threads", "copy", "action:2", "action:1", "action:3"];
  const c = normalizeConfig({ actions, buttonOrder: "copy" });
  assert.deepEqual(c.actions.map((a) => a.id), ["2", "1", "3"]);
  assert.deepEqual(c.buttonOrder, all);
  const order = parseConfig(serializeConfig({ actions, buttonOrder: ["action:3", "nope", "copy", "action:3", "action:9"] })).buttonOrder;
  assert.deepEqual(order.slice(0, 3), ["action:3", "copy", "open"]);
  assert.deepEqual([...order].sort(), [...all].sort());
  assert.deepEqual(normalizeConfig({ actions, buttonOrder: ["copy", "custom"] }).buttonOrder.slice(0, 5), ["copy", "action:2", "action:1", "action:3", "open"]);
  assert.deepEqual(normalizeConfig({ actions, hiddenButtons: ["action:1", "action:9", "copy"] }).hiddenButtons, ["copy", "action:1"]);
  assert.deepEqual(moved(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(moved(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moved(["a", "b"], 1, 2), ["a", "b"]);
});

test("config: an action shows on my merge requests, others' or all", () => {
  const shown = (showOn) => {
    const a = parseConfig(serializeConfig({ actions: [{ name: "x", command: "y", showOn }] })).actions[0];
    return [actionShown(a, true), actionShown(a, false)];
  };
  assert.deepEqual(shown("mine"), [true, false]);
  assert.deepEqual(shown("others"), [false, true]);
  for (const v of ["all", undefined, "nope"]) assert.deepEqual(shown(v), [true, true]);
});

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
  assert.equal(c.mergeOthers, true);
  assert.deepEqual([c.mergeCi, c.resolveOnApprove], ["any", false]);
  assert.equal(normalizeConfig({ mergeCi: "nope" }).mergeCi, "any");
  const strict = parseConfig(serializeConfig({ mergeCi: "passed", resolveOnApprove: true }));
  assert.deepEqual([strict.mergeCi, strict.resolveOnApprove], ["passed", true]);
  assert.deepEqual([undefined, null, "x", 0, 10, 51].map((maxPerList) => normalizeConfig({ maxPerList }).maxPerList), [50, 50, 50, 1, 10, 50]);
  assert.equal(c.enableAutoMerge, false);
  assert.equal(parseConfig(serializeConfig({ enableAutoMerge: true })).enableAutoMerge, true);
  assert.equal(c.offerWorktreeRemoval, false);
  assert.equal(parseConfig(serializeConfig({ offerWorktreeRemoval: true })).offerWorktreeRemoval, true);
  assert.equal(parseConfig(serializeConfig({ mergeOthers: false })).mergeOthers, false);
  assert.deepEqual(normalizeConfig({ hiddenButtons: "copy" }).hiddenButtons, []);
  assert.deepEqual(parseConfig(serializeConfig({ hiddenButtons: ["copy", "nope", "open", "copy"] })).hiddenButtons, ["open", "copy"]);
  assert.equal(c.hostname, "git.corp.io");
  assert.deepEqual(c.actions, [{ id: "1", name: "x", icon: "", kind: "shell", agent: "", command: "echo", where: "terminal", resume: false, followUp: "", showOn: "all" }]);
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
  assert.equal(fillPrompt("Fix {pipeline_url}.", { ...mr, pipelineUrl: "https://h/p/1" }, {}), "Fix https://h/p/1.");
  assert.ok(envPairs(mr, {}).includes("MR_PIPELINE_URL="));
  const argv = shellArgv("echo {title}", mr, { root: "/r" });
  assert.equal(argv[0], "env");
  const script = argv.at(-1);
  assert.match(script, /^echo "\$MR_TITLE"\n/);
  assert.doesNotMatch(script, /rm -rf/);
  assert.deepEqual(shellArgv("x", mr, {}, { keepOpen: false }).slice(-3), ["sh", "-c", "x"]);
});

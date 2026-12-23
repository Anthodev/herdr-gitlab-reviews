import { test } from "node:test";
import assert from "node:assert/strict";
import { nextState } from "../mods/gitlab-reviews/changes.js";

const HOST = "gitlab.com", CFG = { includeDrafts: true, includeReviewRequests: true, labels: [], excludeLabels: [] };
const mr = (iid, o = {}) => ({
  key: `g/p!${iid}`, iid, project: "g/p", title: `MR ${iid}`, url: `https://gitlab.com/g/p/-/merge_requests/${iid}`,
  author: "me", target: "main", draft: false, conflicts: false, pipeline: "success", reviewers: [], approvedBy: [], approvedByMe: false, again: false,
  mergeStatus: "MERGEABLE", mergeError: null, mergeAfter: null, autoMerge: false, rebasing: false, train: null, approvalsRequired: 0, approvalsLeft: 0, openThreads: 0, ...o,
});
const running = { pipeline: "running", mergeStatus: "CI_STILL_RUNNING" };
const look = (state, mrs, cfg = CFG, host = HOST) => nextState(state, host, cfg, mrs, "me");
const iids = (s) => s.changed.map((c) => c.iid);

test("the first look records, a move to another group counts", () => {
  const first = look(null, [mr("1", running), mr("2")]);
  assert.deepEqual(iids(first), []);
  assert.deepEqual(iids(look(first, [mr("1", { ...running, pipeline: "pending" }), mr("2")])), []);
  assert.deepEqual(iids(look(first, [mr("1"), mr("2")])), ["1"]);
});

test("a check GitLab runs by itself is not a change", () => {
  const checking = look(look(null, [mr("1")]), [mr("1", { mergeStatus: "CHECKING" })]);
  assert.deepEqual(iids(checking), []);
  assert.deepEqual(iids(look(checking, [mr("1")])), []);
});

test("a new merge request counts when it needs you, even after an empty list", () => {
  assert.deepEqual(iids(look(look(null, []), [mr("1"), mr("2", running)])), ["1"]);
});

test("a change stays until it is seen, once, and goes with its merge request", () => {
  const moved = look(look(null, [mr("1", running)]), [mr("1")]);
  assert.deepEqual(iids(look(moved, [mr("1")])), ["1"]);
  assert.deepEqual(iids(look(moved, [mr("1", running)])), ["1"]);
  assert.deepEqual(iids(look(moved, [], CFG, "other.example")), ["1"]);
  assert.deepEqual(iids(look(moved, [])), []);
  assert.deepEqual(iids(look({ ...moved, changed: [] }, [mr("1")])), []);
});

test("other listing settings start over", () => {
  assert.deepEqual(iids(look(look(null, []), [mr("1")], { ...CFG, labels: ["x"] })), []);
});

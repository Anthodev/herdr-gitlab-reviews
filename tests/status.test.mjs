import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve, groupAll, pipelineFact } from "../mods/gitlab-reviews/status.js";

const MERGE = ["UNCHECKED", "CHECKING", "MERGEABLE", "COMMITS_STATUS", "CI_MUST_PASS", "CI_STILL_RUNNING", "DISCUSSIONS_NOT_RESOLVED", "DRAFT_STATUS", "NOT_OPEN", "NOT_APPROVED", "BLOCKED_STATUS", "EXTERNAL_STATUS_CHECKS", "PREPARING", "JIRA_ASSOCIATION", "MISSING_LINKED_WORK_ITEM", "CONFLICT", "NEED_REBASE", "APPROVALS_SYNCING", "LOCKED_PATHS", "LOCKED_LFS_FILES", "MERGE_TIME", "SECURITY_POLICIES_VIOLATIONS", "SECURITY_POLICY_PIPELINE_CHECK", "TITLE_NOT_MATCHING", "REQUESTED_CHANGES"];
const PIPELINE = ["created", "waiting_for_resource", "preparing", "waiting_for_callback", "pending", "running", "failed", "success", "canceling", "canceled", "skipped", "manual", "scheduled", null];
const REVIEW = ["UNREVIEWED", "REVIEWED", "REQUESTED_CHANGES", "APPROVED", "UNAPPROVED", "REVIEW_STARTED", "REVIEW_FAILED"];

const by = (username, state) => ({ username, state });
const mr = (o = {}) => ({
  iid: "1", author: "me", target: "main", updatedAt: "2026-12-10T00:00:00Z", draft: false, conflicts: false, pipeline: "success", reviewers: [], approvedBy: [], approvedByMe: false, again: false,
  mergeStatus: "MERGEABLE", mergeError: null, mergeAfter: null, autoMerge: false, rebasing: false, train: null, approvalsRequired: 0, approvalsLeft: 0, openThreads: 0, ...o,
});
const theirs = (o = {}, state = "UNREVIEWED") => mr({ author: "bob", reviewers: [by("me", state)], ...o });
const ids = (o) => resolve(o, "me").all.map((s) => s.id);

test("every GitLab value has its status, icon and explanation", () => {
  const raw = { DRAFT_STATUS: { draft: true }, CI_MUST_PASS: { pipeline: "failed" } };
  const cases = [
    ...MERGE.flatMap((mergeStatus) => [mr({ mergeStatus, ...raw[mergeStatus] }), theirs({ mergeStatus, ...raw[mergeStatus] })]),
    ...PIPELINE.flatMap((pipeline) => ["CI_MUST_PASS", "CI_STILL_RUNNING"].map((mergeStatus) => mr({ pipeline, mergeStatus }))),
    ...REVIEW.flatMap((s) => [mr({ mergeStatus: "NOT_APPROVED", reviewers: [by("bob", s)] }), theirs({ mergeStatus: "NOT_APPROVED" }, s)]),
    mr({ mergeError: "hook failed" }), mr({ rebasing: true }), mr({ train: 0 }), mr({ autoMerge: true }), mr({ mergeStatus: "MERGE_TIME", mergeAfter: "2026-12-24T18:00:00Z" }),
  ];
  for (const m of cases) for (const s of resolve(m, "me").all) {
    assert.notEqual(s.id, "unknown", JSON.stringify(m));
    assert.doesNotMatch(s.why, /undefined|null|\{/, s.id);
    assert.ok(existsSync(new URL(`../mods/gitlab-reviews/${s.icon}.svg`, import.meta.url)), `${s.icon}.svg`);
  }
  for (const p of PIPELINE) assert.ok(existsSync(new URL(`../mods/gitlab-reviews/${pipelineFact(p).icon}.svg`, import.meta.url)));
  assert.deepEqual(ids(mr({ mergeStatus: "NEW_VALUE" })), ["unknown"]);
  assert.equal(pipelineFact("odd_state").tone, "off");
});

test("the most actionable first", () => {
  assert.deepEqual(ids(mr({ conflicts: true, mergeStatus: "CONFLICT", pipeline: "failed", openThreads: 2 })), ["conflict", "ci.failed", "threads"]);
  assert.deepEqual(ids(mr({ reviewers: [by("bob", "UNREVIEWED")] })), ["waitReview", "ready"]);
  assert.deepEqual(ids(mr({ autoMerge: true })), ["auto"], "auto-merge is on: not Ready");
  assert.equal(ids(theirs({ conflicts: true }))[0], "my.UNREVIEWED", "a reviewer reviews first");
  assert.equal(ids(theirs({ again: true }))[0], "my.again");
  assert.equal(ids(theirs({ again: true, approvedByMe: true }))[0], "my.APPROVED");
  assert.equal(resolve(theirs({ pipeline: "failed" }, "REVIEWED"), "me").group, "others", "only the author fixes a pipeline");
  for (const o of [{ pipeline: "failed" }, { mergeError: "hook failed" }]) assert.equal(resolve(theirs(o, "APPROVED"), "me").group, "approved", "you approved it: you wait for nothing");
  assert.equal(resolve(theirs({ train: 0 }, "APPROVED"), "me").group, "gitlab");
  assert.equal(resolve(mr({ pipeline: "failed" }), "me").group, "you");
});

test("without the merge facts, it never says Ready", () => {
  assert.deepEqual(ids(mr({ mergeStatus: null })), ["unknown"]);
  assert.deepEqual(ids(mr({ mergeStatus: null, pipeline: "failed" })), ["ci.failed"]);
  assert.deepEqual(ids(mr({ mergeStatus: null, pipeline: null, reviewers: [by("bob", "UNREVIEWED")] })), ["waitReview"]);
});

test("groups: needs you oldest first with Ready on top, drafts apart, empty ones left out", () => {
  const at = (iid, day, o) => mr({ iid, updatedAt: `2026-12-${day}T00:00:00Z`, ...o }), failed = { pipeline: "failed" };
  const groups = groupAll([at("1", 12, failed), at("2", 11, failed), at("3", 13), at("4", 10, { draft: true, ...failed }), at("5", 10, { reviewers: [by("bob", "UNREVIEWED")] }), at("6", 11, { reviewers: [by("bob", "UNREVIEWED")] })], "me");
  assert.deepEqual(groups.map((g) => [g.id, g.items.map((x) => x.m.iid)]), [["you", ["3", "2", "1"]], ["others", ["6", "5"]], ["draft", ["4"]]]);
});

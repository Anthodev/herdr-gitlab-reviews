// A merge request → its status in a word, its other problems, and the group it belongs to (pure).

// The order IS the priority: the first status that applies is the one shown.
// [id, icon, tone, whose turn, label, explanation, explanation for a reviewer]
// "my.*": your own part as a reviewer. Whatever only the author can do is never a reviewer's turn.
const STATUS = [
  // over, or already happening
  ["notOpen", "ban", "off", "others", "Closed", "It is no longer open."],
  ["mergeError", "alert", "bad", "you", "Merge error", "GitLab could not merge it: {error}"],
  ["rebasing", "loader", "busy", "gitlab", "Rebasing", "GitLab is rebasing it onto {target}."],
  ["train", "train", "busy", "gitlab", "Train", "Position {train}. It merges when its train pipeline passes."],
  // your part as a reviewer
  ["my.draft", "pencil", "off", "others", "Draft", "{author} is still working on it."],
  ["my.again", "eye", "warn", "you", "Re-review", "{author} asks you to look again."],
  ["my.REVIEW_STARTED", "eye", "warn", "you", "Reviewing", "Your comments are not submitted yet."],
  ["my.REVIEW_FAILED", "alert", "warn", "you", "Re-review", "Your review ended in an error. Submit it again."],
  ["my.UNAPPROVED", "eye", "warn", "you", "Re-review", "Your approval was removed. Review it again."],
  ["my.UNREVIEWED", "eye", "warn", "you", "Review", "{author} asks for your review."],
  ["my.REQUESTED_CHANGES", "diff", "off", "others", "Waiting", "Waiting for {author} to address your comments."],
  ["my.REVIEWED", "comment", "off", "others", "Waiting", "Waiting for {author} to answer."],
  ["my.APPROVED", "pass", "ok", "others", "Approved", "Nothing left for you to do."],
  // the author can fix it
  ["conflict", "conflict", "bad", "you", "Conflicts", "It conflicts with {target}. Merge or rebase, then push.", "It conflicts with {target}."],
  ["changes", "diff", "warn", "you", "Changes", "{who} asked for changes."],
  ["ci.failed", "fail", "bad", "you", "CI failed", "The last pipeline failed."],
  ["policy", "shield", "bad", "you", "Policy", "It breaks a security policy."],
  ["rebase", "up", "warn", "you", "Rebase", "It is behind {target}. A rebase is required."],
  ["threads", "comment", "warn", "you", "Threads", "{open} still open."],
  ["reviewed", "comment", "warn", "you", "Reviewed", "{who} left a review without approving."],
  ["commits", "branch", "warn", "you", "No commits", "The source branch is missing or has no commits."],
  ["title", "pencil", "warn", "you", "Title", "The title does not match the project's format."],
  ["jira", "link", "warn", "you", "No Jira", "The title or description must name a Jira issue."],
  ["workItem", "link", "warn", "you", "No work item", "A linked work item is required."],
  ["ci.manual", "play", "manual", "you", "CI manual", "The pipeline stops at a manual job."],
  ["ci.canceled", "ban", "warn", "you", "CI canceled", "The pipeline was canceled and has to pass."],
  ["ci.skipped", "skip", "warn", "you", "CI skipped", "The pipeline was skipped and has to pass."],
  ["ci.none", "none", "warn", "you", "No CI", "No pipeline yet, and one has to pass."],
  ["ci.success", "refresh", "warn", "you", "CI outdated", "It passed, but GitLab wants a newer one."],
  ["reviewError", "alert", "warn", "you", "Review error", "The review by {who} ended in an error."],
  ["noReviewer", "invite", "warn", "you", "No reviewer", "{left} needed and nobody is asked."],
  ["draft", "pencil", "off", "you", "Draft", "Mark it as ready when you are done."],
  // somebody else has to act
  ["blocked", "lock", "warn", "others", "Blocked", "The merge request it depends on has to merge first."],
  ["paths", "lock", "warn", "others", "Locked", "Someone locked files it changes."],
  ["lfs", "lock", "warn", "others", "Locked", "Someone locked LFS files it changes."],
  ["external", "plug", "warn", "others", "Checks", "An external status check has not passed."],
  ["reviewing", "eye", "off", "others", "In review", "{who} started a review."],
  ["unapproved", "clock", "off", "others", "Unapproved", "{who} removed their approval."],
  ["waitReview", "clock", "off", "others", "Waiting", "Asked {who}."],
  ["moreApprovals", "person", "off", "others", "Approvals", "{left} still needed."],
  // GitLab has to finish
  ["mergeTime", "clock", "busy", "gitlab", "Scheduled", "It cannot merge before {time}."],
  ["auto", "bolt", "busy", "gitlab", "Auto-merge", "It merges by itself once every check passes."],
  ["policyCi", "shield", "busy", "gitlab", "Policy CI", "The security policy's pipeline has to pass."],
  ["ci.running", "loader", "busy", "gitlab", "CI running", "Nothing to do until it ends."],
  ["ci.pending", "clock", "busy", "gitlab", "CI pending", "Its jobs wait for a runner."],
  ["ci.created", "clock", "busy", "gitlab", "CI created", "It has not started yet."],
  ["ci.preparing", "clock", "busy", "gitlab", "CI preparing", "It is about to start."],
  ["ci.waiting_for_resource", "clock", "busy", "gitlab", "CI queued", "It waits for a resource used by another pipeline."],
  ["ci.waiting_for_callback", "clock", "busy", "gitlab", "CI on hold", "It waits for an external callback."],
  ["ci.scheduled", "clock", "busy", "gitlab", "CI scheduled", "A delayed job starts later."],
  ["ci.canceling", "ban", "busy", "gitlab", "CI canceling", "Its jobs are stopping."],
  ["syncing", "refresh", "busy", "gitlab", "Syncing", "GitLab is recounting the approvals."],
  ["preparing", "clock", "busy", "gitlab", "Preparing", "GitLab is still building the diff."],
  ["checking", "loader", "busy", "gitlab", "Checking", "GitLab is checking if it can merge."],
  ["unchecked", "help", "off", "gitlab", "Unchecked", "GitLab checks it when the page is opened."],
  ["ready", "merge", "ok", "you", "Ready", "GitLab can merge it now.", "{author} can merge it."],
  ["unknown", "help", "off", "others", "Unknown", "GitLab says {raw}."],
].map(([id, icon, tone, turn, text, why, theirWhy = why], rank) => ({ id, icon, tone, turn, text, why, theirWhy, rank }));
const BY_ID = Object.fromEntries(STATUS.map((s) => [s.id, s]));

// GitLab's DetailedMergeStatus → a status id, or null when the other fields say more.
const MERGE_STATUS = {
  UNCHECKED: "unchecked", CHECKING: "checking", MERGEABLE: "ready", COMMITS_STATUS: "commits", CI_MUST_PASS: null, CI_STILL_RUNNING: null,
  DISCUSSIONS_NOT_RESOLVED: "threads", DRAFT_STATUS: null, NOT_OPEN: "notOpen", NOT_APPROVED: null, BLOCKED_STATUS: "blocked",
  EXTERNAL_STATUS_CHECKS: "external", PREPARING: "preparing", JIRA_ASSOCIATION: "jira", MISSING_LINKED_WORK_ITEM: "workItem", CONFLICT: "conflict",
  NEED_REBASE: "rebase", APPROVALS_SYNCING: "syncing", LOCKED_PATHS: "paths", LOCKED_LFS_FILES: "lfs", MERGE_TIME: "mergeTime",
  SECURITY_POLICIES_VIOLATIONS: "policy", SECURITY_POLICY_PIPELINE_CHECK: "policyCi", TITLE_NOT_MATCHING: "title", REQUESTED_CHANGES: null,
};
// The review state behind a status that names reviewers.
const WHO = { changes: "REQUESTED_CHANGES", reviewed: "REVIEWED", waitReview: "UNREVIEWED", reviewing: "REVIEW_STARTED", unapproved: "UNAPPROVED", reviewError: "REVIEW_FAILED" };

export const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

function fill(text, m, id) {
  const who = m.reviewers.filter((r) => r.state === WHO[id]).map((r) => `@${r.username}`);
  const at = m.mergeAfter ? new Date(m.mergeAfter) : null;
  const v = {
    author: `@${m.author}`, target: m.target, who: who.join(", ") || "A reviewer", open: plural(m.openThreads, "thread"),
    left: m.approvalsLeft ? plural(m.approvalsLeft, "approval") : "An approval", train: (m.train ?? 0) + 1, error: m.mergeError,
    time: at ? at.toString().slice(4, 21) : "its set time", raw: m.mergeStatus ?? "nothing about merging it",
  };
  return text.replace(/\{(\w+)\}/g, (_, k) => v[k]);
}

// Every status that applies to one of gitlab.js's rows, the first being the one to show:
// { primary, others (worth an icon), all, group }. me: your username.
export function resolve(m, me) {
  const mine = m.reviewers.find((r) => r.username === me)?.state;
  const own = m.author === me || !mine; // an assignee owns it too
  const others = m.reviewers.filter((r) => r.username !== me), has = (s) => others.some((r) => r.state === s);
  const found = new Set(), add = (id, when) => { if (when) found.add(BY_ID[id] ?? BY_ID.unknown); };
  const status = m.mergeStatus;

  if (status === "NOT_OPEN") add("notOpen", true);
  else {
    const merging = Boolean(m.mergeError || m.rebasing || m.train !== null || m.autoMerge);
    add("mergeError", m.mergeError);
    add("rebasing", m.rebasing);
    add("train", m.train !== null);
    add("auto", m.autoMerge);
    add(own ? "draft" : "my.draft", m.draft);
    if (!own) add((m.approvedByMe && "my.APPROVED") || (m.again && "my.again") || `my.${mine}`, true);
    add("conflict", m.conflicts);
    add("changes", has("REQUESTED_CHANGES") || (status === "REQUESTED_CHANGES" && mine !== "REQUESTED_CHANGES"));
    add("threads", m.openThreads > 0);
    add("reviewed", own && has("REVIEWED") && !(m.approvedBy.length && !m.approvalsLeft));
    add("reviewError", own && has("REVIEW_FAILED"));
    if (status === "NOT_APPROVED" || (own && others.length && !m.approvedBy.length)) {
      const asked = ["unapproved", "reviewing", "waitReview"].find((id) => has(WHO[id]));
      add(asked ?? (m.reviewers.length ? "moreApprovals" : "noReviewer"), asked || status === "NOT_APPROVED" || m.approvalsLeft);
    }
    // A pipeline that ended without failing only matters when GitLab holds the merge for it.
    add(`ci.${m.pipeline ?? "none"}`, (status ?? "").startsWith("CI_") || ![null, "success", "skipped", "canceled", "manual"].includes(m.pipeline));
    if (status && MERGE_STATUS[status] !== null) add(MERGE_STATUS[status], !(merging && status === "MERGEABLE"));
    add("unknown", !found.size);
  }

  const sorted = [...found].sort((a, b) => a.rank - b.rank);
  const turn = (s) => (!own && s.turn === "you" && !s.id.startsWith("my.") ? "others" : s.turn);
  const all = sorted.map((s) => ({ id: s.id, icon: s.icon, tone: s.tone, rank: s.rank, text: s.text, why: fill(own ? s.why : s.theirWhy, m, s.id) }));
  return {
    primary: all[0],
    // The row's end already tells the threads and the pipeline.
    others: all.slice(1).filter((s) => s.id !== "threads" && !s.id.startsWith("ci.") && (["bad", "warn"].includes(s.tone) || s.id.endsWith("draft") || ["auto", "ready"].includes(s.id))),
    all,
    group: m.draft ? "draft" : turn(sorted[0]),
  };
}

// The pipeline's icon at the end of a row: quiet unless it passed, failed or runs.
export function pipelineFact(status) {
  if (!status) return { icon: "none", tone: "off", tip: "No pipeline" };
  const tip = `Pipeline ${status.replace(/_/g, " ")}`;
  if (status === "success") return { icon: "pass", tone: "ok", tip };
  const s = BY_ID[`ci.${status}`] ?? BY_ID.unknown;
  return { icon: s.icon, tone: ["bad", "busy"].includes(s.tone) ? s.tone : "off", tip };
}

export const GROUPS = [["you", "Needs you"], ["gitlab", "In progress"], ["others", "Waiting on others"], ["draft", "Drafts"]];

// Ready first (one click away), then by priority. What needs you: oldest first. The rest: latest first.
// ponytail: by last update, not by when it became your turn (notes would tell).
function order(a, b) {
  const byDate = String(a.m.updatedAt ?? "").localeCompare(String(b.m.updatedAt ?? ""));
  return Number(b.r.primary.id === "ready") - Number(a.r.primary.id === "ready") || a.r.primary.rank - b.r.primary.rank || (a.r.group === "you" ? byDate : -byDate);
}

// Merge requests → [{ id, label, items: [{ m, r }] }] as drawn, without the empty groups.
export function groupAll(mrs, me) {
  const items = mrs.map((m) => ({ m, r: resolve(m, me) }));
  return GROUPS.map(([id, label]) => ({ id, label, items: items.filter((x) => x.r.group === id).sort(order) })).filter((g) => g.items.length);
}

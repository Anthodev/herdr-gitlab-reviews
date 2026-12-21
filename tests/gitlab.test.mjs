import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRemote, displayTitle, groupAll, buildQuery, graphqlArgs, approveArgs, noteArgs, fromResponse, filterMrs, inView, counts, glabError, ago, pipelineInfo } from "../mods/gitlab-reviews/gitlab.js";

test("parseRemote: ssh, scp, https, ports, subgroups", () => {
  assert.deepEqual(parseRemote("git@gitlab.com:group/proj.git"), { host: "gitlab.com", path: "group/proj" });
  assert.deepEqual(parseRemote("ssh://git@git.corp.io:2222/a/b/c.git"), { host: "git.corp.io", path: "a/b/c" });
  assert.deepEqual(parseRemote("https://GitLab.example.com/team/app"), { host: "gitlab.example.com", path: "team/app" });
  assert.deepEqual(parseRemote("https://user:tok@gitlab.com/g/p.git/"), { host: "gitlab.com", path: "g/p" });
  assert.equal(parseRemote(""), null);
  assert.equal(parseRemote("/local/path"), null);
  assert.equal(parseRemote("git@host:single"), null);
});

test("buildQuery: projectPath only in the project scope, reviews optional", () => {
  const p = buildQuery({ scope: "project", includeReviewRequests: true });
  assert.match(p, /\$projectPath: String!/);
  assert.match(p, /reviews: reviewRequestedMergeRequests\(state: opened, first: 50, sort: UPDATED_DESC, projectPath: \$projectPath\)/);
  const a = buildQuery({ scope: "all", includeReviewRequests: false });
  assert.doesNotMatch(a, /projectPath/);
  assert.doesNotMatch(a, /reviewRequested/);
  assert.match(a, /headPipeline \{ status \}/);
});

test("argv builders", () => {
  assert.deepEqual(graphqlArgs("h", "Q", { projectPath: "g/p" }), ["api", "graphql", "--hostname", "h", "-f", "query=Q", "-f", "projectPath=g/p"]);
  assert.deepEqual(graphqlArgs("", "Q"), ["api", "graphql", "-f", "query=Q"]);
  const mr = { project: "g/sub/p", iid: "7" };
  assert.deepEqual(approveArgs("h", mr), ["api", "-X", "POST", "--hostname", "h", "projects/g%2Fsub%2Fp/merge_requests/7/approve"]);
  assert.equal(approveArgs("h", mr, false).at(-1), "projects/g%2Fsub%2Fp/merge_requests/7/unapprove");
  assert.deepEqual(noteArgs("h", mr, "@file hi").slice(-3), ["projects/g%2Fsub%2Fp/merge_requests/7/notes", "-f", "body=@file hi"]);
});

const node = (iid, extra = {}) => ({
  iid: String(iid), title: `MR ${iid}`, webUrl: `https://h/g/p/-/merge_requests/${iid}`, draft: false,
  sourceBranch: `b${iid}`, targetBranch: "main", updatedAt: `2026-12-1${iid}T00:00:00Z`,
  project: { fullPath: "g/p" }, sourceProject: { fullPath: "g/p" }, author: { username: "me", name: "Me", avatarUrl: "/uploads/-/system/user/avatar/1/avatar.png" },
  labels: { nodes: [] }, headPipeline: { status: "SUCCESS" }, approved: false, approvedBy: { nodes: [] },
  userPermissions: { canApprove: true, createNote: true }, ...extra,
});

test("fromResponse merges roles and sorts by update", () => {
  const json = { data: { currentUser: {
    username: "me",
    authored: { nodes: [node(1), node(3)] },
    assigned: { nodes: [node(3), node(2, { author: { username: "bob", name: "Bob" }, approvedBy: { nodes: [{ username: "me" }] } })] },
    reviews: { nodes: [node(2, { author: { username: "bob", name: "Bob" } })] },
  } } };
  const { user, mrs } = fromResponse(json);
  assert.equal(user, "me");
  assert.deepEqual(mrs.map((m) => m.iid), ["3", "2", "1"]);
  assert.deepEqual(mrs[0].roles, ["author", "assignee"]);
  assert.deepEqual(mrs[1].roles, ["assignee", "reviewer"]);
  assert.equal(mrs[1].approvedByMe, true);
  assert.equal(mrs[0].pipeline, "success");
  assert.deepEqual(counts(mrs), { all: 3, created: 2, assigned: 1 });
  assert.deepEqual(inView(mrs, "assigned").map((m) => m.iid), ["2"], "self-assigned 3 stays in Created only");
  assert.deepEqual(groupAll(mrs).map((g) => [g.id, g.mrs.map((m) => m.iid)]), [["created", ["3", "1"]], ["assigned", ["2"]]]);
  assert.deepEqual(inView(mrs, "all").map((m) => m.iid), ["3", "1", "2"]);
  assert.deepEqual(groupAll(mrs.filter((m) => m.iid !== "2")).map((g) => g.id), ["created"]);
  assert.equal(mrs[0].authorAvatar, "/uploads/-/system/user/avatar/1/avatar.png");
  assert.equal(mrs[1].authorAvatar, null);
  assert.match(buildQuery({ scope: "all" }), /author \{ username name avatarUrl \}/);
});

test("approved merge requests go last in their group, in conflict or not", () => {
  const bob = { author: { username: "bob", name: "Bob" } };
  const { mrs } = fromResponse({ data: { currentUser: {
    username: "me",
    authored: { nodes: [node(1), node(2, { approved: true }), node(3), node(0, { approved: true, conflicts: true })] },
    reviews: { nodes: [node(4, { ...bob, approvedBy: { nodes: [{ username: "me" }] } }), node(5, bob)] },
  } } });
  assert.equal(mrs.find((m) => m.iid === "4").approved, true, "approved by me counts, GitLab's rules aside");
  assert.deepEqual(groupAll(mrs).map((g) => g.mrs.map((m) => m.iid)), [["3", "1", "2", "0"], ["5", "4"]], "0: approved, last despite its conflict");
  assert.deepEqual(inView(mrs, "created").map((m) => m.iid), ["3", "1", "2", "0"]);
  assert.deepEqual(inView(mrs, "assigned").map((m) => m.iid), ["5", "4"]);
  assert.deepEqual(inView(mrs.filter((m) => m.roles.includes("author")), "assigned"), []);
  assert.match(buildQuery({ scope: "all" }), /approved approvedBy/);
});

test("your turn: feedback on yours, asked again on theirs; first, oldest first, unless approved", () => {
  const rev = (username, reviewState) => ({ reviewers: { nodes: [{ username, mergeRequestInteraction: { reviewState } }] } });
  const asked = { notes: { nodes: [{ author: { username: "me" }, systemNoteMetadata: { action: "requested_changes" } }] } };
  const commented = { notes: { nodes: [{ reviewId: "gid://gitlab/Review/1", author: { username: "me" }, systemNoteMetadata: null }] } };
  const bob = { author: { username: "bob", name: "Bob" } };
  const { mrs } = fromResponse({ data: { currentUser: {
    username: "me",
    authored: { nodes: [node(1, rev("bob", "REQUESTED_CHANGES")), node(2, rev("bob", "UNREVIEWED")), node(6, rev("bob", "REVIEWED")), node(7, { approved: true, ...rev("bob", "REVIEWED") })] },
    assigned: { nodes: [node(3, { ...bob, ...rev("me", "UNREVIEWED") })] },
    reviews: { nodes: [node(3, { ...bob, ...rev("me", "UNREVIEWED"), ...asked }), node(4, { ...bob, ...rev("me", "REQUESTED_CHANGES"), ...asked }), node(5, { ...bob, ...rev("me", "UNREVIEWED") }),
      node(8, { ...bob, ...rev("me", "UNREVIEWED"), ...commented }), node(9, { ...bob, ...rev("me", "UNREVIEWED"), ...asked, approvedBy: { nodes: [{ username: "me" }] } })] },
  } } });
  assert.deepEqual(mrs.filter((m) => m.yourTurn).map((m) => m.iid).sort(), ["1", "3", "6", "8"], "4 still waits on bob, 5 never reviewed, 7 and 9 approved; 3 came first without notes");
  assert.deepEqual(groupAll(mrs).map((g) => g.mrs.map((m) => m.iid)), [["1", "6", "2", "7"], ["3", "8", "5", "4", "9"]]);
  const q = buildQuery({ scope: "all", includeReviewRequests: true });
  assert.equal(q.match(/notes\(/g).length, 1);
  assert.ok(q.indexOf("notes(") > q.indexOf("reviews:"), "notes only on the review requests");
});

test("a failed pipeline goes first, before your turns, oldest first, approved or not", () => {
  const failed = { headPipeline: { status: "FAILED" } };
  const asked = { reviewers: { nodes: [{ username: "bob", mergeRequestInteraction: { reviewState: "REQUESTED_CHANGES" } }] } };
  const { mrs } = fromResponse({ data: { currentUser: {
    username: "me",
    authored: { nodes: [node(1), node(2, failed), node(3, { approved: true, ...failed }), node(4, { approved: true }), node(5, asked)] },
  } } });
  assert.deepEqual(groupAll(mrs)[0].mrs.map((m) => m.iid), ["2", "3", "5", "1", "4"]);
});

test("fromResponse surfaces GraphQL errors and missing user", () => {
  assert.throws(() => fromResponse({ errors: [{ message: "boom" }] }), /boom/);
  assert.throws(() => fromResponse({ data: { currentUser: null } }), /glab auth status/);
});

test("filterMrs: drafts and labels", () => {
  const mk = (iid, draft, labels) => ({ iid, draft, labels: labels.map((title) => ({ title })) });
  const mrs = [mk(1, false, ["Review"]), mk(2, true, ["review"]), mk(3, false, ["wip"]), mk(4, false, [])];
  const ids = (cfg) => filterMrs(mrs, { includeDrafts: true, labels: [], excludeLabels: [], ...cfg }).map((m) => m.iid);
  assert.deepEqual(ids({}), [1, 2, 3, 4]);
  assert.deepEqual(ids({ includeDrafts: false }), [1, 3, 4]);
  assert.deepEqual(ids({ labels: ["REVIEW"] }), [1, 2]);
  assert.deepEqual(ids({ excludeLabels: ["wip"] }), [1, 2, 4]);
});

test("displayTitle drops the draft marker of drafts only", () => {
  assert.equal(displayTitle({ draft: true, title: "Draft: Rework cache" }), "Rework cache");
  assert.equal(displayTitle({ draft: true, title: "[Draft] x" }), "x");
  assert.equal(displayTitle({ draft: true, title: "(draft) y" }), "y");
  assert.equal(displayTitle({ draft: true, title: "WIP: z" }), "z");
  assert.equal(displayTitle({ draft: true, title: "Draft:" }), "Draft:");
  assert.equal(displayTitle({ draft: false, title: "Draft: kept" }), "Draft: kept");
  assert.equal(displayTitle({ draft: true, title: "Drafting docs" }), "Drafting docs");
});

test("glabError, ago, pipelineInfo", () => {
  assert.match(glabError({ code: 1, stderr: "glab: 401 Unauthorized" }), /glab auth login`/);
  assert.equal(glabError({ code: 1, stderr: "401" }, "git.corp.io"), "glab is not logged in to git.corp.io: run `glab auth login --hostname git.corp.io`");
  // glab missing: actions.js's own sentence, though it mentions `glab auth login`.
  assert.match(glabError({ code: 127, stderr: "`glab` was not found: install glab and run `glab auth login`" }, "gitlab.com"), /was not found/);
  assert.match(glabError({ code: 1, stderr: "403 Forbidden insufficient_scope" }), /scope `api`/);
  assert.equal(glabError({ code: 3, stderr: "" }), "glab failed (exit 3)");
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(ago("2026-12-16T11:59:30Z", now), "now");
  assert.equal(ago("2026-12-16T09:00:00Z", now), "3h");
  assert.equal(ago("2026-12-10T12:00:00Z", now), "6d");
  assert.equal(ago(null, now), "");
  assert.deepEqual(pipelineInfo("failed"), ["Pipeline failed", "bad"]);
  assert.equal(pipelineInfo(null), null);
  assert.equal(pipelineInfo("odd_state")[1], "off");
});

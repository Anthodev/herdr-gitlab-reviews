import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRemote, parseTitle, buildQuery, buildFactsQuery, missingFields, graphqlArgs, approveArgs, mergeArgs, autoMergeArgs, rebaseArgs, readyArgs, retryArgs, mrArgs, canMergeNow, canAutoMerge, canRebase, canMarkReady, discussionsArgs, resolveArgs, replyArgs, openThreads, noteArgs, usersArgs, usersFrom, mentionAt, fitsSearch, fromResponse, filterMrs, inView, counts, glabError, ago } from "../mods/gitlab-reviews/gitlab.js";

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
  assert.match(a, /headPipeline \{ status warnings \}/);
  for (const q of [buildQuery, buildFactsQuery]) assert.equal(q({ scope: "all", includeReviewRequests: true, maxPerList: 10 }).match(/first: 10,/g).length, 3);
});

test("argv builders", () => {
  assert.deepEqual(graphqlArgs("h", "Q", { projectPath: "g/p" }), ["api", "graphql", "--hostname", "h", "-f", "query=Q", "-f", "projectPath=g/p"]);
  assert.deepEqual(graphqlArgs("", "Q"), ["api", "graphql", "-f", "query=Q"]);
  const mr = { project: "g/sub/p", iid: "7" };
  assert.deepEqual(approveArgs("h", mr), ["api", "-X", "POST", "--hostname", "h", "projects/g%2Fsub%2Fp/merge_requests/7/approve"]);
  assert.deepEqual(approveArgs("h", { ...mr, sha: "abc" }).slice(-3), ["projects/g%2Fsub%2Fp/merge_requests/7/approve", "-f", "sha=abc"]);
  assert.equal(approveArgs("h", { ...mr, sha: "abc" }, false).at(-1), "projects/g%2Fsub%2Fp/merge_requests/7/unapprove");
  assert.deepEqual(noteArgs("h", mr, "@file hi").slice(-3), ["projects/g%2Fsub%2Fp/merge_requests/7/notes", "-f", "body=@file hi"]);
  assert.deepEqual(mergeArgs("h", { ...mr, sha: "abc" }), ["api", "-X", "PUT", "--hostname", "h", "projects/g%2Fsub%2Fp/merge_requests/7/merge", "-f", "sha=abc"]);
  assert.deepEqual(autoMergeArgs("h", { ...mr, sha: "abc" }).slice(-6), ["-f", "sha=abc", "-f", "auto_merge=true", "-f", "merge_when_pipeline_succeeds=true"]);
  assert.deepEqual(rebaseArgs("h", mr), ["api", "-X", "PUT", "--hostname", "h", "projects/g%2Fsub%2Fp/merge_requests/7/rebase"]);
  assert.deepEqual(readyArgs("h", mr).slice(-4), ["-f", "project=g/sub/p", "-f", "iid=7"]);
  assert.deepEqual(mrArgs("", mr), ["api", "projects/g%2Fsub%2Fp/merge_requests/7"]);
});

test("mentions: the @name before the caret, and its search", () => {
  const at = (s) => mentionAt(s.replace("|", ""), s.indexOf("|"));
  assert.deepEqual(at("hi @lor| there"), { start: 3, end: 7, search: "lor" });
  assert.deepEqual(at("@|"), { start: 0, end: 1, search: "" });
  assert.deepEqual(at("a\n(@a.marc|)"), { start: 3, end: 10, search: "a.marc" });
  assert.equal(at("é😀 @él|").start, 4); // UTF-16 offsets, as the text field's
  for (const s of ["me@corp|", "@lor |", "|@lor", "@@a|", "x/@a|"]) assert.equal(at(s), null, s);
  assert.deepEqual(usersArgs("h", "g/p", "@é").slice(-4), ["-f", "project=g/p", "-f", "search=@é"]);
  const found = ["alexis", "a.lo", "lorris", "b.lo", "c.lo", "d.lo"].map((username) => ({ username, name: username }));
  assert.deepEqual(usersFrom({ data: { project: { autocompleteUsers: found } } }, "LO").map((u) => u.username), ["lorris", "alexis", "a.lo", "b.lo", "c.lo"]);
  assert.deepEqual(usersFrom({ data: { project: null } }, "lo"), []);
  assert.ok(fitsSearch({ username: "lorris_prieur", name: "Lorris" }, "PRI"));
  assert.ok(!fitsSearch({ username: "edouard", name: "Edouard" }, "lor"));
});

test("a list GitLab cut is told, per view", () => {
  const list = { data: { currentUser: { username: "me" } } }, next = (hasNextPage) => ({ nodes: [], pageInfo: { hasNextPage } });
  const more = (authored, assigned, reviews) => fromResponse(list, { data: { currentUser: { authored: next(authored), assigned: next(assigned), reviews: next(reviews) } } }).more;
  assert.deepEqual(more(true, false, false), { all: true, created: true, assigned: false });
  assert.deepEqual(more(false, false, true), { all: true, created: false, assigned: true });
  assert.deepEqual(more(false, false, false), { all: false, created: false, assigned: false });
  assert.equal(fromResponse(list).more.all, false);
  assert.equal(buildFactsQuery({ scope: "all", includeReviewRequests: true }).match(/pageInfo/g).length, 3);
});

test("canMergeNow: the pipeline the settings ask for", () => {
  const can = (pipeline, pipelineWarnings = false) => ["any", "warnings", "passed"].map((p) =>
    canMergeNow({ canMerge: true, sha: "a", autoMerge: false, train: null, mergeStatus: "MERGEABLE", pipeline, pipelineWarnings }, p));
  assert.deepEqual(can("success"), [true, true, true]);
  assert.deepEqual(can("success", true), [true, true, false]);
  for (const s of ["failed", "running", "manual"]) assert.deepEqual(can(s, true), [true, false, false], s);
  assert.deepEqual(can(null), [true, true, true], "no pipeline");
});

test("threads: only the open ones, with their place in the diff", () => {
  const mr = { project: "g/p", iid: "7" };
  const note = { id: 5, author: { username: "bob" }, created_at: "2026-12-01T00:00:00Z", body: "why?", resolvable: true, resolved: false };
  const threads = openThreads([
    { id: "system", notes: [{ resolvable: false }] },
    { id: "done", notes: [{ resolvable: true, resolved: true }] },
    { id: "open", notes: [{ ...note, position: { new_path: "a.js", old_path: "b.js", new_line: null, old_line: 3 } }, { ...note, system: true }] },
    { id: "plain", notes: [note] },
  ]);
  assert.deepEqual(threads.map((t) => [t.id, t.where, t.notes.length]), [["open", "a.js:3", 1], ["plain", null, 1]]);
  assert.deepEqual(threads[1].notes, [{ id: 5, author: "bob", at: "2026-12-01T00:00:00Z", body: "why?" }]);
  assert.deepEqual(replyArgs("h", mr, "abc", "@x hi").slice(-3), ["projects/g%2Fp/merge_requests/7/discussions/abc/notes", "-f", "body=@x hi"]);
  assert.deepEqual(discussionsArgs("h", mr, 2), ["api", "--hostname", "h", "projects/g%2Fp/merge_requests/7/discussions?per_page=100&page=2"]);
  assert.deepEqual(resolveArgs("h", mr, "abc"), ["api", "-X", "PUT", "--hostname", "h", "projects/g%2Fp/merge_requests/7/discussions/abc", "-f", "resolved=true"]);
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
  assert.equal(mrs[0].authorAvatar, "/uploads/-/system/user/avatar/1/avatar.png");
  assert.equal(mrs[1].authorAvatar, null);
  assert.match(buildQuery({ scope: "all" }), /author \{ username name avatarUrl \}/);
});

test("again: you reviewed it and are asked once more", () => {
  const rev = (reviewState) => ({ author: { username: "bob" }, reviewers: { nodes: [{ username: "me", mergeRequestInteraction: { reviewState } }] } });
  const asked = { notes: { nodes: [{ author: { username: "me" }, systemNoteMetadata: { action: "requested_changes" } }] } };
  const commented = { notes: { nodes: [{ reviewId: "gid://gitlab/Review/1", author: { username: "me" }, systemNoteMetadata: null }] } };
  const { mrs } = fromResponse({ data: { currentUser: {
    username: "me",
    assigned: { nodes: [node(3, rev("UNREVIEWED"))] },
    reviews: { nodes: [node(3, { ...rev("UNREVIEWED"), ...asked }), node(4, { ...rev("REQUESTED_CHANGES"), ...asked }), node(5, rev("UNREVIEWED")), node(8, { ...rev("UNREVIEWED"), ...commented })] },
  } } });
  assert.deepEqual(mrs.filter((m) => m.again).map((m) => m.iid).sort(), ["3", "8"], "4 still waits on bob, 5 never reviewed; 3 came first without notes");
  const q = buildQuery({ scope: "all", includeReviewRequests: true });
  assert.equal(q.match(/notes\(/g).length, 1);
  assert.ok(q.indexOf("notes(") > q.indexOf("reviews:"), "notes only on the review requests");
});

test("the merge facts come from a second answer, and may be missing", () => {
  const list = { data: { currentUser: { username: "me", authored: { nodes: [node(1), node(2)] } } } };
  const facts = { data: { currentUser: { username: "me", authored: { nodes: [{ iid: "1", project: { fullPath: "g/p" }, detailedMergeStatus: "MERGEABLE", resolvableDiscussionsCount: 3, resolvedDiscussionsCount: 1, mergeTrainIndex: 0 }] } } } };
  const [two, one] = fromResponse(list, facts).mrs;
  assert.deepEqual([one.mergeStatus, one.openThreads, one.train], ["MERGEABLE", 2, 0]);
  assert.deepEqual([two.mergeStatus, two.openThreads, two.train], [null, 0, null]);
  assert.equal(fromResponse(list).mrs[0].mergeStatus, null);
  const cfg = { scope: "project", includeReviewRequests: true };
  assert.match(buildFactsQuery(cfg), /projectPath: \$projectPath\) \{ nodes \{ iid project \{ fullPath \} detailedMergeStatus /);
  const gone = missingFields({ code: 1, stdout: `{"errors":[{"message":"Field 'mergeTrainIndex' doesn't exist on type 'MergeRequest'"}]}` });
  assert.deepEqual(gone, ["mergeTrainIndex"]);
  assert.doesNotMatch(buildFactsQuery(cfg, new Set(gone)), /mergeTrainIndex/);
  assert.deepEqual(missingFields({ code: 1, stderr: "401" }), []);
});

test("the pipeline: its address, and a retry when it failed and you may", () => {
  const ci = { id: "gid://gitlab/Ci::Pipeline/42", path: "/fork/p/-/pipelines/42", retryable: true, project: { fullPath: "fork/p" }, userPermissions: { updatePipeline: true } };
  const of = (status, extra = {}) => fromResponse({ data: { currentUser: { username: "me", authored: { nodes: [node(1, { headPipeline: { status }, ci: { ...ci, ...extra } })] } } } }).mrs[0];
  const m = of("FAILED");
  assert.deepEqual([m.pipelineUrl, m.canRetry], ["https://h/fork/p/-/pipelines/42", true]);
  assert.deepEqual(retryArgs("h", m), ["api", "-X", "POST", "--hostname", "h", "projects/fork%2Fp/pipelines/42/retry"]);
  assert.equal(of("SUCCESS").canRetry, false);
  assert.equal(of("FAILED", { retryable: false }).canRetry, false);
  assert.equal(of("FAILED", { userPermissions: { updatePipeline: false } }).canRetry, false);
  const none = fromResponse({ data: { currentUser: { username: "me", authored: { nodes: [node(1, { headPipeline: null, ci: null })] } } } }).mrs[0];
  assert.deepEqual([none.pipelineUrl, none.canRetry], [null, false]);
  const [gone] = missingFields({ code: 1, stdout: "Field 'retryable' doesn't exist on type 'Pipeline'" });
  assert.match(gone, /^ci: /);
  assert.doesNotMatch(buildFactsQuery({ scope: "all" }, new Set([gone])), /headPipeline/);
});

test("canMergeNow: allowed, mergeable, at a known commit", () => {
  const ok = { userPermissions: { canMerge: true }, detailedMergeStatus: "MERGEABLE", diffHeadSha: "abc" };
  const can = (extra) => canMergeNow(fromResponse({ data: { currentUser: { username: "me", authored: { nodes: [node(1, { ...ok, ...extra })] } } } }).mrs[0]);
  assert.equal(can({}), true);
  assert.equal(can({ detailedMergeStatus: "UNCHECKED" }), true);
  for (const no of [{ userPermissions: { canMerge: false } }, { detailedMergeStatus: "NOT_APPROVED" }, { detailedMergeStatus: null }, { diffHeadSha: null }, { autoMergeEnabled: true }, { mergeTrainIndex: 0 }])
    assert.equal(can(no), false, JSON.stringify(no));
});

test("auto-merge, rebase, ready: when the status asks for it, and it is yours to do", () => {
  const mine = { diffHeadSha: "a", userPermissions: { canMerge: true }, can: { pushToSourceBranch: true, updateMergeRequest: true } };
  const of = (extra, list = "authored") => fromResponse({ data: { currentUser: { username: "me", [list]: { nodes: [node(1, { ...mine, ...extra })] } } } }).mrs[0];
  const running = { detailedMergeStatus: "CI_STILL_RUNNING", availableAutoMergeStrategies: ["merge_when_checks_pass"] };
  const on = { enableAutoMerge: true, mergeCi: "any" };
  assert.equal(canAutoMerge(of(running), on), true);
  assert.equal(canAutoMerge(of(running), { ...on, enableAutoMerge: false }), false);
  for (const mergeCi of ["warnings", "passed"]) assert.equal(canAutoMerge(of(running), { ...on, mergeCi }), false, mergeCi);
  for (const no of [{ availableAutoMergeStrategies: [] }, { detailedMergeStatus: "MERGEABLE" }, { autoMergeEnabled: true }, { draft: true }, { diffHeadSha: null }, { userPermissions: { canMerge: false } }])
    assert.equal(canAutoMerge(of({ ...running, ...no }), on), false, JSON.stringify(no));
  const behind = { detailedMergeStatus: "NEED_REBASE" };
  assert.deepEqual([canRebase(of(behind)), canRebase(of(behind, "reviews")), canRebase(of({ ...behind, can: null })), canRebase(of({}))], [true, false, false, false]);
  assert.deepEqual([canMarkReady(of({ draft: true })), canMarkReady(of({ draft: true }, "reviews")), canMarkReady(of({}))], [true, false, false]);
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

test("parseTitle: draft marker, ticket, type and scope", () => {
  const p = (title, draft = false) => Object.values(parseTitle({ title, draft }));
  assert.deepEqual(p("Draft: LSV4-90 | feat: [tech] add x", true), ["LSV4-90", "tech", "add x"]);
  assert.deepEqual(p("SO-1 fix(api)!: y"), ["SO-1", "", "y"]);
  for (const t of ["[Draft] x", "(draft) x", "WIP: x"]) assert.deepEqual(p(t, true), ["", "", "x"]);
  assert.deepEqual(p("Draft: kept"), ["", "", "Draft: kept"]);
  assert.deepEqual(p("Draft:", true), ["", "", "Draft:"], "never empty");
  assert.deepEqual(p("Drafting docs", true), ["", "", "Drafting docs"]);
  assert.deepEqual(p("ABC-12"), ["", "", "ABC-12"]);
});

test("glabError, ago", () => {
  assert.match(glabError({ code: 1, stderr: "glab: 401 Unauthorized" }), /glab auth login`/);
  assert.equal(glabError({ code: 1, stderr: "401" }, "git.corp.io"), "glab is not logged in to git.corp.io: run `glab auth login --hostname git.corp.io`");
  assert.match(glabError({ code: 127, stderr: "`glab` was not found: install glab and run `glab auth login`" }, "gitlab.com"), /was not found/);
  assert.match(glabError({ code: 1, stderr: "403 Forbidden insufficient_scope" }), /scope `api`/);
  assert.match(glabError({ code: 1, stderr: "glab: 405 Method Not Allowed (HTTP 405)" }), /can't merge/);
  assert.match(glabError({ code: 1, stderr: "glab: SHA does not match HEAD of source branch: abc (HTTP 409)" }), /New commits/);
  assert.equal(glabError({ code: 3, stderr: "" }), "glab failed (exit 3)");
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(ago("2026-12-16T11:59:30Z", now), "now");
  assert.equal(ago("2026-12-16T09:00:00Z", now), "3h");
  assert.equal(ago("2026-12-10T12:00:00Z", now), "6d");
  assert.equal(ago(null, now), "");
});

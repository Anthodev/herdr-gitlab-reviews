import { isRateLimited, rateLimitText } from "./ratelimit.js";

export const VIEWS = [["all", "All"], ["created", "Created"], ["assigned", "Assigned"]];
export const PAGE = 50;

// A git remote URL → { host, path } (path: "group/sub/project"), or null.
// git@host:group/proj.git · ssh://git@host:2222/group/proj.git · https://host/group/proj(.git)
export function parseRemote(url) {
  const u = String(url ?? "").trim();
  if (!u) return null;
  let host, path;
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/\/)(.+)$/.exec(u);
  const full = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/\s]+@)?([^/:\s]+)(?::\d+)?\/(.+)$/i.exec(u);
  if (full) [, host, path] = full;
  else if (scp) [, host, path] = scp;
  else return null;
  path = path.replace(/\/+$/, "").replace(/\.git$/, "").replace(/^\/+/, "");
  if (!host || !path.includes("/")) return null;
  return { host: host.toLowerCase(), path };
}

export const projectId = (path) => encodeURIComponent(path);

const MR_FIELDS = `
  id iid title webUrl draft sourceBranch targetBranch updatedAt userNotesCount conflicts
  project { fullPath }
  sourceProject { fullPath }
  author { username name avatarUrl }
  labels { nodes { title color textColor } }
  headPipeline { status }
  approved approvedBy { nodes { username } }
  reviewers { nodes { username mergeRequestInteraction { reviewState } } }
  userPermissions { canApprove createNote }`;

// ponytail: the last 50 notes, a review of yours older than that is missed.
const MY_REVIEW_NOTES = `
  notes(last: 50) { nodes { reviewId author { username } systemNoteMetadata { action } } }`;

export function buildQuery({ scope, includeReviewRequests }) {
  const args = `state: opened, first: ${PAGE}, sort: UPDATED_DESC${scope === "project" ? ", projectPath: $projectPath" : ""}`;
  const list = (alias, field, more = "") => `${alias}: ${field}(${args}) { nodes { ${MR_FIELDS}${more} } }`;
  return `query${scope === "project" ? "($projectPath: String!)" : ""} {
  currentUser {
    username
    ${list("authored", "authoredMergeRequests")}
    ${list("assigned", "assignedMergeRequests")}
    ${includeReviewRequests ? list("reviews", "reviewRequestedMergeRequests", MY_REVIEW_NOTES) : ""}
  }
}`;
}

// argv for `glab api graphql`: every -f field other than query is a GraphQL variable.
export function graphqlArgs(host, query, vars = {}) {
  const a = ["api", "graphql"];
  if (host) a.push("--hostname", host);
  a.push("-f", `query=${query}`);
  for (const [k, v] of Object.entries(vars)) a.push("-f", `${k}=${v}`);
  return a;
}

export function approveArgs(host, mr, approve = true) {
  const a = ["api", "-X", "POST"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/${approve ? "approve" : "unapprove"}`);
  return a;
}

// -f is a raw string (no @file reading).
export function noteArgs(host, mr, body) {
  const a = ["api", "-X", "POST"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/notes`, "-f", `body=${body}`);
  return a;
}

// Yours: a reviewer requested changes or commented. Theirs: you did, and they ask you to review again.
function yourTurn(n, me) {
  const reviewers = n.reviewers?.nodes ?? [], state = (r) => r.mergeRequestInteraction?.reviewState;
  if (n.author?.username === me) return reviewers.some((r) => ["REQUESTED_CHANGES", "REVIEWED"].includes(state(r)));
  const askedAgain = reviewers.some((r) => r.username === me && state(r) === "UNREVIEWED"); // a new review request resets yours
  return askedAgain && (n.notes?.nodes ?? []).some((x) => x.author?.username === me && (x.reviewId || x.systemNoteMetadata?.action === "requested_changes"));
}

// One GraphQL node → a row. role: "author" | "assignee" | "reviewer".
export function normalizeMr(n, role, me) {
  const approvedBy = (n.approvedBy?.nodes ?? []).map((u) => u.username), approvedByMe = Boolean(me) && approvedBy.includes(me);
  return {
    key: `${n.project?.fullPath ?? "?"}!${n.iid}`,
    iid: String(n.iid),
    title: String(n.title ?? ""),
    url: n.webUrl ?? "",
    draft: Boolean(n.draft),
    branch: n.sourceBranch ?? "",
    target: n.targetBranch ?? "",
    updatedAt: n.updatedAt ?? null,
    notes: n.userNotesCount ?? 0,
    conflicts: Boolean(n.conflicts),
    project: n.project?.fullPath ?? "",
    sourceProject: n.sourceProject?.fullPath ?? n.project?.fullPath ?? "",
    author: n.author?.username ?? "",
    authorName: n.author?.name ?? n.author?.username ?? "",
    authorAvatar: n.author?.avatarUrl ?? null, // may be a path: avatar.js absoluteAvatar
    labels: (n.labels?.nodes ?? []).map((l) => ({ title: l.title, color: l.color ?? null, textColor: l.textColor ?? null })),
    pipeline: n.headPipeline?.status ? String(n.headPipeline.status).toLowerCase() : null,
    approvedBy,
    approvedByMe,
    approved: Boolean(n.approved) || approvedByMe, // GitLab's required approvals are in, or it no longer waits on you
    yourTurn: !(n.approved || approvedByMe) && yourTurn(n, me),
    canApprove: Boolean(n.userPermissions?.canApprove),
    canComment: Boolean(n.userPermissions?.createNote),
    roles: [role],
  };
}

export function fromResponse(json) {
  if (json?.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  const u = json?.data?.currentUser;
  if (!u) throw new Error("GitLab did not say who you are: is glab logged in to this instance? (glab auth status)");
  const me = u.username ?? "";
  const byKey = new Map();
  const add = (list, role) => {
    for (const n of list?.nodes ?? []) {
      const r = normalizeMr(n, role, me), had = byKey.get(r.key);
      if (had) { if (!had.roles.includes(role)) had.roles.push(role); had.yourTurn ||= r.yourTurn; } else byKey.set(r.key, r); // notes come with reviews only
    }
  };
  add(u.authored, "author");
  add(u.assigned, "assignee");
  add(u.reviews, "reviewer");
  const mrs = [...byKey.values()].sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  return { user: me, mrs };
}

// A draft's title without the marker GitLab puts in it ("Draft: ", "[Draft]", "(Draft)", "WIP: "):
// the row shows a Draft badge instead.
export const displayTitle = (m) => (m.draft ? m.title.replace(/^\s*(?:\[(?:draft|wip)\]|\((?:draft|wip)\)|(?:draft|wip)\s*:)\s*/i, "") || m.title : m.title);

const lower = (s) => String(s).toLowerCase();

export function filterMrs(mrs, cfg) {
  const want = (cfg.labels ?? []).map(lower), not = (cfg.excludeLabels ?? []).map(lower);
  return mrs.filter((m) => {
    if (!cfg.includeDrafts && m.draft) return false;
    const ls = m.labels.map((l) => lower(l.title));
    if (want.length && !ls.some((l) => want.includes(l))) return false;
    if (not.length && ls.some((l) => not.includes(l))) return false;
    return true;
  });
}

// ponytail: oldest first by last update, not by when it became your turn (notes would tell).
const oldestFirst = (a, b) => String(a.updatedAt ?? "").localeCompare(String(b.updatedAt ?? ""));
// 0 failed pipeline (approved or not), 1 your turn, 2 the rest, 3 approved.
const rank = (m) => [m.pipeline === "failed", m.yourTurn, !m.approved, true].indexOf(true);
const ordered = (mrs) => [...mrs].sort((a, b) => rank(a) - rank(b) || (rank(a) < 2 ? oldestFirst(a, b) : 0));

// The All view's groups, in order: what you created (assigned to yourself or not), then what
// others created and waits on you (assigned or review requested), each with its failed pipelines
// then your turns first, oldest first, and its approved ones last. Empty groups are left out. The Created and Assigned
// views are these groups.
export function groupAll(mrs) {
  const created = ordered(mrs.filter((m) => m.roles.includes("author")));
  const assigned = ordered(mrs.filter((m) => !m.roles.includes("author")));
  return [{ id: "created", label: "Created", mrs: created }, { id: "assigned", label: "Assigned", mrs: assigned }].filter((g) => g.mrs.length);
}

export function inView(mrs, view) {
  const groups = groupAll(mrs);
  return view === "all" ? groups.flatMap((g) => g.mrs) : groups.find((g) => g.id === view)?.mrs ?? [];
}

export const counts = (mrs) => Object.fromEntries(VIEWS.map(([v]) => [v, inView(mrs, v).length]));

// Exit 127 is actions.js's "glab not found": its own sentence, which mentions `auth login` too.
export function glabError(r, host = "") {
  const err = `${r?.stderr ?? ""}\n${r?.stdout ?? ""}`.trim();
  if (r?.code === 127) return err || "glab was not found: install it (https://gitlab.com/gitlab-org/cli)";
  if (isRateLimited(r)) return rateLimitText(r);
  if (/401|unauthori[sz]ed|not authenticated|auth login|no token|token.*(invalid|expired)/i.test(err))
    return `glab is not logged in to ${host || "this instance"}: run \`glab auth login${host ? ` --hostname ${host}` : ""}\``;
  if (/403|forbidden|insufficient_scope/i.test(err)) return "GitLab refused it: your token lacks the permission (scope `api` needed to approve or comment)";
  if (/404|not found/i.test(err)) return "GitLab could not find this project or merge request";
  if (/could not resolve|no such host|connection refused|timeout|timed out|network/i.test(err)) return "GitLab could not be reached";
  const line = err.split("\n").map((s) => s.trim()).find(Boolean);
  return line ? line.slice(0, 240) : `glab failed (exit ${r?.code ?? "?"})`;
}

export function ago(iso, now = Date.now()) {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d`;
  if (s < 86400 * 365) return `${Math.floor(s / (86400 * 30))}mo`;
  return `${Math.floor(s / (86400 * 365))}y`;
}

// GitLab's PipelineStatusEnum (lowercased) → [label, tone]. tone picks a theme color.
const PIPELINE = {
  success: ["Pipeline passed", "ok"],
  failed: ["Pipeline failed", "bad"],
  running: ["Pipeline running", "busy"],
  pending: ["Pipeline pending", "wait"],
  created: ["Pipeline created", "wait"],
  preparing: ["Pipeline preparing", "wait"],
  waiting_for_resource: ["Pipeline waiting for a resource", "wait"],
  waiting_for_callback: ["Pipeline waiting for a callback", "wait"],
  scheduled: ["Pipeline scheduled", "wait"],
  manual: ["Pipeline waiting for a manual action", "manual"],
  canceled: ["Pipeline canceled", "off"],
  canceling: ["Pipeline canceling", "off"],
  skipped: ["Pipeline skipped", "off"],
};
export const pipelineInfo = (status) => (status ? PIPELINE[status] ?? [`Pipeline ${status.replace(/_/g, " ")}`, "off"] : null);

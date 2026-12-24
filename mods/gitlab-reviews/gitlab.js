import { isRateLimited, rateLimitText } from "./ratelimit.js";
import { linkUrl } from "./markdown.js";

export const VIEWS = [["all", "All"], ["created", "Created"], ["assigned", "Assigned"]];
export const PAGE = 50; // merge requests per list, at most: more would go over GitLab's complexity limit
export const THREADS_PAGE = 100;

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
  headPipeline { status warnings }
  approvedBy { nodes { username } }
  reviewers { nodes { username mergeRequestInteraction { reviewState } } }
  userPermissions { canApprove createNote canMerge }`;

// ponytail: the last 50 notes, a review of yours older than that is missed.
const MY_REVIEW_NOTES = `
  notes(last: 50) { nodes { reviewId author { username } systemNoteMetadata { action } } }`;

// Asked in a second query: with MR_FIELDS they go over GitLab's complexity limit (250), and an
// instance without one of them (an older GitLab, the Community Edition) refuses the whole query.
const FACTS = ["detailedMergeStatus", "approvalsRequired", "approvalsLeft", "resolvableDiscussionsCount", "resolvedDiscussionsCount",
  "autoMergeEnabled", "mergeTrainIndex", "rebaseInProgress", "mergeError", "mergeAfter", "diffHeadSha",
  "ci: headPipeline { id path retryable project { fullPath } userPermissions { updatePipeline } }",
  "can: userPermissions { pushToSourceBranch updateMergeRequest }", "availableAutoMergeStrategies"];

function listsQuery({ scope, includeReviewRequests, maxPerList = PAGE }, fields, reviewFields = "", tail = "") {
  const args = `state: opened, first: ${maxPerList}, sort: UPDATED_DESC${scope === "project" ? ", projectPath: $projectPath" : ""}`;
  const list = (alias, field, more = "") => `${alias}: ${field}(${args}) { nodes { ${fields}${more} }${tail} }`;
  return `query${scope === "project" ? "($projectPath: String!)" : ""} {
  currentUser {
    username
    ${list("authored", "authoredMergeRequests")}
    ${list("assigned", "assignedMergeRequests")}
    ${includeReviewRequests ? list("reviews", "reviewRequestedMergeRequests", reviewFields) : ""}
  }
}`;
}

export const buildQuery = (cfg) => listsQuery(cfg, MR_FIELDS, MY_REVIEW_NOTES);
export const buildFactsQuery = (cfg, skip = new Set()) => listsQuery(cfg, `iid project { fullPath } ${FACTS.filter((f) => !skip.has(f)).join(" ")}`, "", " pageInfo { hasNextPage }");

export const missingFields = (r) => FACTS.filter((f) => f.match(/\w+/g).some((name) => `${r?.stdout ?? ""}\n${r?.stderr ?? ""}`.includes(`Field '${name}' doesn't exist`)));

/** The facts, asked again without the fields this instance does not have. skip: key → those fields, kept by the caller. */
export async function askFacts(cfg, skip, key, ask) {
  const r = await ask(buildFactsQuery(cfg, skip.get(key))), missing = r.code === 0 ? [] : missingFields(r);
  if (!missing.length) return r;
  skip.set(key, new Set([...(skip.get(key) ?? []), ...missing]));
  return ask(buildFactsQuery(cfg, skip.get(key)));
}

export function graphqlArgs(host, query, vars = {}) {
  const a = ["api", "graphql"];
  if (host) a.push("--hostname", host);
  a.push("-f", `query=${query}`);
  for (const [k, v] of Object.entries(vars)) a.push("-f", `${k}=${v}`);
  return a;
}

// sha: GitLab refuses the approval when commits were pushed since the list was read.
export function approveArgs(host, mr, approve = true) {
  const a = ["api", "-X", "POST"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/${approve ? "approve" : "unapprove"}`);
  if (approve && mr.sha) a.push("-f", `sha=${mr.sha}`);
  return a;
}

// sha: GitLab refuses the merge when commits were pushed since the list was read.
export function mergeArgs(host, mr) {
  const a = ["api", "-X", "PUT"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/merge`, "-f", `sha=${mr.sha}`);
  return a;
}

// Both names: GitLab before 17.11 only knows the second, and without one it would merge at once.
export const autoMergeArgs = (host, mr) => [...mergeArgs(host, mr), "-f", "auto_merge=true", "-f", "merge_when_pipeline_succeeds=true"];

export function rebaseArgs(host, mr) {
  const a = ["api", "-X", "PUT"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/rebase`);
  return a;
}

// REST only does it through the title.
export const readyArgs = (host, mr) => graphqlArgs(host,
  "mutation($project: ID!, $iid: String!) { mergeRequestSetDraft(input: { projectPath: $project, iid: $iid, draft: false }) { errors } }",
  { project: mr.project, iid: mr.iid });

// The pipeline of a fork's merge request may belong to the fork.
export function retryArgs(host, mr) {
  const a = ["api", "-X", "POST"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.pipelineProject)}/pipelines/${mr.pipelineId}/retry`);
  return a;
}

export function mrArgs(host, mr) {
  const a = ["api"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}`);
  return a;
}

export function discussionsArgs(host, mr, page) {
  const a = mrArgs(host, mr);
  a.push(`${a.pop()}/discussions?per_page=${THREADS_PAGE}&page=${page}`);
  return a;
}

export function resolveArgs(host, mr, id) {
  const a = ["api", "-X", "PUT"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/discussions/${id}`, "-f", "resolved=true");
  return a;
}

export function replyArgs(host, mr, id, body) {
  const a = ["api", "-X", "POST"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/discussions/${id}/notes`, "-f", `body=${body}`);
  return a;
}

export const noteOf = (n) => ({ id: n.id, author: n.author?.username ?? "?", at: n.created_at ?? null, body: String(n.body ?? "") });

// where: the file and line of a comment on the diff, or null.
function threadOf(d) {
  const p = d.notes[0].position, file = p?.new_path ?? p?.old_path, line = p?.new_line ?? p?.old_line;
  return { id: d.id, where: file ? `${file}${line ? `:${line}` : ""}` : null, notes: d.notes.filter((n) => !n.system).map(noteOf) };
}

export const openThreads = (discussions) => discussions.filter((d) => d.notes?.some((n) => n.resolvable && !n.resolved)).map(threadOf);

// policy: `mergeCi` in the settings. No pipeline: nothing to wait for.
export const ciAllowsMerge = (m, policy) => policy === "any" || !m.pipeline || (m.pipeline === "success" && (policy === "warnings" || !m.pipelineWarnings));

// UNCHECKED: GitLab checks it when asked to merge.
export const canMergeNow = (m, policy = "any") => ciAllowsMerge(m, policy) && m.canMerge && Boolean(m.sha) && !m.autoMerge && m.train === null && ["MERGEABLE", "UNCHECKED"].includes(m.mergeStatus);

// Its author's or assignee's to do, even when GitLab would let a reviewer.
const owns = (m) => m.roles.some((r) => r !== "reviewer");
export const canRebase = (m) => m.canPush && owns(m) && m.mergeStatus === "NEED_REBASE" && !m.rebasing;
export const canMarkReady = (m) => m.draft && m.canUpdate && owns(m);

// Only with the "any" policy: GitLab may merge after a pipeline the other ones refuse.
export const canAutoMerge = (m, { enableAutoMerge, mergeCi }) => enableAutoMerge && mergeCi === "any" && m.autoMergeOffered && m.canMerge && Boolean(m.sha) && !m.draft && !m.autoMerge && m.train === null && !canMergeNow(m, mergeCi);

// -f is a raw string (no @file reading).
export function noteArgs(host, mr, body) {
  const a = ["api", "-X", "POST"];
  if (host) a.push("--hostname", host);
  a.push(`projects/${projectId(mr.project)}/merge_requests/${mr.iid}/notes`, "-f", `body=${body}`);
  return a;
}

// Not REST's projects/:id/users: under 3 letters it finds exact names only.
export const usersArgs = (host, project, search) => graphqlArgs(host,
  "query($project: ID!, $search: String) { project(fullPath: $project) { autocompleteUsers(search: $search) { username name avatarUrl } } }",
  { project, search });

/** Five users at most, the ones whose name starts with the search first. */
export function usersFrom(json, search) {
  const s = search.toLowerCase(), first = (u) => [u.username, u.name].some((x) => String(x ?? "").toLowerCase().startsWith(s));
  const users = json?.data?.project?.autocompleteUsers ?? [];
  return [...users.filter(first), ...users.filter((u) => !first(u))].slice(0, 5);
}

/** The "@name" being typed right before the caret, or null. An email's @ is not one. */
export function mentionAt(text, caret) {
  const m = /(?<![\p{L}\p{N}_@.\/+-])@([\p{L}\p{N}_.-]*)$/u.exec(text.slice(0, caret));
  return m && { start: m.index, end: caret, search: m[1] };
}

export const fitsSearch = (u, search) => [u.username, u.name].some((s) => String(s ?? "").toLowerCase().includes(search.toLowerCase()));

// You reviewed it and its author asks again: a new review request resets your state.
function askedAgain(n, me) {
  return (n.reviewers?.nodes ?? []).some((r) => r.username === me && r.mergeRequestInteraction?.reviewState === "UNREVIEWED")
    && (n.notes?.nodes ?? []).some((x) => x.author?.username === me && (x.reviewId || x.systemNoteMetadata?.action === "requested_changes"));
}

const keyOf = (n) => `${n.project?.fullPath ?? "?"}!${n.iid}`;

export function normalizeMr(n, role, me) {
  const approvedBy = (n.approvedBy?.nodes ?? []).map((u) => u.username);
  const pipeline = n.headPipeline?.status ? String(n.headPipeline.status).toLowerCase() : null, ci = n.ci;
  const pipelineId = /\d+$/.exec(ci?.id ?? "")?.[0] ?? null;
  return {
    key: keyOf(n),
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
    authorAvatar: n.author?.avatarUrl ?? null, // may be a path
    labels: (n.labels?.nodes ?? []).map((l) => ({ title: l.title, color: l.color ?? null, textColor: l.textColor ?? null })),
    pipeline,
    pipelineWarnings: Boolean(n.headPipeline?.warnings),
    pipelineId,
    pipelineProject: ci?.project?.fullPath ?? n.project?.fullPath ?? "",
    pipelineUrl: ci?.path ? linkUrl(ci.path, n.webUrl ?? "") : null,
    canRetry: Boolean(pipelineId && ci.retryable && ci.userPermissions?.updatePipeline) && ["failed", "canceled"].includes(pipeline),
    approvedBy,
    approvedByMe: Boolean(me) && approvedBy.includes(me),
    reviewers: (n.reviewers?.nodes ?? []).map((r) => ({ username: r.username, state: r.mergeRequestInteraction?.reviewState ?? "UNREVIEWED" })),
    again: askedAgain(n, me),
    mergeStatus: n.detailedMergeStatus ?? null, // null: the facts are missing
    mergeError: n.mergeError || null,
    mergeAfter: n.mergeAfter ?? null,
    autoMerge: Boolean(n.autoMergeEnabled),
    rebasing: Boolean(n.rebaseInProgress),
    train: n.mergeTrainIndex ?? null,
    approvalsRequired: n.approvalsRequired ?? 0,
    approvalsLeft: n.approvalsLeft ?? 0,
    openThreads: Math.max(0, (n.resolvableDiscussionsCount ?? 0) - (n.resolvedDiscussionsCount ?? 0)),
    canApprove: Boolean(n.userPermissions?.canApprove),
    canComment: Boolean(n.userPermissions?.createNote),
    canMerge: Boolean(n.userPermissions?.canMerge),
    canPush: Boolean(n.can?.pushToSourceBranch),
    canUpdate: Boolean(n.can?.updateMergeRequest),
    autoMergeOffered: Boolean(n.availableAutoMergeStrategies?.length),
    sha: n.diffHeadSha ?? null,
    roles: [role],
  };
}

// facts: the answer to buildFactsQuery, or null when it failed. more: the views whose lists GitLab cut at maxPerList.
export function fromResponse(json, facts = null) {
  if (json?.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  const u = json?.data?.currentUser;
  if (!u) throw new Error("GitLab did not say who you are: is glab logged in to this instance? (glab auth status)");
  const me = u.username ?? "";
  const more = new Map(Object.values(facts?.data?.currentUser ?? {}).flatMap((l) => l?.nodes ?? []).map((n) => [keyOf(n), n]));
  const byKey = new Map();
  const add = (list, role) => {
    for (const n of list?.nodes ?? []) {
      const r = normalizeMr({ ...n, ...more.get(keyOf(n)) }, role, me), had = byKey.get(r.key);
      if (had) { if (!had.roles.includes(role)) had.roles.push(role); had.again ||= r.again; } else byKey.set(r.key, r); // notes come with reviews only
    }
  };
  add(u.authored, "author");
  add(u.assigned, "assignee");
  add(u.reviews, "reviewer");
  const mrs = [...byKey.values()].sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
  const cut = (...lists) => lists.some((l) => facts?.data?.currentUser?.[l]?.pageInfo?.hasNextPage);
  const created = cut("authored"), assigned = cut("assigned", "reviews");
  return { user: me, mrs, more: { all: created || assigned, created, assigned } };
}

// "Draft: ABC-12 | feat: [api] add x" → { ticket: "ABC-12", scope: "api", text: "add x" }
export function parseTitle(m) {
  let rest = m.title;
  const take = (re) => {
    const x = re.exec(rest);
    if (!x || x[0].length >= rest.length) return "";
    rest = rest.slice(x[0].length);
    return x[1] ?? "";
  };
  if (m.draft) take(/^\s*(?:\[(?:draft|wip)\]|\((?:draft|wip)\)|(?:draft|wip)\s*:)\s*/i);
  const ticket = take(/^([A-Z][A-Z0-9]*-\d+)\s*[|:–-]?\s*/);
  take(/^[a-z]+(?:\([^)]*\))?!?:\s+/);
  return { ticket, scope: take(/^\[([^\]]+)\]\s*/), text: rest };
}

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

// Created: yours, self-assigned or not. Assigned: what others created and waits on you.
export const inView = (mrs, view) => mrs.filter((m) => view === "all" || (view === "created") === m.roles.includes("author"));

export const counts = (mrs) => Object.fromEntries(VIEWS.map(([v]) => [v, inView(mrs, v).length]));

// Exit 127 is actions.js's "glab not found": its own sentence, which mentions `auth login` too.
export function glabError(r, host = "") {
  const err = `${r?.stderr ?? ""}\n${r?.stdout ?? ""}`.trim();
  if (r?.code === 127) return err || "glab was not found: install it (https://gitlab.com/gitlab-org/cli)";
  if (isRateLimited(r)) return rateLimitText(r);
  if (/401|unauthori[sz]ed|not authenticated|auth login|no token|token.*(invalid|expired)/i.test(err))
    return `glab is not logged in to ${host || "this instance"}: run \`glab auth login${host ? ` --hostname ${host}` : ""}\``;
  if (/403|forbidden|insufficient_scope/i.test(err)) return "GitLab refused it: your token lacks the permission (scope `api` needed to approve, merge or comment)";
  if (/\b405\b|method not allowed/i.test(err)) return "GitLab can't merge it in its current state";
  if (/\b409\b|sha does not match/i.test(err)) return "New commits were pushed since the last refresh: look at them, then try again";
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

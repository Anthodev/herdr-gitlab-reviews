// The mod's settings: defaults, and the normalization of what the file holds. Pure (no
// "herdr" import), so tests/config.test.mjs runs it in node.
//
// The file is <appHome>/data/gitlab-reviews.json. It never holds a credential: requests go
// through the `glab` CLI, which keeps its own tokens (`glab auth login`).

export const MIN_REFRESH = 30;
export const MAX_REFRESH = 3600;
export const SCOPES = ["project", "all"];
export const ACTION_KINDS = ["agent", "shell"];
export const WHERE = ["terminal", "background"];

export const DEFAULT_ACTIONS = [
  {
    name: "Review with an agent",
    kind: "agent",
    agent: "",
    command: "Review the GitLab merge request !{iid} ({url}): branch {branch} into {target}. Read the diff with `glab mr diff {iid}`, then report bugs, risks and suggestions by severity.",
    where: "terminal",
  },
];

export const DEFAULTS = {
  refreshSeconds: 120,
  scope: "project",
  includeDrafts: true,
  includeReviewRequests: true,
  avatars: true, // authors' avatars, downloaded once each (avatar-cache.js)
  labels: [],
  excludeLabels: [],
  hostname: "",
  remote: "origin",
  glab: "glab",
  actions: DEFAULT_ACTIONS,
};

const str = (v, d = "") => (typeof v === "string" ? v.trim() : d);
const bool = (v, d) => (typeof v === "boolean" ? v : d);

// "a, b ,,c" or ["a", " b"] → ["a", "b", "c"]
export function labelList(v) {
  let parts = [];
  if (Array.isArray(v)) parts = v;
  else if (typeof v === "string") parts = v.split(",");
  return [...new Set(parts.map((s) => String(s).trim()).filter(Boolean))];
}

export function normalizeAction(a) {
  if (!a || typeof a !== "object") return null;
  const name = str(a.name), command = typeof a.command === "string" ? a.command.trim() : "";
  if (!name || !command) return null;
  return {
    name,
    kind: ACTION_KINDS.includes(a.kind) ? a.kind : "shell",
    agent: str(a.agent),
    command,
    where: WHERE.includes(a.where) ? a.where : "terminal",
  };
}

// Whatever the file holds (or null) → a complete, valid config.
export function normalizeConfig(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  const n = Math.round(Number(c.refreshSeconds));
  return {
    refreshSeconds: Number.isFinite(n) ? Math.min(MAX_REFRESH, Math.max(MIN_REFRESH, n)) : DEFAULTS.refreshSeconds,
    scope: SCOPES.includes(c.scope) ? c.scope : DEFAULTS.scope,
    includeDrafts: bool(c.includeDrafts, DEFAULTS.includeDrafts),
    includeReviewRequests: bool(c.includeReviewRequests, DEFAULTS.includeReviewRequests),
    avatars: bool(c.avatars, DEFAULTS.avatars),
    labels: labelList(c.labels),
    excludeLabels: labelList(c.excludeLabels),
    hostname: str(c.hostname).replace(/^https?:\/\//i, "").replace(/\/+$/, ""),
    remote: str(c.remote) || DEFAULTS.remote,
    glab: str(c.glab) || DEFAULTS.glab,
    actions: Array.isArray(c.actions) ? c.actions.map(normalizeAction).filter(Boolean) : DEFAULT_ACTIONS.map((a) => ({ ...a })),
  };
}

export function parseConfig(text) {
  if (!text) return normalizeConfig(null);
  try { return normalizeConfig(JSON.parse(text)); } catch { return normalizeConfig(null); }
}

export const serializeConfig = (c) => `${JSON.stringify(normalizeConfig(c), null, 2)}\n`;

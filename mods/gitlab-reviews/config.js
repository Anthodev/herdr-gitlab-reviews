// The file never holds a credential: requests go through `glab`, which keeps its own tokens.

import { iconName } from "./icons.js";

export const MIN_REFRESH = 30;
export const MAX_REFRESH = 3600;
export const SCOPES = ["project", "all"];
export const MARKS = ["bar", "fill", "both"];
export const ACTION_KINDS = ["agent", "shell"];
export const WHERE = ["terminal", "background"];

export const BUTTONS = [
  ["open", "Open in the browser"],
  ["checkout", "Check out the branch"],
  ["approve", "Approve"],
  ["merge", "Merge"],
  ["description", "Read the description"],
  ["comment", "Comment"],
  ["copy", "Copy the link"],
];

export const DEFAULT_ACTIONS = [
  {
    name: "Review with an agent",
    icon: "",
    kind: "agent",
    agent: "",
    command: "Review the GitLab merge request !{iid} ({url}): branch {branch} into {target}. Read the diff with `glab mr diff {iid}`, then report bugs, risks and suggestions by severity.",
    where: "terminal",
    resume: false,
    followUp: "",
  },
];

export const DEFAULTS = {
  refreshSeconds: 120,
  scope: "project",
  includeDrafts: true,
  includeReviewRequests: true,
  avatars: true,
  statusMark: "bar",
  checkUpdates: true,
  hiddenButtons: [],
  labels: [],
  excludeLabels: [],
  hostname: "",
  remote: "origin",
  glab: "glab",
  actions: DEFAULT_ACTIONS,
};

const str = (v, d = "") => (typeof v === "string" ? v.trim() : d);
const bool = (v, d) => (typeof v === "boolean" ? v : d);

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
    icon: iconName(a.icon),
    kind: ACTION_KINDS.includes(a.kind) ? a.kind : "shell",
    agent: str(a.agent),
    command,
    where: WHERE.includes(a.where) ? a.where : "terminal",
    resume: bool(a.resume, false),
    followUp: str(a.followUp),
  };
}

export function normalizeConfig(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  const n = Math.round(Number(c.refreshSeconds));
  return {
    refreshSeconds: Number.isFinite(n) ? Math.min(MAX_REFRESH, Math.max(MIN_REFRESH, n)) : DEFAULTS.refreshSeconds,
    scope: SCOPES.includes(c.scope) ? c.scope : DEFAULTS.scope,
    includeDrafts: bool(c.includeDrafts, DEFAULTS.includeDrafts),
    includeReviewRequests: bool(c.includeReviewRequests, DEFAULTS.includeReviewRequests),
    avatars: bool(c.avatars, DEFAULTS.avatars),
    statusMark: MARKS.includes(c.statusMark) ? c.statusMark : DEFAULTS.statusMark,
    checkUpdates: bool(c.checkUpdates, DEFAULTS.checkUpdates),
    hiddenButtons: BUTTONS.map(([id]) => id).filter((id) => Array.isArray(c.hiddenButtons) && c.hiddenButtons.includes(id)),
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

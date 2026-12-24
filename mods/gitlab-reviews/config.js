// The file never holds a credential: requests go through `glab`, which keeps its own tokens.

import { iconName } from "./icons.js";
import { PAGE } from "./gitlab.js";

export const MIN_REFRESH = 30;
export const MAX_REFRESH = 3600;
export const SCOPES = ["project", "all"];
export const MARKS = ["bar", "fill", "both"];
export const MERGE_CI = ["any", "warnings", "passed"];
export const ACTION_KINDS = ["agent", "shell"];
export const WHERE = ["terminal", "background"];
export const SHOW_ON = ["all", "mine", "others"];

export const BUTTONS = [
  ["open", "Open in the browser"],
  ["checkout", "Check out the branch"],
  ["approve", "Approve"],
  ["merge", "Merge, or set auto-merge"],
  ["pipeline", "Open the pipeline"],
  ["retry", "Retry the failed pipeline"],
  ["rebase", "Rebase"],
  ["ready", "Mark as ready"],
  ["description", "Read the description"],
  ["comment", "Comment"],
  ["threads", "Read the open threads"],
  ["copy", "Copy the link"],
];

// A custom action's button in `buttonOrder` and `hiddenButtons`.
export const actionKey = (a) => `action:${a.id}`;

export const actionShown = (a, mine) => a.showOn === "all" || (a.showOn === "mine") === mine;

export function freeId(taken) {
  let n = 1;
  while (taken.has(String(n))) n++;
  return String(n);
}

export function moved(list, from, to) {
  const out = [...list];
  if (to >= 0 && to < out.length) out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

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
    showOn: "all",
  },
];

export const DEFAULTS = {
  refreshSeconds: 120,
  scope: "project",
  maxPerList: PAGE,
  includeDrafts: true,
  includeReviewRequests: true,
  avatars: true,
  statusMark: "bar",
  checkUpdates: true,
  hiddenButtons: [],
  mergeOthers: true,
  mergeCi: "any",
  enableAutoMerge: false,
  resolveOnApprove: false,
  offerWorktreeRemoval: false,
  buttonOrder: [],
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
    id: str(a.id),
    name,
    icon: iconName(a.icon),
    kind: ACTION_KINDS.includes(a.kind) ? a.kind : "shell",
    agent: str(a.agent),
    command,
    where: WHERE.includes(a.where) ? a.where : "terminal",
    resume: bool(a.resume, false),
    followUp: str(a.followUp),
    showOn: SHOW_ON.includes(a.showOn) ? a.showOn : "all",
  };
}

function withIds(actions) {
  const taken = new Set(actions.map((a) => a.id)), seen = new Set();
  return actions.map((a) => {
    const id = a.id && !seen.has(a.id) ? a.id : freeId(taken);
    seen.add(id); taken.add(id);
    return { ...a, id };
  });
}

export function normalizeConfig(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  const actions = withIds((Array.isArray(c.actions) ? c.actions : DEFAULT_ACTIONS).map(normalizeAction).filter(Boolean));
  const custom = actions.map(actionKey), keys = [...BUTTONS.map(([id]) => id), ...custom];
  // "custom" stood for all the custom actions before each had its own place.
  const order = (Array.isArray(c.buttonOrder) ? c.buttonOrder : []).flatMap((k) => (k === "custom" ? custom : [k]));
  const n = Math.round(Number(c.refreshSeconds)), max = Math.round(Number(c.maxPerList ?? PAGE));
  return {
    refreshSeconds: Number.isFinite(n) ? Math.min(MAX_REFRESH, Math.max(MIN_REFRESH, n)) : DEFAULTS.refreshSeconds,
    scope: SCOPES.includes(c.scope) ? c.scope : DEFAULTS.scope,
    maxPerList: Number.isFinite(max) ? Math.min(PAGE, Math.max(1, max)) : DEFAULTS.maxPerList,
    includeDrafts: bool(c.includeDrafts, DEFAULTS.includeDrafts),
    includeReviewRequests: bool(c.includeReviewRequests, DEFAULTS.includeReviewRequests),
    avatars: bool(c.avatars, DEFAULTS.avatars),
    statusMark: MARKS.includes(c.statusMark) ? c.statusMark : DEFAULTS.statusMark,
    checkUpdates: bool(c.checkUpdates, DEFAULTS.checkUpdates),
    hiddenButtons: keys.filter((k) => Array.isArray(c.hiddenButtons) && c.hiddenButtons.includes(k)),
    mergeOthers: bool(c.mergeOthers, DEFAULTS.mergeOthers),
    mergeCi: MERGE_CI.includes(c.mergeCi) ? c.mergeCi : DEFAULTS.mergeCi,
    enableAutoMerge: bool(c.enableAutoMerge, DEFAULTS.enableAutoMerge),
    resolveOnApprove: bool(c.resolveOnApprove, DEFAULTS.resolveOnApprove),
    offerWorktreeRemoval: bool(c.offerWorktreeRemoval, DEFAULTS.offerWorktreeRemoval),
    buttonOrder: [...new Set([...order.filter((k) => keys.includes(k)), ...keys])],
    labels: labelList(c.labels),
    excludeLabels: labelList(c.excludeLabels),
    hostname: str(c.hostname).replace(/^https?:\/\//i, "").replace(/\/+$/, ""),
    remote: str(c.remote) || DEFAULTS.remote,
    glab: str(c.glab) || DEFAULTS.glab,
    actions,
  };
}

export function parseConfig(text) {
  if (!text) return normalizeConfig(null);
  try { return normalizeConfig(JSON.parse(text)); } catch { return normalizeConfig(null); }
}

export const serializeConfig = (c) => `${JSON.stringify(normalizeConfig(c), null, 2)}\n`;

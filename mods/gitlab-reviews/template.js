// Custom actions: the placeholders of a template, filled for one merge request. Pure:
// tests/template.test.mjs runs it in node.
//
// An agent prompt gets the values as text. A shell command never gets them pasted in (a title
// or a branch could carry `$(…)`): each placeholder becomes a quoted variable ("$MR_BRANCH"),
// and the values go in the environment of the command, through `env`'s arguments.

/** @type {Record<string, [string, (m: any, ctx?: any) => any]>} */
export const PLACEHOLDERS = {
  iid: ["MR_IID", (m) => m.iid],
  ref: ["MR_REF", (m) => `!${m.iid}`],
  title: ["MR_TITLE", (m) => m.title],
  url: ["MR_URL", (m) => m.url],
  branch: ["MR_BRANCH", (m) => m.branch],
  target: ["MR_TARGET", (m) => m.target],
  project: ["MR_PROJECT", (m) => m.project],
  author: ["MR_AUTHOR", (m) => m.author],
  host: ["MR_HOST", (_m, ctx) => ctx?.host ?? ""],
  folder: ["MR_FOLDER", (_m, ctx) => ctx?.root ?? ""],
};

export const PLACEHOLDER_HELP = Object.keys(PLACEHOLDERS).map((k) => `{${k}}`).join(" ");

const RE = /\{(\w+)\}/g;

// The prompt for an agent: {name} → its value; unknown names stay as written.
export function fillPrompt(template, mr, ctx) {
  return String(template).replace(RE, (all, k) => (PLACEHOLDERS[k] ? String(PLACEHOLDERS[k][1](mr, ctx) ?? "") : all));
}

// The shell script: {name} → "$MR_NAME" (already quoted: don't quote it again).
export function fillShell(template) {
  return String(template).replace(RE, (all, k) => (PLACEHOLDERS[k] ? `"$${PLACEHOLDERS[k][0]}"` : all));
}

// ["MR_IID=12", …] for `env`: every value, whatever the template uses.
export function envPairs(mr, ctx) {
  return Object.values(PLACEHOLDERS).map(([name, get]) => `${name}=${String(get(mr, ctx) ?? "").replace(/\0/g, "")}`);
}

// The argv that runs a shell action. In a terminal, the tab stays open on its output until Enter.
export function shellArgv(template, mr, ctx, { keepOpen = true } = {}) {
  const script = fillShell(template);
  const body = keepOpen ? `${script}\nprintf '\\n[exit %s] Press Enter to close.' "$?"; read _` : script;
  return ["env", ...envPairs(mr, ctx), "sh", "-c", body];
}

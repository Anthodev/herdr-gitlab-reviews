// What a merge request's buttons do: open it in the browser, approve or unapprove it, comment
// on it, and the custom actions of the settings (an agent with a prompt, or a shell command).

import { exec, run, notify, window, knownAgents } from "herdr";
import { approveArgs, noteArgs, glabError } from "./gitlab.js";
import { fillPrompt, shellArgv } from "./template.js";

export const message = (e) => String(e?.message ?? e);

// Runs glab; a missing glab becomes a sentence about installing it.
export async function glab(cfg, args, opts) {
  try { return await exec(cfg.glab, args, opts); } catch (e) {
    const m = message(e);
    if (/not found|no such file|ENOENT|cannot start|could not start/i.test(m))
      return { code: 127, stdout: "", stderr: `\`${cfg.glab}\` was not found: install glab (https://gitlab.com/gitlab-org/cli) and run \`glab auth login\`` };
    return { code: -1, stdout: "", stderr: m };
  }
}

// The program that opens a URL in the browser, by platform (Linux and others: xdg-open).
const OPENER = { macos: ["open"], windows: ["rundll32", "url.dll,FileProtocolHandler"] };

// A local browser opens the URL (on this computer, whatever machine the space is on).
export async function openUrl(url) {
  if (!/^https?:\/\//i.test(url ?? "")) throw new Error("This merge request has no web address");
  const [cmd, ...args] = OPENER[window()?.platform] ?? ["xdg-open"];
  const r = await exec(cmd, [...args, url]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || "No browser opened it");
}

export async function setApproval(cfg, ctx, mr, approve) {
  const r = await glab(cfg, approveArgs(ctx.host, mr, approve), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 30_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
}

export async function addNote(cfg, ctx, mr, body) {
  const r = await glab(cfg, noteArgs(ctx.host, mr, body), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 30_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
}

// Some agents don't read a bare last argument as their first message (Herdr's quick-actions
// knows of Antigravity's -i).
const PROMPT_FLAG = { agy: "-i" };
function agentStart(argv, task) {
  const prog = String(argv?.[0] ?? "").split(/[\\/]/).pop().replace(/\.(exe|cmd|bat|ps1)$/i, "").toLowerCase();
  return PROMPT_FLAG[prog] ? { argv: [...argv, PROMPT_FLAG[prog], task] } : { argv, task };
}

// The agent an action names (programs.json key or its display name), else the first installed.
export function chooseAgent(list, wanted) {
  const w = String(wanted ?? "").trim().toLowerCase();
  const installed = list.filter((a) => a.installed);
  if (w) return list.find((a) => a.key.toLowerCase() === w || a.name.toLowerCase() === w) ?? null;
  return installed[0] ?? null;
}

// ctx: { root, host, on }. Returns a sentence for a toast, or null.
export async function runCustom(action, mr, ctx) {
  const name = `!${mr.iid} ${action.name}`.slice(0, 40);
  if (action.kind === "agent") {
    const list = (await knownAgents({ on: ctx.on }).catch(() => [])) ?? [];
    const agent = chooseAgent(list, action.agent);
    if (!agent) throw new Error(action.agent ? `No agent called "${action.agent}" (known: ${list.map((a) => a.key).join(", ") || "none"})` : "No agent is installed");
    if (!agent.installed) throw new Error(`${agent.name} is not installed here`);
    run("tab.new", inFolder({ name, ...agentStart(agent.run, fillPrompt(action.command, mr, ctx)) }, ctx.root));
    return null;
  }
  if (action.where === "background") {
    const argv = shellArgv(action.command, mr, ctx, { keepOpen: false });
    const r = await exec(argv[0], argv.slice(1), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 600_000 });
    if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split("\n").slice(-2).join(" ") || `exit ${r.code}`);
    return r.stdout.trim().split("\n").slice(-1)[0] || "Done";
  }
  run("terminal.open", inFolder({ argv: shellArgv(action.command, mr, ctx), name, place: "tab" }, ctx.root));
  return null;
}

// A new tab's arguments, started in the repository when there is one (else Herdr's default).
function inFolder(args, root) {
  if (root) args.folder = root;
  return args;
}

/** @param {string} title @param {string} body @param {"info" | "success" | "warning" | "error"} [level] */
export const toast = (title, body, level = "info") => notify({ title, body, level, timeout: level === "error" ? 6000 : 3000 });

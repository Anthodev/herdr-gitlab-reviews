import { exec, hc, run, notify, window, knownAgents, agents, terminals, spaces, panes, openOverlay } from "herdr";
import { randomUUID } from "crypto";
import { approveArgs, mergeArgs, autoMergeArgs, rebaseArgs, readyArgs, retryArgs, mrArgs, noteArgs, discussionsArgs, resolveArgs, replyArgs, openThreads, noteOf, usersArgs, usersFrom, THREADS_PAGE, glabError } from "./gitlab.js";
import { findWorktree, forgetRemoved } from "./repo.js";
import { inside } from "./detect.js";
import { fillPrompt, shellArgv } from "./template.js";
import { program, canResume, sessionKey, startArgv, resumeArgv, savedArgv, liveTerminal } from "./sessions.js";

export const message = (e) => String(e?.message ?? e);

export async function glab(cfg, args, opts) {
  try { return await exec(cfg.glab, args, opts); } catch (e) {
    const m = message(e);
    if (/not found|no such file|ENOENT|cannot start|could not start/i.test(m))
      return { code: 127, stdout: "", stderr: `\`${cfg.glab}\` was not found: install glab (https://gitlab.com/gitlab-org/cli) and run \`glab auth login\`` };
    return { code: -1, stdout: "", stderr: m };
  }
}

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

async function ask(cfg, ctx, args) {
  const r = await glab(cfg, args, { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 30_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
  return r.stdout;
}

export async function readThreads(cfg, ctx, mr) {
  const threads = [];
  for (let page = 1; ; page++) {
    const list = JSON.parse(await ask(cfg, ctx, discussionsArgs(ctx.host, mr, page)));
    threads.push(...openThreads(list));
    if (list.length < THREADS_PAGE) return threads;
  }
}

export const resolveThread = (cfg, ctx, mr, id) => ask(cfg, ctx, resolveArgs(ctx.host, mr, id));

export const replyTo = async (cfg, ctx, mr, id, body) => noteOf(JSON.parse(await ask(cfg, ctx, replyArgs(ctx.host, mr, id, body))));

// Returns how many threads it resolved.
export async function resolveThreads(cfg, ctx, mr) {
  const threads = await readThreads(cfg, ctx, mr);
  for (const { id } of threads) await resolveThread(cfg, ctx, mr, id);
  return threads.length;
}

// Herdr's own dialog asks, warns about uncommitted changes, closes the space and removes the folder.
export async function offerWorktreeRemoval(ctx, mr, cx) {
  const wt = await findWorktree(exec, { root: ctx.root, vcs: ctx.vcs }, mr, ctx.on);
  if (!wt) return;
  const cwdOf = (s) => panes().find((p) => p.cwd && s.tabs.some((tab) => tab.id === p.tab))?.cwd || s.folder;
  const space = spaces().find((s) => (s.machine ?? null) === (ctx.on ?? null) && inside(cwdOf(s), wt.path));
  openOverlay({ mod: "worktree", kind: "dialog", width: 440, height: 260, props: { space: space?.id, folder: wt.path, machine: ctx.on, action: "remove" } });
  if (!wt.workspace) return;
  // ponytail: Herdr does not tell when a dialog closes, so this looks for 5 minutes, then gives up.
  for (let i = 0; i < 150; i++) {
    await cx.sleep(2000);
    if (await forgetRemoved(exec, wt, ctx.on)) return;
  }
}

export async function mergeMr(cfg, ctx, mr) {
  const r = await glab(cfg, mergeArgs(ctx.host, mr), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 60_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
}

export const autoMergeMr = (cfg, ctx, mr) => ask(cfg, ctx, autoMergeArgs(ctx.host, mr));
export const rebaseMr = (cfg, ctx, mr) => ask(cfg, ctx, rebaseArgs(ctx.host, mr));

export async function markReady(cfg, ctx, mr) {
  const json = JSON.parse(await ask(cfg, ctx, readyArgs(ctx.host, mr)));
  const errors = [...(json.errors ?? []).map((e) => e.message), ...(json.data?.mergeRequestSetDraft?.errors ?? [])];
  if (errors.length) throw new Error(errors.join("; "));
}

export const retryPipeline = (cfg, ctx, mr) => ask(cfg, ctx, retryArgs(ctx.host, mr));

export async function readDescription(cfg, ctx, mr) {
  const r = await glab(cfg, mrArgs(ctx.host, mr), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 30_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
  return String(JSON.parse(r.stdout).description ?? "");
}

export async function addNote(cfg, ctx, mr, body) {
  const r = await glab(cfg, noteArgs(ctx.host, mr, body), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 30_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
}

export async function findUsers(cfg, ctx, project, search) {
  const r = await glab(cfg, usersArgs(ctx.host, project, search), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 15_000 });
  if (r.code !== 0) throw new Error(glabError(r, ctx.host));
  return usersFrom(JSON.parse(r.stdout), search);
}

// Some agents don't read a bare last argument as their first message (Antigravity needs -i).
const PROMPT_FLAG = { agy: "-i" };
function agentStart(argv, task) {
  const prog = program(argv);
  return PROMPT_FLAG[prog] ? { argv: [...argv, PROMPT_FLAG[prog], task] } : { argv, task };
}

export function chooseAgent(list, wanted) {
  const w = String(wanted ?? "").trim().toLowerCase();
  const installed = list.filter((a) => a.installed);
  if (w) return list.find((a) => a.key.toLowerCase() === w || a.name.toLowerCase() === w) ?? null;
  return installed[0] ?? null;
}

/** @returns {{ id: string, root: string | null } | null} */
function readSession(key) {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}

async function isSaved(argv, id, on) {
  const [cmd, ...args] = savedArgv(argv, id);
  try { return (await exec(cmd, args, { on })).code === 0; } catch { return false; }
}

// The first click starts the session; the next ones follow up in it, reopened if it was closed.
async function runInSession(action, argv, name, mr, ctx) {
  const key = sessionKey(action, argv, mr, ctx), old = readSession(key);
  const followUp = fillPrompt(action.followUp || action.command, mr, ctx);
  if (old) {
    const terminal = liveTerminal(terminals(), agents(), old.id);
    if (terminal) {
      run("agent.focus", { terminal });
      const r = await hc(["send", "--", terminal, followUp]);
      if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim() || "The agent did not get the message");
      return;
    }
    if (await isSaved(argv, old.id, ctx.on)) {
      // Agents look a session up by the folder it started in.
      run("tab.new", inFolder({ name, argv: resumeArgv(argv, old.id), task: followUp }, old.root));
      return;
    }
  }
  const id = randomUUID();
  run("tab.new", inFolder({ name, argv: startArgv(argv, id), task: fillPrompt(action.command, mr, ctx) }, ctx.root));
  localStorage.setItem(key, JSON.stringify({ id, root: ctx.root ?? null }));
}

// ctx: { root, host, on }. Returns a sentence for a toast, or null.
export async function runCustom(action, mr, ctx) {
  const name = `!${mr.iid} ${action.name}`.slice(0, 40);
  if (action.kind === "agent") {
    const list = (await knownAgents({ on: ctx.on }).catch(() => [])) ?? [];
    const agent = chooseAgent(list, action.agent);
    if (!agent) throw new Error(action.agent ? `No agent called "${action.agent}" (known: ${list.map((a) => a.key).join(", ") || "none"})` : "No agent is installed");
    if (!agent.installed) throw new Error(`${agent.name} is not installed here`);
    if (action.resume && canResume(agent.run)) { await runInSession(action, agent.run, name, mr, ctx); return null; }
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

function inFolder(args, root) {
  if (root) args.folder = root;
  return args;
}

/** @param {string} title @param {string} body @param {"info" | "success" | "warning" | "error"} [level] */
export const toast = (title, body, level = "info") => notify({ title, body, level, timeout: level === "error" ? 6000 : 3000 });

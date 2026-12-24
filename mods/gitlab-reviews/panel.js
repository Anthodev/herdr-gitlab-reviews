import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { exec, spaces, panes, focused, window, layout, appHome, openOverlay, shared, setShared, nextCommand, checking } from "herdr";
import { NAME, ICON, KEY, readConfigText, installedVersion, updateState, changesState, markOwn, knownHosts } from "./store.js";
import { parseConfig, actionKey, actionShown } from "./config.js";
import { VIEWS, parseTitle, buildQuery, askFacts, graphqlArgs, fromResponse, filterMrs, inView, counts, canMergeNow, canAutoMerge, canRebase, canMarkReady, ciAllowsMerge, glabError, ago } from "./gitlab.js";
import { groupAll, pipelineFact, plural } from "./status.js";
import { changeId } from "./changes.js";
import { checkout } from "./repo.js";
import { resolveHere, hostVerdict, inside, addHost } from "./detect.js";
import { glab, openUrl, setApproval, resolveThreads, offerWorktreeRemoval, mergeMr, autoMergeMr, rebaseMr, markReady, retryPipeline, runCustom, toast, message } from "./actions.js";
import { actionIcon } from "./icons.js";
import { location } from "./location.js";
import { blockShown } from "./visibility.js";
import { isRateLimited, retryAfter, backoffSeconds, pausedText, clock } from "./ratelimit.js";
import { absoluteAvatar, initials } from "./avatar.js";
import { AvatarCache } from "./avatar-cache.js";
import { Probe } from "./probe.js";
import { CHECK_EVERY, isNewer, latestVersion, releaseUrl, install } from "./update.js";
import { button, iconButton, segmented, toneColor, ink, colors, tint, hex } from "./ui.js";

const KEEP = 20; // contexts whose last answer stays in memory
const AV = 18;
const isPanelBlock = (c) => c?.mod === NAME && c.props?.part !== "probe";
let updating = false; // shared by the mod's copies
let checkedAt = 0; // shared too; 0 again when Herdr opens, so the first panel shown checks
const EMPTY = { all: "No open merge request created by or assigned to you", created: "You have no open merge request", assigned: "No open merge request from someone else is assigned to you or awaits your review" };

function whereText(c) {
  if (c?.path) return c.path;
  return c?.root ? "No GitLab remote" : "No repository";
}

function whenText(entry, loading) {
  if (!entry?.at) return loading ? "loading…" : "";
  return `updated ${ago(new Date(entry.at).toISOString())} ago`.replace("now ago", "just now");
}

function actionTip(a) {
  if (a.kind === "agent") return `Start ${a.agent || "an agent"} with this prompt${a.resume ? ", or follow up in its session" : ""}`;
  return a.where === "background" ? "Run in the background" : "Run in a new terminal tab";
}

// GitLab's rate limits count per person and instance.
const holdKey = (ctx) => `${ctx?.on ?? ""}|${ctx?.host ?? ""}`;

function errorHint(error) {
  if (/was not found/.test(error)) return "Then refresh (r).";
  if (/rate limit/.test(error)) return "The panel asks again by itself then; a refresh waits too.";
  return "Check `glab auth status` in a terminal, then refresh.";
}

const ASK_TWICE = ["approve", "unapprove", "merge", "automerge", "rebase", "ready"];
const STEPS = {
  automerge: { run: autoMergeMr, name: "auto-merge", said: (m) => `merges into ${m.target} once its checks pass` },
  rebase: { run: rebaseMr, name: "rebase", said: (m) => `rebasing onto ${m.target}` },
  ready: { run: markReady, name: "marking it as ready", said: () => "marked as ready" },
  retry: { run: retryPipeline, name: "pipeline retry", said: () => "pipeline retried" },
};

const cutText = (cfg) => `GitLab has more: each list stops at the ${cfg.maxPerList} most recently updated.`;

function failTitle(m, what) {
  if (what === "checkout") return "Checkout failed";
  if (what === "open" || what === "pipeline") return "Could not open the browser";
  return `!${m.iid}: ${what.startsWith("custom:") ? "action" : STEPS[what]?.name ?? what} failed`;
}


export class Panel {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem("prefs") ?? "{}"); } catch { /* defaults */ }
    this.view = VIEWS.some(([v]) => v === prefs.view) ? prefs.view : "all";
    this.cfg = null;
    this.rev = shared(KEY.rev) ?? 0;
    this.stale = shared(KEY.stale) ?? 0;
    this.last = new Map(); // space id → last folder
    this.locKey = null; this.ctx = null; this.ctxKey = null;
    this.cache = new Map(); // ctxKey → { user, mrs, at, error }
    this.loading = false; this.selected = null; this.busy = new Map(); this.armed = null; this.armTimer = null;
    this.resolveSeq = 0; this.fetchSeq = 0; this.nextAt = 0; this.shown = [];
    this.forceNext = false;
    this.skip = new Map(); // holdKey → the facts this instance does not have
    this.filtering = false; this.picked = new Set();
    this.marks = new Map(); // change id → change, until it is selected or the panel is hidden
    this.held = new Map(); // holdKey → { until, level }: no request before `until`, after a 429
    this.refreshing = false;
    this.version = null;
    this.avatars = new AvatarCache();
    if (checking()) { this.cfg = parseConfig(null); return; }
    // ponytail: resolves the folder a second time while the panel shows; share its ctx if that costs.
    new Probe().track(cx);
    // A reload (a saved file) starts hidden copies too: they wait until they show.
    cx.spawn(async (cx) => { this.version = await installedVersion(); await this.readConfig(); this.forceNext = true; this.tick(cx); });
    cx.timer.every(1000, (cx) => this.tick(cx));
    cx.spawn(async (cx) => {
      for (;;) { this.command(await nextCommand(), cx); cx.notify(); }
    });
  }

  command(c, cx) {
    if (c === "focus") this.handle.focus();
    else if (c === "refresh") this.refresh(cx);
    else if (c === "settings") this.openSettings();
    else if (c === "update") this.update(cx, true);
    else if (c.startsWith("view:")) this.setView(c.slice(5));
    else if (c === "next" || c === "prev") this.move(c === "next" ? 1 : -1);
    else if (c.startsWith("act:")) this.actSelected(c.slice(4), cx);
  }

  // Herdr keeps hidden copies and their timers alive; defer work until the panel is shown.
  tick(cx) {
    if (!this.cfg) return;
    const rev = shared(KEY.rev) ?? 0, stale = shared(KEY.stale) ?? 0;
    if (rev !== this.rev) {
      this.rev = rev;
      cx.spawn(async (cx) => { await this.readConfig(); this.cache.clear(); this.forceNext = true; this.tick(cx); });
      return;
    }
    if (stale !== this.stale) { this.stale = stale; this.nextAt = 0; }
    if (window()?.visible === false) return;
    if (!this.isShown()) { this.marks.clear(); return; }
    this.takeChanges(cx);
    const force = this.forceNext;
    this.forceNext = false;
    this.follow(cx, force);
    if (!force && this.ctx && !this.loading && Date.now() >= this.nextAt) this.fetch(cx);
    if (this.cfg.avatars && !this.holdOf(this.ctx)) this.avatars.pump(cx);
    if (this.cfg.checkUpdates && Date.now() - checkedAt >= CHECK_EVERY) cx.spawn(() => this.checkUpdate().catch(() => {}));
  }

  // Shown, the panel marks the changes itself: the button's badge goes.
  takeChanges(cx) {
    const state = changesState();
    if (!state?.changed?.length) return;
    for (const c of state.changed) this.marks.set(c.id, c);
    setShared(KEY.changes, { ...state, changed: [] });
    this.nextAt = 0;
    cx.notify();
  }

  async checkUpdate() {
    checkedAt = Date.now();
    setShared(KEY.update, { latest: await latestVersion(exec) });
  }

  newVersion() {
    const latest = updateState().latest;
    return isNewer(latest, this.version) ? latest : null;
  }

  update(cx, ask = false) {
    if (updating) return;
    updating = true;
    cx.spawn(async (cx) => {
      try {
        if (!this.version) throw new Error("The installed version can't be read from the mod's mod.json");
        if (ask) await this.checkUpdate();
        const v = this.newVersion();
        if (!v) { toast("GitLab reviews", `Up to date (${this.version})`); return; }
        if (window()?.platform === "windows") throw new Error("On Windows, update by hand from the release's page");
        toast("GitLab reviews", `Installing version ${v}…`);
        await install(exec, String(appHome()), v);
        this.version = v;
        toast("GitLab reviews", `Updated to ${v}`, "success");
      } catch (e) { toast("GitLab reviews: not updated", message(e), "error"); } finally { updating = false; cx.notify(); }
    });
  }

  // An overlay is in neither the layout nor the panes.
  isShown() {
    const inLayout = blockShown(layout(), isPanelBlock);
    if (inLayout === true) return true;
    const mine = panes().filter((p) => p.mod === NAME);
    if (mine.length) return mine.some((p) => p.tab === focused()?.tab);
    return inLayout === null;
  }

  async readConfig() {
    const text = await readConfigText();
    if (this.cfg && text === this.cfgText) return false;
    this.cfgText = text; this.cfg = parseConfig(text);
    return true;
  }

  // The settings file may have been edited by hand: read it again first.
  refresh(cx) {
    if (!this.cfg || this.loading || this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      try {
        if (await this.readConfig()) { this.cache.clear(); this.follow(cx, true); } else this.manualFetch(cx);
      } finally { this.refreshing = false; }
      cx.notify();
    });
  }

  // One toast at a time (it lasts 3 s), not one per press.
  manualFetch(cx) {
    const hold = this.holdOf(this.ctx);
    if (!hold) { this.fetch(cx); return; }
    if (Date.now() - (this.holdToldAt ?? 0) < 3000) return;
    this.holdToldAt = Date.now();
    toast("GitLab reviews", `GitLab's rate limit is reached: next try at ${clock(hold.until)}`, "warning");
  }

  holdOf(ctx) {
    const h = ctx ? this.held.get(holdKey(ctx)) : null;
    return h && Date.now() < h.until ? h : null;
  }

  // Returns the wait in seconds.
  hold(ctx, cfg, r) {
    const k = holdKey(ctx), level = (this.held.get(k)?.level ?? 0) + 1;
    const wait = backoffSeconds(level, cfg.refreshSeconds, retryAfter(r));
    this.held.set(k, { until: Date.now() + wait * 1000, level });
    return wait;
  }

  follow(cx, force) {
    const loc = location({ spaces, panes, focused }, this.last);
    const key = `${loc.on ?? ""}:${loc.cwd ?? ""}`;
    if (!force && key === this.locKey) return;
    this.locKey = key;
    if (!force && this.ctx && loc.on === this.ctx.on && inside(loc.cwd, this.ctx.root)) return;
    const s = ++this.resolveSeq, cfg = this.cfg;
    cx.spawn(async (cx) => {
      const ctx = await resolveHere(exec, cfg, loc);
      if (s === this.resolveSeq) this.enter(ctx, cfg, force, cx);
    });
  }

  enter(ctx, cfg, force, cx) {
    const ctxKey = `${ctx.on ?? ""}|${ctx.host}|${cfg.scope === "project" ? ctx.path ?? "" : "*"}`;
    const changed = ctxKey !== this.ctxKey;
    this.ctx = ctx; this.ctxKey = ctxKey;
    if (changed || force) {
      this.selected = null;
      const had = this.cache.get(ctxKey);
      this.nextAt = had && !force ? had.at + cfg.refreshSeconds * 1000 : 0;
      if (!had || force || Date.now() >= this.nextAt) this.fetch(cx);
    }
    cx.notify();
  }

  notGitlab() {
    const c = this.ctx;
    return this.cfg?.scope === "project" && Boolean(c?.remote) && hostVerdict(c.remote.host, this.cfg, knownHosts()) === false;
  }

  canFetch() { return Boolean(this.cfg && this.ctx && (this.cfg.scope === "all" || this.ctx.path) && !this.notGitlab()); }

  confirm(cfg, ctx) {
    let known = addHost(knownHosts(), ctx.host);
    if (cfg.scope === "project") known = addHost(known, ctx.remote?.host);
    if (known !== knownHosts()) setShared(KEY.hosts, known);
  }

  fetch(cx) {
    if (!this.canFetch()) return;
    const hold = this.holdOf(this.ctx);
    if (hold) { this.nextAt = hold.until; return; } // before ++fetchSeq: a running request still ends `loading`
    const cfg = this.cfg, ctx = this.ctx, key = this.ctxKey, s = ++this.fetchSeq;
    this.loading = true;
    this.nextAt = Date.now() + cfg.refreshSeconds * 1000;
    cx.spawn(async (cx) => {
      const vars = cfg.scope === "project" ? { projectPath: ctx.path } : {};
      const ask = (query) => glab(cfg, graphqlArgs(ctx.host, query, vars), { cwd: ctx.root ?? undefined, on: ctx.on, timeout: 30_000 });
      const [r, facts] = await Promise.all([ask(buildQuery(cfg)), askFacts(cfg, this.skip, holdKey(ctx), ask)]);
      let wait = 0;
      const limited = [r, facts].find((x) => isRateLimited(x));
      if (limited) wait = this.hold(ctx, cfg, limited);
      else this.held.delete(holdKey(ctx));
      const entry = this.entryOf(r, facts, this.cache.get(key) ?? {}, cfg, ctx, wait);
      this.cache.delete(key); this.cache.set(key, entry);
      while (this.cache.size > KEEP) this.cache.delete(this.cache.keys().next().value);
      if (s === this.fetchSeq) { this.loading = false; this.nextAt = Date.now() + (wait || cfg.refreshSeconds) * 1000; }
      cx.notify();
    });
  }

  // A failure keeps the last list, with the error beside it. wait: rate-limit pause in seconds.
  entryOf(r, facts, old, cfg, ctx, wait) {
    const at = Date.now();
    if (wait) return { ...old, error: pausedText(wait, at), at };
    if (r.code === 0) {
      try {
        const known = facts.code === 0;
        const entry = { ...fromResponse(JSON.parse(r.stdout), known ? JSON.parse(facts.stdout) : null), error: known ? null : `Statuses are incomplete: ${glabError(facts, ctx.host)}`, at };
        this.confirm(cfg, ctx);
        return entry;
      } catch (e) { return { ...old, error: message(e), at }; }
    }
    return { ...old, error: glabError(r, ctx.host), at };
  }

  setView(view) {
    if (!VIEWS.some(([v]) => v === view)) return;
    this.view = view;
    try { localStorage.setItem("prefs", JSON.stringify({ view })); } catch { /* not kept */ }
  }

  openSettings() { openOverlay({ mod: NAME, kind: "dialog", frame: "none", width: 1, height: 1, props: { dialog: "settings" } }); }

  canCheckout(m) {
    const c = this.ctx;
    return Boolean(c?.root && c.remote && (c.path === m.project));
  }

  act(m, what, cx) {
    if (this.busy.has(m.key)) return;
    const ctx = this.ctx, cfg = this.cfg;
    if (what === "comment") {
      openOverlay({ mod: NAME, kind: "dialog", frame: "none", width: 1, height: 1, props: { dialog: "comment", mr: { iid: m.iid, project: m.project, title: m.title, url: m.url }, ctx: { host: ctx.host, root: ctx.root, on: ctx.on } } });
      return;
    }
    if (what === "description") {
      openOverlay({ mod: NAME, kind: "window", key: "glr-description", props: { dialog: "description", mr: { iid: m.iid, project: m.project, title: m.title, url: m.url }, ctx: { host: ctx.host, root: ctx.root, on: ctx.on } } });
      return;
    }
    if (what === "threads") {
      openOverlay({ mod: NAME, kind: "window", key: "glr-threads", props: { dialog: "threads", mr: { iid: m.iid, project: m.project, title: m.title, url: m.url, canComment: m.canComment }, ctx: { host: ctx.host, root: ctx.root, on: ctx.on } } });
      return;
    }
    if (what === "copy") { cx.write_to_clipboard(m.url); toast("Copied", m.url); return; }
    const arming = `${what}:${m.key}`;
    if (ASK_TWICE.includes(what) && this.armed !== arming) { this.arm(arming, cx); return; }
    this.armed = null; this.armTimer?.cancel?.();
    this.busy.set(m.key, what);
    cx.spawn(async (cx) => {
      try {
        if (what === "open") await openUrl(m.url);
        else if (what === "pipeline") await openUrl(m.pipelineUrl);
        else if (STEPS[what]) {
          await STEPS[what].run(cfg, ctx, m);
          markOwn(ctx.host, m);
          toast(`!${m.iid}: ${STEPS[what].said(m)}`, m.title, "success");
          this.fetch(cx);
        }
        else if (what === "checkout") toast(`!${m.iid} checked out`, await checkout(exec, { root: ctx.root, vcs: ctx.vcs }, ctx.remote, m, ctx.on), "success");
        else if (what === "approve" || what === "unapprove") {
          await setApproval(cfg, ctx, m, what === "approve");
          markOwn(ctx.host, m);
          toast(what === "approve" ? `!${m.iid} approved` : `!${m.iid} approval removed`, m.title, "success");
          if (what === "approve" && cfg.resolveOnApprove) await this.resolveAll(cfg, ctx, m);
          if (what === "approve" && cfg.offerWorktreeRemoval && !m.roles.includes("author") && ctx.root && ctx.path === m.project)
            cx.spawn(async (cx) => { try { await offerWorktreeRemoval(ctx, m, cx); } catch (e) { toast(`!${m.iid}: worktree cleanup failed`, message(e), "error"); } });
          this.fetch(cx);
        } else if (what === "merge") {
          await mergeMr(cfg, ctx, m);
          markOwn(ctx.host, m);
          toast(`!${m.iid} merged into ${m.target}`, m.title, "success");
          this.fetch(cx);
        } else if (what.startsWith("custom:")) {
          const a = cfg.actions[Number(what.slice(7))];
          const said = a ? await runCustom(a, m, { root: ctx.root, host: ctx.host, on: ctx.on }) : null;
          if (said) toast(a.name, said, "success");
        }
      } catch (e) {
        toast(failTitle(m, what), message(e), "error");
        if (what === "merge" || what === "approve" || STEPS[what]) this.fetch(cx);
      }
      this.busy.delete(m.key);
      cx.notify();
    });
  }

  // Its own error: the approval itself went through.
  async resolveAll(cfg, ctx, m) {
    try {
      const n = await resolveThreads(cfg, ctx, m);
      markOwn(ctx.host, m);
      toast(n ? `!${m.iid}: ${plural(n, "thread")} resolved` : `!${m.iid}: no open thread to resolve`, m.title, n ? "success" : "info");
    } catch (e) { toast(`!${m.iid} approved, but not all its threads are resolved`, message(e), "error"); }
  }

  arm(key, cx) {
    this.armed = key;
    this.armTimer?.cancel?.();
    this.armTimer = cx.timer.after(4000, (cx) => { if (this.armed === key) { this.armed = null; cx.notify(); } });
    cx.notify();
  }

  actSelected(what, cx) {
    const m = this.shown.find((x) => x.key === this.selected);
    if (!m) return;
    if (what === "checkout" && !this.canCheckout(m)) return;
    if ((what === "approve" && !m.canApprove) || (what === "comment" && !m.canComment) || (what === "unapprove" && !m.approvedByMe)) return;
    if ((what === "threads" && !m.openThreads) || (what === "pipeline" && !m.pipelineUrl) || (what === "retry" && !m.canRetry)) return;
    if (what === "merge" && !canMergeNow(m, this.cfg.mergeCi)) return;
    if ((what === "automerge" && !canAutoMerge(m, this.cfg)) || (what === "rebase" && !canRebase(m)) || (what === "ready" && !canMarkReady(m))) return;
    this.act(m, what, cx);
  }

  // Unfolded, its change is seen.
  select(m) {
    this.selected = m.key;
    this.marks.delete(changeId(this.ctx?.host, m));
  }

  move(delta) {
    const rows = this.shown;
    if (!rows.length) return;
    const at = rows.findIndex((m) => m.key === this.selected);
    const next = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + delta));
    this.select(rows[next]);
    this.scroll.scroll_to_item(next);
  }

  key(e, cx) {
    if (e.modifiers?.platform || e.modifiers?.control || e.modifiers?.alt) return;
    const rows = this.shown, at = rows.findIndex((m) => m.key === this.selected), k = e.key;
    if (k === "down" || k === "up" || k === "j" || k === "k") {
      if (!rows.length) return;
      this.move(k === "down" || k === "j" ? 1 : -1);
    } else if (k === "enter" && at >= 0) this.act(rows[at], "open", cx);
    else if (k === "escape") this.selected = null;
    else if (k === "r") this.refresh(cx);
    else if (k === "c" && at >= 0 && this.canCheckout(rows[at])) this.act(rows[at], "checkout", cx);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  header(t, n) {
    return h_flex().h(42).flex_none().px(10).gap(8).items_center().border_b(1).border_color(t.border)
      .child(image(ICON("gitlab-color")).size(16).flex_none())
      .child(segmented(t, "glr-view", VIEWS.map(([id, lbl]) => [id, lbl, n ? n[id] : null]), this.view, (id, cx) => { this.setView(id); this.scroll.scroll_to_item(0); cx.notify(); }))
      .child(div().flex_1())
      .child(iconButton(t, "glr-filter", "filter", this.picked.size ? `Only: ${[...this.picked].join(", ")}` : "Filter by status",
        (_e, cx) => { this.filtering = !this.filtering; if (!this.filtering) this.picked.clear(); cx.notify(); }, { active: this.filtering }))
      .child(iconButton(t, "glr-refresh", "refresh", "Refresh (r)", (_e, cx) => this.refresh(cx), { spin: this.loading }))
      .child(iconButton(t, "glr-settings", "settings", "Settings", () => this.openSettings()));
  }

  where(t, entry) {
    const c = this.ctx, cfg = this.cfg;
    const what = cfg?.scope === "all" ? "All projects" : whereText(c);
    const when = whenText(entry, this.loading), hold = this.holdOf(c);
    return h_flex().h(28).flex_none().px(12).gap(6).items_center().text_size(11.5).text_color(t.dim).border_b(1).border_color(t.border)
      .child(div().min_w(0).truncate().child(what))
      .when(Boolean(c?.host), (el) => el.child(div().flex_none().child("·")).child(div().flex_none().max_w(160).truncate().child(c.host)))
      .child(div().flex_1())
      .when(Boolean(entry?.error && entry?.mrs) && !hold, (el) => el.child(div().id("glr-stale").flex_none().text_color(t.ansi1).tooltip(entry.error).child("⚠")))
      .when(Boolean(hold), (el) => el.child(div().id("glr-held").flex_none().text_color(t.ansi3)
        .tooltip(entry?.error ?? "GitLab's rate limit is reached").child(`paused until ${clock(hold?.until)}`)))
      .when(!hold, (el) => el.child(div().flex_none().child(when)));
  }

  updateBar(t, v) {
    return h_flex().flex_none().px(12).py(6).gap(6).items_center().text_size(11.5).border_b(1).border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().child(`Version ${v} is available`))
      .child(button(t, "glr-up-notes", "Notes", null, (_e, cx) => {
        cx.spawn(async () => { try { await openUrl(releaseUrl(v)); } catch (e) { toast("Could not open the browser", message(e), "error"); } });
      }, { tip: "What changed, in the browser" }))
      .child(button(t, "glr-up", "Update", null, (_e, cx) => { this.update(cx); cx.notify(); }, { primary: true, busy: updating, tip: `Installed: ${this.version}` }));
  }

  dot(t, id) { return div().id(id).size(7).flex_none().rounded_full().bg(t.accent).tooltip("Its status changed"); }

  // The changes the list below does not show: another project, view or filter.
  elsewhere(t, marks) {
    return v_flex().id("glr-changed").flex_none().h(Math.min(136, 31 + 24 * marks.length)).overflow_y_scrollbar().px(8).py(6).gap(2).text_size(11.5).border_b(1).border_color(t.border)
      .child(div().px(4).text_color(t.muted).child("Also changed"))
      .children(marks.map((c) => h_flex().id(`glr-c-${c.id}`).flex_none().h(22).px(4).gap(7).items_center().rounded(5).cursor_pointer().hover((s) => s.bg(t.hover))
        .tooltip(`Open ${c.project}!${c.iid} in the browser`)
        .on_click((_e, cx) => { this.marks.delete(c.id); cx.notify(); cx.spawn(async () => { try { await openUrl(c.url); } catch (e) { toast("Could not open the browser", message(e), "error"); } }); })
        .child(this.dot(t, `glr-cd-${c.id}`))
        .child(div().flex_none().text_color(t.muted).child(`${c.project.split("/").pop()}!${c.iid}`))
        .child(div().flex_1().min_w(0).truncate().child(c.title))));
  }

  note(t, text, hint) {
    return v_flex().p(16).gap(6).text_size(12.5).text_color(t.dim)
      .child(div().child(text))
      .when(Boolean(hint), (el) => el.child(div().text_size(11.5).child(hint)));
  }

  fact(t, id, icon, tone, tip, count = null) {
    const s = svg(ICON(icon)).size(12).flex_none().text_color(ink(t, tone));
    return h_flex().id(id).flex_none().gap(3).items_center().tooltip(tip)
      .child(icon === "loader" ? s.spin(1200) : s)
      .when(count !== null, (el) => el.child(String(count)));
  }

  facts(t, m) {
    const p = pipelineFact(m.pipeline), n = m.approvedBy.length, need = m.approvalsRequired;
    const by = n ? `Approved by ${m.approvedBy.map((u) => `@${u}`).join(", ")}` : "Not approved yet";
    const talk = [plural(m.notes, "comment"), m.openThreads && plural(m.openThreads, "open thread")].filter(Boolean).join(", ");
    return h_flex().flex_none().gap(8).items_center()
      .child(this.fact(t, `glr-p-${m.key}`, p.icon, p.tone, p.tip))
      .when(need > 0 || n > 0, (el) => el.child(this.fact(t, `glr-ok-${m.key}`, "person", m.approvalsLeft || !n ? "off" : "ok", need ? `${by} (${plural(need, "approval")} required)` : by, need ? `${n}/${need}` : n)))
      .when(m.notes > 0 || m.openThreads > 0, (el) => el.child(this.fact(t, `glr-n-${m.key}`, "comment", m.openThreads ? "warn" : "off", talk, m.notes)));
  }

  actions(t, m) {
    const busy = this.busy.get(m.key), cfg = this.cfg, b = (id, icon, tip, opts = {}) =>
      iconButton(t, `glr-a-${id}-${m.key}`, busy === id ? "refresh" : icon, tip, (_e, cx) => this.act(m, id, cx),
        { ...opts, spin: busy === id, disabled: opts.disabled || busy === id });
    const shown = (id) => !cfg?.hiddenButtons.includes(id);
    const jj = this.ctx?.vcs === "jj";
    const verb = jj ? `jj new on bookmark ${m.branch}` : `Switch to ${m.branch}`;
    const checkoutTip = this.canCheckout(m) ? `${verb} (c)` : "Focus a terminal in this merge request's repository to check it out";
    const andThreads = cfg?.resolveOnApprove ? " and resolve all its threads" : "";
    const approve = this.armed === `approve:${m.key}`
      ? b("approve", "check", `Click again to approve !${m.iid}${andThreads}`, { armed: t.ansi3 })
      : b("approve", "check", `Approve this merge request${andThreads}`);
    const policy = cfg?.mergeCi ?? "any", ready = canMergeNow(m, policy);
    const notReady = ciAllowsMerge(m, policy) ? "GitLab can't merge it yet" : `Your settings wait for a pipeline that passed${policy === "passed" ? " without warnings" : ""}`;
    const merge = ready && this.armed === `merge:${m.key}`
      ? b("merge", "merge", `Click again to merge !${m.iid} into ${m.target}`, { armed: t.ansi3 })
      : b("merge", "merge", ready ? `Merge into ${m.target}` : notReady, { disabled: !ready });
    const unapprove = this.armed === `unapprove:${m.key}`
      ? b("unapprove", "check", `Click again to remove your approval of !${m.iid}`, { armed: t.ansi3 })
      : b("unapprove", "check", "Approved: remove your approval", { active: true });
    const approval = m.approvedByMe ? unapprove : approve;
    const twice = (id, icon, tip, again) => (this.armed === `${id}:${m.key}` ? b(id, icon, `Click again to ${again}`, { armed: t.ansi3 }) : b(id, icon, tip));
    const auto = cfg && canAutoMerge(m, cfg) && twice("automerge", "bolt", `Set auto-merge: into ${m.target} once its checks pass`, `let GitLab merge !${m.iid} into ${m.target} once its checks pass`);
    const buttons = {
      open: [b("open", "external", "Open in the browser (Enter)")],
      checkout: [b("checkout", "branch", checkoutTip, { disabled: !this.canCheckout(m) })],
      approve: m.canApprove || m.approvedByMe ? [approval] : [],
      merge: m.canMerge && (cfg?.mergeOthers || m.roles.includes("author")) ? [auto || merge] : [],
      rebase: canRebase(m) ? [twice("rebase", "up", `Rebase onto ${m.target}, on GitLab`, `rewrite ${m.branch} on top of ${m.target}`)] : [],
      ready: canMarkReady(m) ? [twice("ready", "icons/circle-check", "Mark as ready", `mark !${m.iid} as ready: GitLab tells its reviewers`)] : [],
      pipeline: m.pipelineUrl ? [b("pipeline", "icons/timeline", "Open the pipeline in the browser")] : [],
      retry: m.canRetry ? [b("retry", "icons/reload", "Retry the pipeline's failed and canceled jobs")] : [],
      description: [b("description", "icons/file-text", "Read the description")],
      comment: m.canComment ? [b("comment", "comment", "Add a comment")] : [],
      threads: m.openThreads ? [b("threads", "icons/messages", `Read the ${plural(m.openThreads, "open thread")}, reply or resolve`)] : [],
      copy: [b("copy", "link", "Copy the link")],
      ...Object.fromEntries((cfg?.actions ?? []).map((a, i) => [actionKey(a), actionShown(a, m.roles.includes("author")) ? [b(`custom:${i}`, actionIcon(a), `${a.name}: ${actionTip(a)}`)] : []])),
    };
    return h_flex().flex_wrap().justify_evenly().gap(2).pt(2)
      .children((cfg?.buttonOrder ?? []).filter(shown).flatMap((id) => buttons[id]));
  }

  avatar(t, m) {
    const url = this.cfg?.avatars ? absoluteAvatar(m.authorAvatar, this.ctx?.host) : null;
    const path = url ? this.avatars.path(url) : null;
    const who = m.authorName && m.authorName !== m.author ? `${m.authorName} (@${m.author})` : `@${m.author}`;
    const box = div().id(`glr-av-${m.key}`).size(AV).flex_none().rounded_full().tooltip(`Created by ${who}`);
    const mine = this.view === "all" && m.roles.includes("author");
    if (path) return box.when(mine, (el) => el.border_2().border_color(t.accent)).child(image(path).size(mine ? AV - 4 : AV).rounded_full());
    return box.flex().items_center().justify_center().bg(mine ? t.accent : t.raised).text_size(8.5).text_color(mine ? t.background : t.muted).child(initials(m.authorName, m.author));
  }

  heading(t, g) {
    return h_flex().px(8).pt(g.first ? 4 : 10).pb(3).gap(6).items_center().text_size(11.5).text_color(t.muted)
      .child(div().flex_none().when(g.id === "you", (el) => el.text_color(t.foreground).font_semibold()).child(g.label))
      .child(div().flex_none().child(String(g.items.length)))
      .child(div().flex_1().h(1).bg(t.border));
  }

  // scroll_to_item counts children: a group's heading goes inside its first row's child.
  item(t, x, group) {
    const row = this.row(t, x);
    return group ? v_flex().child(this.heading(t, group)).child(row) : row;
  }

  row(t, { m, r }) {
    const sel = this.selected === m.key, tone = r.primary.tone, mark = this.cfg?.statusMark ?? "bar";
    const color = tone === "off" ? t.border : toneColor(t, tone), bar = mark !== "fill";
    const fill = (a) => (mark !== "bar" && tone !== "off" ? tint(color, a) : null);
    const bg = sel ? fill("29") ?? t.selected : fill("1c"), over = fill("29") ?? t.hover;
    return h_flex().id(`glr-${m.key}`).flex_none().items_stretch().rounded(5).overflow_hidden().cursor_pointer()
      .when(Boolean(bg), (el) => el.bg(bg)).when(!sel, (el) => el.hover((s) => s.bg(over)))
      .on_click((_e, cx) => { if (sel) this.selected = null; else this.select(m); this.handle.focus(); cx.notify(); })
      .child(div().flex_none().w(3).when(bar, (el) => el.bg(color)))
      .child(h_flex().flex_1().min_w(0).items_start().py(5).pl(7).pr(8).gap(8)
        .child(this.avatar(t, m))
        .child(this.rowBody(t, m, r, sel)));
  }

  rowBody(t, m, r, sel) {
    const title = parseTitle(m), scope = title.scope ? `${title.scope} · ` : "", project = this.cfg?.scope === "all" ? m.project.split("/").pop() : "";
    const word = r.primary.tone === "off" ? t.muted : ink(t, r.primary.tone, 0.25);
    return v_flex().flex_1().min_w(0).gap(1)
      .child(h_flex().gap(8).items_start().line_height("18px")
        .child(div().flex_1().min_w(0).when(!sel, (el) => el.truncate()).child(`${scope}${title.text}`))
        .when(this.marks.has(changeId(this.ctx?.host, m)), (el) => el.child(h_flex().flex_none().h(18).items_center().child(this.dot(t, `glr-m-${m.key}`))))
        .child(div().flex_none().text_size(11).text_color(t.muted).child(ago(m.updatedAt))))
      .child(h_flex().gap(7).items_center().text_size(11.5).line_height("16px").text_color(t.muted)
        .child(div().id(`glr-s-${m.key}`).flex_none().text_color(word).tooltip(r.primary.why).child(r.primary.text))
        .children(r.others.map((s) => this.fact(t, `glr-s-${s.id}-${m.key}`, s.icon, s.tone, `${s.text}: ${s.why}`)))
        .when(this.view === "all" && !m.roles.includes("author"), (el) => el.child(div().flex_none().max_w(110).truncate().text_color(t.foreground).child(`@${m.author}`)))
        .child(div().flex_1().min_w(0).truncate().child([`${project}!${m.iid}`, title.ticket].filter(Boolean).join(" ")))
        .child(this.facts(t, m)))
      .when(sel, (el) => el.child(this.more(t, m, r)));
  }

  more(t, m, r) {
    const rest = [...new Set(r.all.slice(1).map((s) => s.text))].filter((x) => x !== r.primary.text).join(" · ");
    return v_flex().gap(2).text_size(11.5).line_height("16px").text_color(t.muted)
      .when(Boolean(rest), (el) => el.child(div().text_color(t.foreground).child(rest)))
      .child(h_flex().gap(5).items_center()
        .child(svg(ICON("branch")).size(12).flex_none())
        .child(div().min_w(0).truncate().child(m.branch))
        .child(div().flex_none().max_w(160).truncate().child(`→ ${m.target}`)))
      .when(m.labels.length > 0, (el) => el.child(h_flex().flex_wrap().gap_x(10)
        .children(m.labels.slice(0, 8).map((l, i) => h_flex().id(`glr-l-${i}-${m.key}`).gap(4).items_center().tooltip(l.title)
          .child(div().size(6).flex_none().rounded(2).bg(hex(l.color, t.dim)))
          .child(l.title.split("::").pop())))))
      .child(this.actions(t, m));
  }

  filters(t, items) {
    const kinds = new Map();
    for (const { r } of items) kinds.set(r.primary.text, { s: r.primary, n: (kinds.get(r.primary.text)?.n ?? 0) + 1 });
    return h_flex().flex_none().flex_wrap().gap(4).px(10).py(8).border_b(1).border_color(t.border).children([...kinds].map(([text, { s, n }]) => {
      const on = this.picked.has(text);
      return h_flex().id(`glr-f-${text}`).flex_none().h(22).px(7).gap(5).items_center().rounded(6).border_1().border_color(on ? t.accent : t.border).cursor_pointer()
        .text_size(11.5).text_color(on ? t.foreground : t.muted).when(on, (el) => el.bg(t.selected)).when(!on, (el) => el.hover((h) => h.bg(t.hover)))
        .on_click((_e, cx) => { if (!this.picked.delete(text)) this.picked.add(text); this.scroll.scroll_to_item(0); cx.notify(); })
        .child(svg(ICON(s.icon)).size(12).flex_none().text_color(ink(t, s.tone))).child(`${text} ${n}`);
    }));
  }

  blocked(t) {
    const c = this.ctx, cfg = this.cfg;
    if (!cfg || !c) return this.note(t, "Looking for the repository…");
    if (cfg.scope !== "project") return null;
    if (!c.root) return this.note(t, "Not in a repository.", "Focus a terminal inside a GitLab project, or choose “All projects” in the settings.");
    if (!c.path) return this.note(t, `No GitLab remote in this repository (looked for “${cfg.remote}”).`, "Set the remote's name in the settings, or choose “All projects”.");
    if (this.notGitlab()) return this.note(t, `This repository is not on GitLab (${c.remote.host}).`, "If it is, set this host as the GitLab host in the settings.");
    return null;
  }

  body(t, entry) {
    const cfg = this.cfg, stop = this.blocked(t);
    if (stop) return stop;
    if (!entry?.mrs) return entry?.error ? this.note(t, entry.error, errorHint(entry.error)) : this.note(t, "Loading merge requests…");
    const every = groupAll(inView(filterMrs(entry.mrs, cfg), this.view), entry.user), all = every.flatMap((g) => g.items);
    for (const text of this.picked) if (!all.some((x) => x.r.primary.text === text)) this.picked.delete(text);
    const groups = this.picked.size
      ? every.map((g) => ({ ...g, items: g.items.filter((x) => this.picked.has(x.r.primary.text)) })).filter((g) => g.items.length)
      : every;
    this.shown = groups.flatMap((g) => g.items.map((x) => x.m));
    if (!this.shown.length) {
      const hidden = inView(entry.mrs, this.view).length;
      return hidden ? this.note(t, `${plural(hidden, "merge request")} hidden by your settings.`, `See drafts and labels in the settings' List tab.${entry.more?.[this.view] ? ` ${cutText(cfg)}` : ""}`) : this.note(t, EMPTY[this.view]);
    }
    const items = groups.flatMap((g, gi) => g.items.map((x, i) => this.item(t, x, i === 0 ? { ...g, first: gi === 0 } : null)));
    if (entry.more?.[this.view]) items.push(div().flex_none().px(8).py(8).text_size(11.5).text_color(t.dim).child(cutText(cfg)));
    return v_flex().flex_1().min_h(0)
      .when(this.filtering, (el) => el.child(this.filters(t, all)))
      .child(v_flex().id("glr-list").flex_1().min_h(0).p(4).gap(2).overflow_y_scrollbar().track_scroll(this.scroll).children(items));
  }

  render() {
    const t = colors(), entry = this.ctxKey ? this.cache.get(this.ctxKey) : null;
    this.shown = [];
    const v = this.cfg?.checkUpdates ? this.newVersion() : null;
    const n = entry?.mrs && this.cfg ? Object.fromEntries(Object.entries(counts(filterMrs(entry.mrs, this.cfg))).map(([v, count]) => [v, entry.more?.[v] ? `${count}+` : count])) : null;
    const body = this.body(t, entry), here = new Set(this.shown.map((m) => changeId(this.ctx?.host, m))); // body() sets `shown`
    const rest = this.loading && !entry ? [] : [...this.marks.values()].filter((c) => !here.has(c.id));
    return v_flex().id(NAME).size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .child(this.header(t, n))
      .child(this.where(t, entry))
      .when(Boolean(v), (el) => el.child(this.updateBar(t, v)))
      .when(rest.length > 0, (el) => el.child(this.elsewhere(t, rest)))
      .child(body);
  }
}

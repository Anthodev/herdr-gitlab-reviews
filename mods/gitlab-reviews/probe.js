// A 0-px probe publishes the focused repository’s GitLab status for other mods.

import { div } from "gpui-kit";
import { exec, spaces, panes, focused, window, shared, setShared, nextCommand, checking } from "herdr";
import { ICON, KEY, knownHosts, loadConfig } from "./store.js";
import { location } from "./location.js";
import { hostVerdict, versionArgs, isVersionAnswer, resolveHere, inside, addHost } from "./detect.js";
import { glab } from "./actions.js";
import { isRateLimited, retryAfter } from "./ratelimit.js";

const RETRY = 10 * 60_000;

export class Probe {
  init(_props, cx) {
    if (checking()) return;
    this.track(cx);
    // Every shown copy gets the mod's commands: this one does nothing with them.
    cx.spawn(async () => { for (;;) await nextCommand(); });
  }

  track(cx) {
    this.last = new Map(); // space id → last folder
    this.locKey = null; this.here = null; this.seq = 0; this.cfg = null;
    this.later = new Map(); // host → { at, verdict }: not asked again before `at`; meanwhile `verdict`
    this.asking = new Set();
    this.rev = shared(KEY.rev) ?? 0;
    this.reload(cx);
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  reload(cx) {
    cx.spawn(async (cx) => { this.cfg = await loadConfig(); this.follow(cx, true); });
  }

  // Each second, and only while the window shows: no git, jj or glab behind another app.
  tick(cx) {
    if (!this.cfg || window()?.visible === false) return;
    const rev = shared(KEY.rev) ?? 0;
    if (rev !== this.rev) { this.rev = rev; this.reload(cx); return; }
    this.follow(cx, false);
    this.publish(cx);
  }

  follow(cx, force) {
    const loc = location({ spaces, panes, focused }, this.last);
    const key = `${loc.on ?? ""}:${loc.cwd ?? ""}`;
    if (!force && key === this.locKey) return;
    this.locKey = key;
    if (!force && this.here && loc.on === this.here.on && inside(loc.cwd, this.here.root)) return;
    const s = ++this.seq, cfg = this.cfg;
    cx.spawn(async (cx) => {
      const here = await resolveHere(exec, cfg, loc);
      if (s !== this.seq) return;
      this.here = here;
      this.publish(cx);
    });
  }

  verdict(cx) {
    const h = this.here, host = h?.remote?.host;
    if (!host) return false;
    const v = hostVerdict(host, this.cfg, knownHosts());
    if (v !== null) return v;
    const wait = this.later.get(host);
    if (wait && Date.now() < wait.at) return wait.verdict;
    this.ask(host, h.on, cx);
    return null;
  }

  // Sets each key only when it changed: setting one redraws every mod.
  publish(cx) {
    const h = this.here;
    const value = { gitlab: this.verdict(cx), host: h?.remote?.host ?? null, path: h?.path ?? null, root: h?.root ?? null };
    const button = value.gitlab === true ? { icon: ICON("gitlab-color"), tint: false } : null;
    const set = (key, v) => { if (JSON.stringify(shared(key) ?? null) !== JSON.stringify(v)) setShared(key, v); };
    set(KEY.here, value);
    set(KEY.button, button);
  }

  ask(host, on, cx) {
    if (this.asking.has(host)) return;
    this.asking.add(host);
    cx.spawn(async (cx) => {
      const r = await glab(this.cfg, versionArgs(host), { on, timeout: 15_000 });
      this.asking.delete(host);
      if (isVersionAnswer(r)) setShared(KEY.hosts, addHost(knownHosts(), host));
      else if (isRateLimited(r)) this.later.set(host, { at: Date.now() + Math.max(30_000, (retryAfter(r) ?? RETRY / 1000) * 1000), verdict: null });
      else this.later.set(host, { at: Date.now() + RETRY, verdict: false });
      this.publish(cx);
    });
  }

  render() { return div().id("gitlab-reviews-probe").size(0); }
}

import { div, image } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, setShared, checking, keys } from "herdr";
import { KEY, loadConfig, markOwn, readDraft, saveDraft } from "./store.js";
import { parseConfig } from "./config.js";
import { addNote, findUsers, toast, message } from "./actions.js";
import { mentionAt, fitsSearch } from "./gitlab.js";
import { absoluteAvatar, initials } from "./avatar.js";
import { AvatarCache } from "./avatar-cache.js";
import { button, colors, sendKey } from "./ui.js";

const MENTION_KEYS = ["up", "down", "enter", "tab", "escape"];
let boundKeys = null;

// The text field takes these keys first: only a binding as deep as the field wins over its own.
// The keymap is the app's, and Herdr drops these bindings when keys.json changes.
function bindMentionKeys(cx) {
  const version = JSON.stringify(keys() ?? []);
  if (version === boundKeys) return;
  cx.bind_keys(MENTION_KEYS.map((k) => ({ keystroke: k, action: `gitlab-reviews.mention_${k}`, context: "GlrMention > Input" })));
  boundKeys = version;
}

export class CommentDialog {
  init(p, cx) {
    this.p = p;
    this.sending = false; this.error = null;
    this.body = p.mr ? readDraft(p.ctx?.host, p.mr) : "";
    this.text = TextareaState.new({ placeholder: "Write a comment (Markdown)…", value: this.body, rows: 6 });
    this.text.set_selected_range({ start: this.body.length, end: this.body.length });
    this.mention = null; this.users = []; this.at = 0; this.dismissed = null;
    this.avatars = new AvatarCache();
    this.text.on("change", (_e, cx) => { this.error = null; this.keepSoon(cx); this.suggest(cx); cx.notify(); });
    this.text.on("submit", (e, cx) => { if (e?.secondary) { this.send(cx); cx.notify(); } });
    this.cfg = parseConfig(null);
    if (checking()) return;
    bindMentionKeys(cx);
    cx.timer.every(500, (cx) => { if (this.cfg.avatars && this.users.length) this.avatars.pump(cx); });
    cx.spawn(async (cx) => { this.cfg = await loadConfig(); this.text.focus(); cx.notify(); });
  }

  // Each write redraws every mod: not one per key.
  keepSoon(cx) {
    const body = this.body = this.text.value();
    cx.spawn(async (cx) => { await cx.sleep(1000); if (this.body === body) this.close(); });
  }

  close() { if (this.p.mr) saveDraft(this.p.ctx?.host, this.p.mr, this.body); }

  discard() { this.body = ""; this.close(); closeOverlay(this.p.overlay); }

  suggest(cx) {
    const m = mentionAt(this.text.value(), this.text.selected_range().end);
    if (m?.start !== this.dismissed) this.dismissed = null;
    this.mention = m && this.dismissed === null ? m : null;
    this.at = 0;
    // Enter must not pick someone from the previous search while the next one runs.
    this.users = this.mention ? this.users.filter((u) => fitsSearch(u, m.search)) : [];
    if (!this.mention) return;
    cx.spawn(async (cx) => {
      await cx.sleep(200);
      if (this.mention !== m) return;
      try {
        const users = await findUsers(this.cfg, this.p.ctx ?? {}, this.p.mr.project, m.search);
        if (this.mention !== m) return;
        this.users = users; this.at = 0;
      } catch (e) {
        if (this.mention !== m) return;
        this.error = `No user suggestions: ${message(e)}`;
      }
      cx.notify();
    });
  }

  mentionKey(key, cx) {
    const n = this.users.length;
    if (!n) return;
    if (key === "up" || key === "down") this.at = (this.at + (key === "down" ? 1 : n - 1)) % n;
    else if (key === "escape") { this.dismissed = this.mention?.start ?? null; this.mention = null; this.users = []; }
    else this.pick(this.users[this.at]);
    cx.notify();
  }

  pick(user) {
    const m = this.mention;
    this.mention = null; this.users = [];
    if (!m || !user) return;
    this.text.set_selected_range({ start: m.start, end: m.end });
    this.text.replace(`@${user.username} `);
    this.text.focus();
  }

  userRow(t, u, i) {
    const url = this.cfg.avatars ? absoluteAvatar(u.avatarUrl, this.p.ctx?.host) : null;
    const path = url ? this.avatars.path(url) : null;
    return h_flex().id(`glr-user-${u.username}`).h(24).px(6).gap(6).items_center().rounded(5).cursor_pointer()
      .when(i === this.at, (el) => el.bg(t.raised)).hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.pick(u); cx.notify(); })
      .child(path ? image(path).size(16).flex_none().rounded_full()
        : div().size(16).flex_none().rounded_full().flex().items_center().justify_center().bg(t.raised).text_size(8).text_color(t.muted).child(initials(u.name, u.username)))
      .child(div().flex_none().child(u.name))
      .child(div().min_w(0).truncate().text_color(t.dim).child(`@${u.username}`));
  }

  send(cx) {
    const body = this.text.value().trim(), mr = this.p.mr;
    if (!body || this.sending || !mr) return;
    this.sending = true;
    cx.spawn(async (cx) => {
      try {
        await addNote(this.cfg, this.p.ctx ?? {}, mr, body);
        markOwn(this.p.ctx?.host, mr);
        toast(`Comment added on !${mr.iid}`, mr.title, "success");
        setShared(KEY.stale, Date.now());
        this.discard();
      } catch (e) { this.error = message(e); this.sending = false; cx.notify(); }
    });
  }

  render() {
    const t = colors(), mr = this.p.mr ?? {}, open = this.users.length > 0;
    return v_flex().id("glr-comment").size_full().p(16).gap(10).bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .child(h_flex().gap(6).items_center()
        .child(div().flex_none().font_semibold().child(`Comment on !${mr.iid ?? "?"}`))
        .child(div().min_w(0).truncate().text_color(t.dim).child(mr.title ?? "")))
      .child(MENTION_KEYS.reduce((el, k) => el.on_action(`gitlab-reviews.mention_${k}`, (_e, cx) => this.mentionKey(k, cx)),
        div().id("glr-c-text").flex_1().min_h(0).rounded(7).border_1().border_color(t.input ?? t.border).bg(t.background).p(6))
        .when(open, (el) => el.key_context("GlrMention"))
        .child(Textarea.new(this.text).size_full().text_size(13)))
      .when(open, (el) => el.child(v_flex().id("glr-c-users").flex_none().text_size(12).children(this.users.map((u, i) => this.userRow(t, u, i)))))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(this.error)))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().text_size(11.5).text_color(t.dim).child("Posted as you, through glab."))
        .child(button(t, "glr-c-cancel", "Discard", null, () => this.discard(), { tip: "Esc closes and keeps what you wrote" }))
        .child(button(t, "glr-c-send", "Comment", "comment", (_e, cx) => this.send(cx), { primary: true, busy: this.sending, tip: sendKey() })));
  }
}

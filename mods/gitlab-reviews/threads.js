import { div } from "gpui-kit";
import { v_flex, h_flex, TextView, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, setShared, checking } from "herdr";
import { KEY, loadConfig, markOwn } from "./store.js";
import { openUrl, readThreads, replyTo, resolveThread, toast, message } from "./actions.js";
import { ago } from "./gitlab.js";
import { plural } from "./status.js";
import { previewMarkdown, linkUrl } from "./markdown.js";
import { button, iconButton, colors, sendKey } from "./ui.js";

export class ThreadsWindow {
  init(p, cx) {
    this.p = p; this.ctx = p.ctx ?? {};
    this.handle = cx.focus_handle();
    this.threads = null; this.error = null;
    this.replies = new Map(); // thread id → its text field
    this.busy = new Map(); // thread id → "reply" | "resolve"
    if (checking() || !p.mr) return;
    this.handle.focus();
    cx.spawn(async (cx) => {
      try { this.cfg = await loadConfig(); this.threads = await readThreads(this.cfg, this.ctx, p.mr); } catch (e) { this.error = message(e); }
      cx.notify();
    });
  }

  open(url, cx) {
    cx.spawn(async () => { try { await openUrl(linkUrl(url, this.p.mr.url)); } catch (e) { toast("Could not open the link", message(e), "error"); } });
  }

  startReply(th, cx) {
    const text = TextareaState.new({ placeholder: "Write a reply (Markdown)…", rows: 3 });
    text.on("submit", (e, cx) => { if (e?.secondary) this.send(th, cx); });
    this.replies.set(th.id, text);
    text.focus();
    cx.notify();
  }

  endReply(th) {
    this.replies.get(th.id)?.release();
    this.replies.delete(th.id);
  }

  run(th, what, work, cx) {
    if (this.busy.has(th.id)) return;
    this.busy.set(th.id, what);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await work();
        markOwn(this.ctx.host, this.p.mr);
        setShared(KEY.stale, Date.now());
      } catch (e) { toast(`!${this.p.mr.iid}: ${what} failed`, message(e), "error"); }
      this.busy.delete(th.id);
      cx.notify();
    });
  }

  send(th, cx) {
    const body = this.replies.get(th.id)?.value().trim();
    if (!body) return;
    this.run(th, "reply", async () => {
      th.notes.push(await replyTo(this.cfg, this.ctx, this.p.mr, th.id, body));
      this.endReply(th);
    }, cx);
  }

  resolve(th, cx) {
    this.run(th, "resolve", async () => {
      await resolveThread(this.cfg, this.ctx, this.p.mr, th.id);
      this.endReply(th);
      this.threads = this.threads.filter((x) => x !== th);
    }, cx);
  }

  // Esc never throws away a reply being written; Close does.
  escape() {
    if (![...this.replies.values()].some((r) => r.value().trim())) closeOverlay(this.p.overlay);
  }

  note(t, th, n) {
    return v_flex().gap(3)
      .child(h_flex().gap(6).items_center().text_size(11.5)
        .child(div().flex_none().font_semibold().child(`@${n.author}`))
        .child(div().text_color(t.dim).child(ago(n.at))))
      .child(TextView.markdown(`glr-t-${th.id}-${n.id}`, previewMarkdown(n.body)).raw_html(false).selectable(true).on_link_click((url, cx) => this.open(url, cx)));
  }

  thread(t, th) {
    const reply = this.replies.get(th.id), busy = this.busy.get(th.id), id = (s) => `glr-t-${s}-${th.id}`;
    const bar = h_flex().gap(8).items_center().justify_end();
    return v_flex().id(id("box")).flex_none().p(10).gap(10).rounded(8).border_1().border_color(t.border).bg(t.surface)
      .when(Boolean(th.where), (el) => el.child(div().text_size(11.5).text_color(t.muted).truncate().child(th.where)))
      .children(th.notes.map((n) => this.note(t, th, n)))
      .when(Boolean(reply), (el) => el.child(div().h(76).rounded(6).border_1().border_color(t.input ?? t.border).bg(t.background).p(6)
        .child(Textarea.new(reply).size_full().text_size(13))))
      .child(reply
        ? bar.child(button(t, id("cancel"), "Cancel", null, (_e, cx) => { this.endReply(th); cx.notify(); }, { disabled: Boolean(busy) }))
          .child(button(t, id("send"), "Reply", "comment", (_e, cx) => this.send(th, cx), { primary: true, busy: busy === "reply", disabled: Boolean(busy), tip: sendKey() }))
        : bar.when(this.p.mr.canComment, (el) => el.child(button(t, id("reply"), "Reply", "comment", (_e, cx) => this.startReply(th, cx), { disabled: Boolean(busy) })))
          .child(button(t, id("resolve"), "Resolve", "check", (_e, cx) => this.resolve(th, cx), { busy: busy === "resolve", disabled: Boolean(busy) })));
  }

  body(t) {
    if (this.error) return [div().text_color(t.ansi1).child(this.error)];
    if (!this.threads) return [div().text_color(t.dim).child("Loading the threads…")];
    if (!this.threads.length) return [div().text_color(t.dim).child("No open thread.")];
    return this.threads.map((th) => this.thread(t, th));
  }

  // A press the window doesn't stop drags it: only the title bar does.
  render() {
    const t = colors(), mr = this.p.mr ?? {};
    const still = (el) => el.on_mouse_down("left", (_e, cx) => cx.stop_propagation());
    return v_flex().id("glr-threads").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { this.escape(); cx.stop_propagation(); } })
      .child(h_flex().flex_none().px(16).py(10).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().flex_none().font_semibold().child(`!${mr.iid ?? "?"}`))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(mr.title ?? ""))
        .when(Boolean(this.threads?.length), (el) => el.child(div().flex_none().text_size(11.5).text_color(t.muted).child(plural(this.threads.length, "open thread"))))
        .child(still(h_flex().flex_none().gap(8).items_center()
          .child(iconButton(t, "glr-t-open", "external", "Open in the browser", (_e, cx) => this.open(mr.url, cx)))
          .child(button(t, "glr-t-close", "Close", null, () => closeOverlay(this.p.overlay), { tip: "Esc" })))))
      .child(still(v_flex().id("glr-t-body").flex_1().min_h(0).p(16).gap(10).overflow_y_scrollbar().children(this.body(t))));
  }
}

// The comment dialog: one plain note on a merge request (not on a line), sent through glab.

import { div } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea } from "gpui-base";
import { closeOverlay, setShared, checking } from "herdr";
import { KEY, loadConfig } from "./store.js";
import { parseConfig } from "./config.js";
import { addNote, toast, message } from "./actions.js";
import { button, colors } from "./ui.js";

export class CommentDialog {
  init(p, cx) {
    this.p = p;
    this.sending = false; this.error = null;
    this.text = TextareaState.new({ placeholder: "Write a comment (Markdown)…", rows: 6 });
    this.text.on("change", (_e, cx) => { if (this.error) { this.error = null; cx.notify(); } });
    this.cfg = parseConfig(null);
    if (checking()) return;
    cx.spawn(async (cx) => { this.cfg = await loadConfig(); this.text.focus(); cx.notify(); });
  }

  send(cx) {
    const body = this.text.value().trim(), mr = this.p.mr;
    if (!body || this.sending || !mr) return;
    this.sending = true;
    cx.spawn(async (cx) => {
      try {
        await addNote(this.cfg, this.p.ctx ?? {}, mr, body);
        toast(`Comment added on !${mr.iid}`, mr.title, "success");
        setShared(KEY.stale, Date.now());
        closeOverlay(this.p.overlay);
      } catch (e) { this.error = message(e); this.sending = false; cx.notify(); }
    });
  }

  render() {
    const t = colors(), mr = this.p.mr ?? {};
    return v_flex().id("glr-comment").size_full().p(16).gap(10).bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .child(h_flex().gap(6).items_center()
        .child(div().flex_none().font_semibold().child(`Comment on !${mr.iid ?? "?"}`))
        .child(div().min_w(0).truncate().text_color(t.dim).child(mr.title ?? "")))
      .child(div().flex_1().min_h(0).rounded(7).border_1().border_color(t.input ?? t.border).bg(t.background).p(6)
        .child(Textarea.new(this.text).size_full().text_size(13)))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(this.error)))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().text_size(11.5).text_color(t.dim).child("Posted as you, through glab."))
        .child(button(t, "glr-c-cancel", "Cancel", null, () => closeOverlay(this.p.overlay)))
        .child(button(t, "glr-c-send", "Comment", "comment", (_e, cx) => this.send(cx), { primary: true, busy: this.sending })));
  }
}

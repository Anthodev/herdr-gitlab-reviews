import { div } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { closeOverlay, checking } from "herdr";
import { loadConfig } from "./store.js";
import { openUrl, readDescription, toast, message } from "./actions.js";
import { previewMarkdown, linkUrl } from "./markdown.js";
import { button, iconButton, colors } from "./ui.js";

export class DescriptionWindow {
  init(p, cx) {
    this.p = p;
    this.handle = cx.focus_handle();
    this.text = null; this.error = null;
    if (checking() || !p.mr) return;
    this.handle.focus();
    cx.spawn(async (cx) => {
      try { this.text = previewMarkdown(await readDescription(await loadConfig(), p.ctx ?? {}, p.mr)); } catch (e) { this.error = message(e); }
      cx.notify();
    });
  }

  open(url, cx) {
    cx.spawn(async () => { try { await openUrl(linkUrl(url, this.p.mr.url)); } catch (e) { toast("Could not open the link", message(e), "error"); } });
  }

  body(t) {
    if (this.error) return div().text_color(t.ansi1).child(this.error);
    if (this.text === null) return div().text_color(t.dim).child("Loading the description…");
    if (!this.text) return div().text_color(t.dim).child("This merge request has no description.");
    return TextView.markdown("glr-d-text", this.text).raw_html(false).selectable(true).on_link_click((url, cx) => this.open(url, cx));
  }

  // A press the window doesn't stop drags it: only the title bar does.
  render() {
    const t = colors(), mr = this.p.mr ?? {}, close = () => closeOverlay(this.p.overlay);
    const still = (el) => el.on_mouse_down("left", (_e, cx) => cx.stop_propagation());
    return v_flex().id("glr-description").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground).text_size(13)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().flex_none().px(16).py(10).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().flex_none().font_semibold().child(`!${mr.iid ?? "?"}`))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(mr.title ?? ""))
        .child(still(h_flex().flex_none().gap(8).items_center()
          .child(iconButton(t, "glr-d-open", "external", "Open in the browser", (_e, cx) => this.open(mr.url, cx)))
          .child(button(t, "glr-d-close", "Close", null, close, { tip: "Esc" })))))
      .child(still(v_flex().id("glr-d-body").flex_1().min_h(0).p(16).overflow_y_scrollbar().child(this.body(t))));
  }
}

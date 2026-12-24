import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { settings, closeOverlay, shared, setShared } from "herdr";
import { savedSize, fitSize, dragSize } from "./size.js";
import { KEY } from "./store.js";
import { colors } from "./ui.js";

const zoom = () => Number(settings()?.zoom) || 1;

function viewport() {
  const v = /** @type {any} */ (globalThis).window?.viewport_size?.();
  return v ? [v.width / zoom(), v.height / zoom()] : [1280, 800];
}

/** Draws a dialog or window at a size its bottom right corner changes, kept per `props.dialog`. */
export class Resizer {
  constructor(p) {
    this.p = p; this.key = `${KEY.size}.${p.dialog}`; this.drag = null;
    this.size = savedSize(shared(this.key));
  }

  start(e, cx) {
    cx.stop_propagation();
    if (e.click_count > 1) { this.drag = null; this.size = null; setShared(this.key, null); cx.notify(); return; }
    const from = this.shown, z = zoom(), b = e.bounds;
    const middle = b ? [(b.x + b.width) / z - from[0] / 2, (b.y + b.height) / z - from[1] / 2] : [0, 0];
    // A window stays centered until it is dropped somewhere.
    const centered = this.view.map((v, i) => Math.abs(middle[i] - v / 2) < 3);
    this.drag = { x: e.position.x, y: e.position.y, from, centered };
    cx.notify();
  }

  move(e, cx) {
    if (e.pressed_button !== "left") { this.end(cx); return; }
    this.size = fitSize(this.p.dialog, dragSize(this.drag, e.position, zoom()), this.view);
    cx.notify();
  }

  end(cx) {
    if (!this.drag) return;
    this.drag = null;
    if (this.size) setShared(this.key, this.size);
    cx.notify();
  }

  render(face) {
    const t = colors();
    this.view = viewport();
    const [w, h] = this.shown = fitSize(this.p.dialog, this.size, this.view);
    const box = div().id("glr-resize").relative().flex_none().w(w).h(h).child(face)
      .when(Boolean(this.drag), (el) => el.cursor_nwse_resize()
        .on_window_mouse_move((e, cx) => { if (this.drag) this.move(e, cx); })
        .on_window_mouse_up("left", (_e, cx) => this.end(cx)))
      .child(div().id("glr-resize-grip").absolute().right(0).bottom(0).size(16).cursor_nwse_resize()
        .on_mouse_down("left", (e, cx) => this.start(e, cx))
        .child(div().absolute().right(4).bottom(4).size(7).border_r(2).border_b(2).border_color(this.drag ? t.accent : t.dim)));
    if (["description", "threads"].includes(this.p.dialog)) return box;
    // The host fixes a dialog's width: the others fill the app's window and draw their own box in it.
    return v_flex().id("glr-backdrop").size_full().items_center().justify_center()
      .on_mouse_down("left", () => closeOverlay(this.p.overlay))
      .child(box.rounded(10).border_1().border_color(t.border).overflow_hidden().shadow_lg()
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()));
  }
}

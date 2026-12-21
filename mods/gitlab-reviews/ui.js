import { div, svg, PathBuilder, Background } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme } from "herdr";
import { ICON } from "./store.js";

// theme() as the builders' color type (herdr.d.ts types its values as plain strings).
/** @returns {Record<string, any>} */
export const colors = () => theme();

const HEX = /^#[0-9a-f]{3,8}$/i;
export const hex = (c, fallback) => (HEX.test(String(c ?? "")) ? c : fallback);
// A theme color at alpha `a` (two hex digits), replacing a glass theme's own alpha (#rrggbbaa).
// ponytail: null for #rgb, so no tint; expand it if a theme ever gives one.
/** @returns {`#${string}` | null} */
export const tint = (c, a) => (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(String(c ?? "")) ? `#${c.slice(1, 7)}${a}` : null);

const RECT = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
// Diagonal hatching over the parent's box (a relative() parent, this its first child): .bg() takes a color only.
export const hatch = (color, width = 3, interval = 10) => div().absolute().top(0).left(0).size_full()
  .child(globalThis.window.paint_path(RECT, Background.pattern_slash(color, width, interval)).absolute().top(0).left(0).size_full());

export function toneColor(t, tone) {
  return { ok: t.ansi2, bad: t.ansi1, busy: t.ansi4, wait: t.ansi3, manual: t.ansi5, off: t.dim }[tone] ?? t.dim;
}

export function button(t, id, label, icon, onClick, opts = {}) {
  const off = Boolean(opts.disabled || opts.busy);
  const fg = opts.primary ? t.solid_foreground ?? t.accent_foreground : opts.danger ? t.ansi1 : t.foreground;
  const bg = opts.primary ? t.solid ?? t.accent : t.raised;
  return h_flex().id(id).flex_none().h(24).px(8).gap(5).items_center().rounded(6).text_size(12)
    .bg(bg).text_color(fg).border_1().border_color(opts.primary ? bg : t.border)
    .when(off, (el) => el.opacity(0.5))
    .when(!off, (el) => el.cursor_pointer().hover((s) => (opts.primary ? s.opacity(0.9) : s.bg(t.hover))))
    .when(Boolean(opts.tip), (el) => el.tooltip(opts.tip))
    .on_click((e, cx) => { cx.stop_propagation(); if (!off) onClick(e, cx); })
    .when(Boolean(icon) && !opts.busy, (el) => el.child(svg(ICON(icon)).size(12).flex_none()))
    .when(Boolean(opts.busy), (el) => el.child(div().flex_none().w(10).frames(["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"], 90)))
    .when(Boolean(label), (el) => el.child(div().truncate().child(label)));
}

export function iconButton(t, id, icon, tip, onClick, { active = false, spin = false, disabled = false, armed = null } = {}) {
  return div().id(id).h(24).min_w(24).flex_none().flex().items_center().justify_center().gap(2).rounded(6)
    .text_color(armed ?? (active ? t.accent : t.muted)).tooltip(tip)
    .when(Boolean(armed), (el) => el.px(5).bg(tint(armed, "33")).border_1().border_color(armed).text_size(12).font_semibold())
    .when(disabled, (el) => el.opacity(0.4))
    .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)))
    .on_click((e, cx) => { cx.stop_propagation(); if (!disabled) onClick(e, cx); })
    .child(spin ? svg(ICON(icon)).size(14).spin(900) : svg(ICON(icon)).size(14))
    .when(Boolean(armed), (el) => el.child("?"));
}

// A segmented control: items [[id, label, count?]], the chosen id, pick(id, cx).
export function segmented(t, prefix, items, chosen, pick) {
  return h_flex().flex_none().h(24).p(2).gap(2).items_center().rounded(7).bg(t.raised).children(items.map(([id, label, count]) => {
    const on = chosen === id;
    return h_flex().id(`${prefix}-${id}`).h(20).px(7).gap(5).items_center().rounded(5).cursor_pointer().text_size(12)
      .text_color(on ? t.foreground : t.dim).when(on, (el) => el.bg(t.background)).when(!on, (el) => el.hover((s) => s.text_color(t.foreground)))
      .on_click((_e, cx) => pick(id, cx))
      .child(label)
      .when(count !== undefined && count !== null, (el) => el.child(div().text_size(11).text_color(on ? t.muted : t.dim).child(String(count))));
  }));
}

export function toggle(t, id, on, flip) {
  return div().id(id).w(30).h(18).flex_none().rounded(9).p(2).cursor_pointer().flex().items_center()
    .bg(on ? t.solid ?? t.accent : t.raised).border_1().border_color(on ? t.solid ?? t.accent : t.border)
    .when(on, (el) => el.justify_end())
    .on_click((_e, cx) => flip(cx))
    .child(div().size(12).rounded(6).bg(on ? t.solid_foreground ?? t.background : t.muted));
}

export function label(t, text, color) {
  return div().flex_none().px(5).h(16).flex().items_center().rounded(4).text_size(10.5)
    .bg(hex(color?.bg, t.raised)).text_color(hex(color?.fg, t.foreground)).child(text);
}

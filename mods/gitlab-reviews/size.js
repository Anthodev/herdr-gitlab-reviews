const MIN = [360, 220], MARGIN = 24;
const DEFAULTS = { settings: () => [620, 720], comment: () => [520, 320], description: (view) => [640, view[1] * 0.7], threads: (view) => [640, view[1] * 0.7] };

/** A saved [width, height], or null when it is not one. */
export function savedSize(v) {
  return Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && n > 0) ? v : null;
}

/** The size to draw: the saved one or the default, never larger than the app's window. */
export function fitSize(name, saved, view) {
  return (saved ?? DEFAULTS[name](view)).map((v, i) => Math.round(Math.min(Math.max(v, MIN[i]), view[i] - MARGIN)));
}

/** A centered box grows on both sides: twice the pointer's move keeps its corner under the pointer. */
export function dragSize(drag, position, zoom) {
  return [position.x - drag.x, position.y - drag.y].map((d, i) => drag.from[i] + (d / zoom) * (drag.centered[i] ? 2 : 1));
}

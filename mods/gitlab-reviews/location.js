// Which folder the panel follows: the focused terminal's; when a mod pane has the focus, a
// terminal of the same tab; else the last folder seen in this space; else the space's folder.
// Pure: Herdr's spaces, panes and focused come in as functions, so tests run it in node.
// last: Map space id → { cwd, on }, written here.
export function location({ spaces, panes, focused }, last) {
  const space = spaces().find((s) => s.active), f = focused();
  const on = space?.machine ?? null;
  let pane = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  if (pane && !pane.terminal) pane = panes().find((p) => p.tab === pane.tab && p.terminal && p.cwd) ?? null;
  const cwd = pane?.cwd || f?.cwd;
  if (cwd) { if (space) last.set(space.id, { cwd, on }); return { cwd, on }; }
  if (!space) return { cwd: null, on };
  return last.get(space.id) ?? { cwd: space.folder || null, on };
}

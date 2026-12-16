// Whether a mod's block is on screen, from the layout tree (layout()): Herdr keeps a copy alive
// while it is hidden (another child of its stack, a hidden column) and its timers keep running,
// so the panel asks this before any work. Pure: tests/visibility.test.mjs runs it in node.

// root: layout(). match(content): whether a block's content is the mod's.
// null: no such block in the tree (the copy is a pane or an overlay: shown as far as is known);
// true: one of them is on screen; false: all of them are hidden.
export function blockShown(root, match) {
  let found = false;
  const walk = (node, visible) => {
    if (!node || typeof node !== "object") return false;
    const here = visible && !node.hidden;
    if (node.content && match(node.content)) {
      found = true;
      if (here) return true;
    }
    const kids = Array.isArray(node.children) ? node.children : [];
    // A stack shows one child: its `active`, else its first.
    const active = node.type === "stack" ? node.active ?? kids[0]?.id : undefined;
    for (const c of kids) if (walk(c, here && (active === undefined || c?.id === active))) return true;
    for (const f of Array.isArray(node.floating) ? node.floating : []) if (walk(f, here)) return true;
    return false;
  };
  const on = walk(root, true);
  return found ? on : null;
}

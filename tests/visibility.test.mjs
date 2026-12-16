import { test } from "node:test";
import assert from "node:assert/strict";
import { blockShown } from "../mods/gitlab-reviews/visibility.js";

const isPanel = (c) => c?.mod === "gitlab-reviews" && c.props?.part !== "probe";
const panel = { id: "gitlab", type: "block", content: { mod: "gitlab-reviews" } };
const probe = { id: "gitlab-probe", type: "block", content: { mod: "gitlab-reviews", props: { part: "probe" } }, size: { px: 0 } };
const files = { id: "files", type: "block", content: { mod: "roundup-files" } };
// Kumi's shape: a hidden-able column holding a stack.
const kumi = (active, hidden) => ({
  id: "root", type: "row", children: [
    { id: "main", type: "block", content: { tab: "active" } },
    { id: "panel", type: "column", hidden, children: [{ id: "panel-body", type: "stack", active, children: [files, panel] }] },
    probe,
  ],
});

test("a stack child shows only while it is the active one, in a shown column", () => {
  assert.equal(blockShown(kumi("gitlab", false), isPanel), true);
  assert.equal(blockShown(kumi("files", false), isPanel), false);
  assert.equal(blockShown(kumi("gitlab", true), isPanel), false);
});

test("a stack without active shows its first child", () => {
  const root = { id: "s", type: "stack", children: [panel, files] };
  assert.equal(blockShown(root, isPanel), true);
  assert.equal(blockShown({ id: "s", type: "stack", children: [files, panel] }, isPanel), false);
});

test("not in the layout: null; floating blocks count", () => {
  assert.equal(blockShown({ id: "r", type: "row", children: [files] }, isPanel), null);
  assert.equal(blockShown(null, isPanel), null);
  assert.equal(blockShown({ id: "r", type: "row", children: [files], floating: [panel] }, isPanel), true);
  assert.equal(blockShown({ id: "r", type: "row", hidden: true, children: [], floating: [panel] }, isPanel), false);
});

test("several copies: shown when any one is", () => {
  const root = { id: "r", type: "row", children: [{ ...panel, hidden: true }, { ...panel, id: "g2" }] };
  assert.equal(blockShown(root, isPanel), true);
});

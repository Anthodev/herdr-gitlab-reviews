import { test } from "node:test";
import assert from "node:assert/strict";
import { savedSize, fitSize, dragSize } from "../mods/gitlab-reviews/size.js";

test("a saved size that is not one is ignored", () => {
  assert.deepEqual(savedSize([700, 500]), [700, 500]);
  for (const bad of [null, undefined, "", [1], [-1, 5], ["a", 2], {}]) assert.equal(savedSize(bad), null);
});

test("a size stays between the minimum and the app's window", () => {
  assert.deepEqual(fitSize("description", null, [1600, 1000]), [640, 700]);
  assert.deepEqual(fitSize("comment", [10, 10], [1600, 1000]), [360, 220]);
  assert.deepEqual(fitSize("settings", [5000, 5000], [1000, 700]), [976, 676]);
});

test("a drag follows the pointer, on both sides when centered, whatever the zoom", () => {
  const drag = { x: 100, y: 100, from: [500, 400], centered: [true, false] };
  assert.deepEqual(dragSize(drag, { x: 150, y: 80 }, 1), [600, 380]);
  assert.deepEqual(dragSize(drag, { x: 150, y: 80 }, 2), [550, 390]);
});

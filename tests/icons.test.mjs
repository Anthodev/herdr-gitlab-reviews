import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { normalizeAction } from "../mods/gitlab-reviews/config.js";
import { SUGGESTED, actionIcon, searchIcons } from "../mods/gitlab-reviews/icons.js";

const action = (icon, kind = "shell") => normalizeAction({ name: "x", command: "y", kind, icon });

test("icons: a chosen name is kept, a path is refused, none falls back to the kind's icon", () => {
  assert.equal(actionIcon(action(" git-merge ")), "icons/git-merge");
  for (const bad of ["../lock", "a/b", "A", "x.svg", "", 3, undefined]) assert.equal(actionIcon(action(bad)), "terminal");
  assert.equal(actionIcon(action("", "agent")), "sparkles");
});

test("icons: the suggested ones and the defaults exist", () => {
  for (const f of [...SUGGESTED.map((n) => `icons/${n}`), "sparkles", "terminal"])
    assert.ok(existsSync(new URL(`../mods/gitlab-reviews/${f}.svg`, import.meta.url)), f);
});

test("icons: search takes every word, best match first, up to the maximum", () => {
  const names = ["ad-off", "bug-off", "debug", "bug", "star"];
  assert.deepEqual(searchIcons(names, "Bug", 9), ["bug", "bug-off", "debug"]);
  assert.deepEqual(searchIcons(names, "off bug", 9), ["bug-off"]);
  assert.deepEqual(searchIcons(names, "bug", 1), ["bug"]);
  assert.deepEqual(searchIcons(names, " ", 9), ["star", "bug"].sort((a, b) => SUGGESTED.indexOf(a) - SUGGESTED.indexOf(b)));
});

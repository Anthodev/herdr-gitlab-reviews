import { test } from "node:test";
import assert from "node:assert/strict";
import { previewMarkdown, linkUrl } from "../mods/gitlab-reviews/markdown.js";

test("previewMarkdown: comments out, images as links, code untouched", () => {
  assert.equal(previewMarkdown(null), "");
  assert.equal(previewMarkdown("<!-- template\nhint -->\n## What"), "## What");
  assert.equal(previewMarkdown("![shot](/uploads/a/b.png){width=10 height=5} x"), "[🖼 shot](/uploads/a/b.png) x");
  assert.equal(previewMarkdown('<img width="9" src="https://h/i.png" />'), "[🖼 image](https://h/i.png)");
  assert.equal(previewMarkdown("<details><summary>More</summary>text</details>").replace(/\n+/g, "|"), "More|text");
  const code = "`<br>` and\n```html\n<!-- kept --><p>![a](b)</p>\n```";
  assert.equal(previewMarkdown(code), code);
  assert.equal(previewMarkdown("a <pre> b"), "a <pre> b");
});

test("linkUrl: relative to the project or the instance", () => {
  const mr = "https://h.io/g/p/-/merge_requests/1";
  assert.equal(linkUrl("/uploads/a/b.png", mr), "https://h.io/g/p/uploads/a/b.png");
  assert.equal(linkUrl("/g/q/-/issues/2", mr), "https://h.io/g/q/-/issues/2");
  assert.equal(linkUrl("https://x.io/", mr), "https://x.io/");
});

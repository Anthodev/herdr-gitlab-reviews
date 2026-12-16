import { test } from "node:test";
import assert from "node:assert/strict";
import { absoluteAvatar, avatarName, imageExt, initials } from "../mods/gitlab-reviews/avatar.js";

test("absoluteAvatar: relative uploads get the host and a 48 px size, Gravatar stays", () => {
  assert.equal(absoluteAvatar("/uploads/-/system/user/avatar/12/avatar.png?v=3", "git.corp.io"),
    "https://git.corp.io/uploads/-/system/user/avatar/12/avatar.png?v=3&width=48");
  assert.equal(absoluteAvatar("https://gitlab.com/uploads/-/system/user/avatar/1/a.png", "x"),
    "https://gitlab.com/uploads/-/system/user/avatar/1/a.png?width=48");
  const g = "https://secure.gravatar.com/avatar/abc?s=80&d=identicon";
  assert.equal(absoluteAvatar(g, "gitlab.com"), g);
  assert.equal(absoluteAvatar("/uploads/x.png", ""), null);
  assert.equal(absoluteAvatar("//evil.example/x.png", "h"), null);
  assert.equal(absoluteAvatar("file:///etc/passwd", "h"), null);
  assert.equal(absoluteAvatar(null, "h"), null);
});

test("avatarName is stable, 14 hex digits, different per URL", () => {
  const a = avatarName("https://h/a.png");
  assert.match(a, /^[0-9a-f]{14}$/);
  assert.equal(avatarName("https://h/a.png"), a);
  assert.notEqual(avatarName("https://h/b.png"), a);
});

test("imageExt recognizes images by their bytes only", () => {
  const pad = (head) => Uint8Array.from([...head, ...new Array(16).fill(0)]);
  assert.equal(imageExt(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  assert.equal(imageExt(pad([0xff, 0xd8, 0xff, 0xe0])), "jpg");
  assert.equal(imageExt(pad([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])), "gif");
  assert.equal(imageExt(pad([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])), "webp");
  assert.equal(imageExt(new TextEncoder().encode("<!DOCTYPE html><html>sign in</html>")), null);
  assert.equal(imageExt(Uint8Array.from([0x89, 0x50])), null);
  assert.equal(imageExt(null), null);
});

test("initials", () => {
  assert.equal(initials("Ada Lovelace", "ada"), "AL");
  assert.equal(initials("Jean-Pierre de la Fontaine", "jp"), "JF");
  assert.equal(initials("cher", "c"), "C");
  assert.equal(initials("", "john.doe"), "JD");
  assert.equal(initials("Élodie", "e"), "É");
  assert.equal(initials("", ""), "?");
});

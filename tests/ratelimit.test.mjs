import { test } from "node:test";
import assert from "node:assert/strict";
import { isRateLimited, retryAfter, backoffSeconds, duration, rateLimitText, clock, pausedText, MAX_BACKOFF } from "../mods/gitlab-reviews/ratelimit.js";
import { glabError } from "../mods/gitlab-reviews/gitlab.js";

// What glab api prints for a 429, with and without its hint line.
const hinted = { code: 1, stdout: "Retry later\n", stderr: "glab: HTTP 429\nglab: rate limited by throttle_authenticated_api, retry after 1m30s\n" };
const bare = { code: 1, stdout: "Retry later\n", stderr: "glab: HTTP 429\n" };

test("isRateLimited: glab's 429 forms, not other errors", () => {
  assert.equal(isRateLimited(hinted), true);
  assert.equal(isRateLimited(bare), true);
  assert.equal(isRateLimited({ code: 1, stdout: "", stderr: "glab: 429 Too Many Requests" }), true);
  assert.equal(isRateLimited({ code: 1, stdout: "Retry later", stderr: "" }), true);
  assert.equal(isRateLimited({ code: 1, stdout: "", stderr: "glab: 401 Unauthorized (HTTP 401)" }), false);
  assert.equal(isRateLimited({ code: 1, stdout: '{"title":"Fix HTTP 4290 parser"}', stderr: "glab: HTTP 500" }), false);
  assert.equal(isRateLimited({ code: 0, stdout: "Retry later", stderr: "" }), false);
  assert.equal(isRateLimited(null), false);
});

test("retryAfter reads Go durations from glab's hint", () => {
  assert.equal(retryAfter(hinted), 90);
  assert.equal(retryAfter({ stderr: "glab: rate limited, retry after 45s" }), 45);
  assert.equal(retryAfter({ stderr: "glab: rate limited, retry after 2h0m0s" }), 7200);
  assert.equal(retryAfter({ stderr: "glab: rate limited, retry after 0s" }), 0);
  assert.equal(retryAfter({ stderr: "retry after 1.5s" }), 2);
  assert.equal(retryAfter(bare), null);
  assert.equal(retryAfter({ stderr: "retry after soon" }), null);
});

test("backoffSeconds: GitLab's wait, else doubling from twice the refresh", () => {
  assert.equal(backoffSeconds(1, 120, 90), 91);
  assert.equal(backoffSeconds(3, 120, 5), 30);
  assert.equal(backoffSeconds(1, 120, 999_999), 86_400);
  assert.equal(backoffSeconds(1, 120, null), 240);
  assert.equal(backoffSeconds(2, 120, null), 480);
  assert.equal(backoffSeconds(1, 30, null), 120);
  assert.equal(backoffSeconds(10, 120, null), MAX_BACKOFF);
});

test("duration and the sentences", () => {
  assert.equal(duration(45), "45 s");
  assert.equal(duration(240), "4 min");
  assert.equal(duration(3600), "1 h");
  assert.equal(duration(5400), "1 h 30 min");
  assert.equal(rateLimitText(hinted), "GitLab's rate limit is reached: try again in 2 min");
  assert.equal(rateLimitText(bare), "GitLab's rate limit is reached: try again in a few minutes");
  assert.equal(glabError(hinted, "gitlab.com"), "GitLab's rate limit is reached: try again in 2 min");
  const now = new Date(2026, 11, 16, 14, 2, 30).getTime();
  assert.equal(clock(now), "14:02");
  assert.equal(pausedText(240, now), "GitLab's rate limit is reached. Next try at 14:06 (in 4 min).");
});

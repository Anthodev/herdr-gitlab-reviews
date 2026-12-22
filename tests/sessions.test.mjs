import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canResume, sessionKey, startArgv, resumeArgv, savedArgv, liveTerminal } from "../mods/gitlab-reviews/sessions.js";

const ID = "01a29957-7db7-41fc-92ec-1c5a914282c4";

test("sessions: launch flags of each agent", () => {
  assert.ok(canResume(["/usr/local/bin/claude"]));
  assert.ok(!canResume(["codex"]));
  assert.ok(!canResume(undefined));
  assert.deepEqual(startArgv(["claude", "--x"], ID), ["claude", "--x", "--session-id", ID]);
  assert.deepEqual(resumeArgv(["claude"], ID), ["claude", "--resume", ID]);
  assert.deepEqual(resumeArgv(["pi"], ID), ["pi", "--session-id", ID]);
});

test("sessions: one per action, merge request, project, agent and machine", () => {
  const mr = { iid: "12", project: "g/p" }, ctx = { host: "h", on: null };
  const keys = [
    sessionKey({ name: "Review" }, ["pi"], mr, ctx),
    sessionKey({ name: "Conflicts" }, ["pi"], mr, ctx),
    sessionKey({ name: "Review" }, ["claude"], mr, ctx),
    sessionKey({ name: "Review" }, ["pi"], { ...mr, iid: "13" }, ctx),
    sessionKey({ name: "Review" }, ["pi"], { ...mr, project: "g/q" }, ctx),
    sessionKey({ name: "Review" }, ["pi"], mr, { ...ctx, on: "vps" }),
  ];
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(sessionKey({ name: "Review" }, ["pi"], { ...mr, iid: 12 }, ctx), keys[0]);
});

test("sessions: a live one is found by its id, not once its agent quit", () => {
  const terminals = [{ address: "t1", argv: ["zsh"] }, { address: "t2", argv: ["zsh", "-lic", "pi", "--session", `/s/x_${ID}.jsonl`] }];
  assert.equal(liveTerminal(terminals, [{ address: "t1" }, { address: "t2" }], ID), "t2");
  assert.equal(liveTerminal(terminals, [{ address: "t1" }], ID), null);
});

test("sessions: a saved one is found on disk", () => {
  const home = mkdtempSync(join(tmpdir(), "glr home "));
  const env = { PATH: process.env.PATH, HOME: home };
  const saved = (agent) => { const [cmd, ...args] = savedArgv([agent], ID); return spawnSync(cmd, args, { env }).status === 0; };
  try {
    for (const [agent, dir, file] of [["claude", ".claude/projects/-r", `${ID}.jsonl`], ["pi", ".pi/agent/sessions/--r--", `2026-12-22_${ID}.jsonl`]]) {
      assert.equal(saved(agent), false);
      mkdirSync(join(home, dir), { recursive: true });
      writeFileSync(join(home, dir, file), "");
      assert.equal(saved(agent), true);
    }
  } finally { rmSync(home, { recursive: true, force: true }); }
});

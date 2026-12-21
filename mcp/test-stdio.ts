import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { createContributorCore, DISCLOSURE, type ContributorSnapshotBundle, type ImpactKarmaSeed } from "./core.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const snapshot = JSON.parse(readFileSync(join(ROOT, "dist/contributors.json"), "utf8")) as ContributorSnapshotBundle;
const impactKarma = JSON.parse(readFileSync(join(ROOT, "dist/impact-karma.json"), "utf8")) as ImpactKarmaSeed;

describe("contributor MCP core", () => {
  const core = createContributorCore(snapshot, impactKarma, { transport: "stdio" });

  it("discovers tools with AI disclosure", () => {
    const res = core.handleMessage({ jsonrpc: "2.0", id: 1, method: "server/discover" });
    const result = res?.result as { instructions: string; supportedVersions: string[] };
    assert.equal(result.instructions, DISCLOSURE);
    assert.ok(result.supportedVersions.includes("2026-07-28"));

    const list = core.handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = (list?.result as { tools: Array<{ name: string }> }).tools;
    assert.equal(tools.length, 5);
  });

  it("returns contributor summary and impact karma metadata", () => {
    const summary = core.runTool("contributor_summary", {}) as { contributors_count: number; formula: string };
    assert.equal(summary.contributors_count, snapshot.contributors.length);
    assert.equal(summary.formula, "abs(additions) + abs(deletions)");

    const karma = core.runTool("contributor_impact_karma", {}) as { min_ratings: number; visibility_mode: string };
    assert.equal(karma.min_ratings, 10);
    assert.equal(karma.visibility_mode, "full-public");
  });

  it("filters contributor leaderboard by window and rejects invalid arguments", () => {
    const res = core.runTool("contributor_leaderboard", { window: "all_time" }) as { window: string; count: number };
    assert.equal(res.window, "all_time");
    assert.equal(res.count, snapshot.contributors.length);
    assert.throws(() => core.runTool("contributor_leaderboard", { window: "decade" }), /window must be/);
    assert.throws(() => core.runTool("contributor_profile", { id: "   " }), /id is required/);
  });
});

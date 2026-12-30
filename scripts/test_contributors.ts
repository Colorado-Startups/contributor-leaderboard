import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  computeLinesChanged,
  isBotContributor,
  normalizeContributorId,
} from "./contributor-math.ts";
import { buildArtifacts, parseRegionOptIns } from "./validate_and_build.ts";

describe("contributor math", () => {
  it("weights deletions equally with additions", () => {
    assert.equal(computeLinesChanged(100, 40), 140);
    assert.equal(computeLinesChanged(-100, -40), 140);
    assert.equal(computeLinesChanged(0, 50), 50);
  });

  it("normalizes GitHub handles to kebab slugs", () => {
    assert.equal(normalizeContributorId("Paul_CO-Startups"), "paul-co-startups");
    assert.equal(normalizeContributorId("  alice.dev-- "), "alice-dev");
  });

  it("excludes bot and AI automation accounts", () => {
    assert.equal(isBotContributor("dependabot[bot]"), true);
    assert.equal(isBotContributor("claude"), true);
    assert.equal(isBotContributor("custom-helper", "Bot"), true);
    assert.equal(isBotContributor("builder-co"), false);
  });
});

describe("validate_and_build", () => {
  it("parses empty and valid region opt-in lists", () => {
    assert.deepEqual(parseRegionOptIns("schema_version: 1\ncontributors: []\n"), []);
    assert.deepEqual(
      parseRegionOptIns("schema_version: 1\ncontributors:\n  - id: Builder_1\n    login: Builder_1\n    region: graviton-upland\n"),
      [{ id: "builder-1", login: "Builder_1", region: "graviton-upland" }],
    );
  });

  it("validates snapshot, rubric weights, and builds deterministic stats", () => {
    const { contributors, stats, impactKarma } = buildArtifacts();
    assert.equal(contributors.org, "Colorado-Startups");
    assert.equal(stats.contributors_count, contributors.contributors.length);
    assert.equal(impactKarma.min_ratings, 10);
    assert.equal(impactKarma.visibility_mode, "full-public");
    assert.ok(stats.repos_scanned > 0);
  });
});

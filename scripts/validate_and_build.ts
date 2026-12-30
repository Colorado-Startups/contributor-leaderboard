#!/usr/bin/env node
// Validates data/contributors.json, data/regions.yaml, data/impact-karma/2026-seed.json,
// and rubric/tracks.json, then writes deterministic dist/{contributors,stats,impact-karma}.json.
//
//   node scripts/validate_and_build.ts              validate and write dist/
//   node scripts/validate_and_build.ts --check      verify dist/ matches generated output
//   node scripts/validate_and_build.ts --self-test  run seeded validation checks

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  CONTRIBUTOR_FORMULA,
  CONTRIBUTOR_WINDOW_WEEKS,
  computeLinesChanged,
  isBotContributor,
  normalizeContributorId,
} from "./contributor-math.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const VALID_REGIONS = new Set([
  "photon-mountain",
  "fluxon-ridge",
  "plasma-prairie",
  "neuron-basin",
  "graviton-upland",
  "therma-mesa",
  "zeolite-plateau",
]);

export interface RepoBreakdown {
  readonly repo: string;
  readonly additions: number;
  readonly deletions: number;
  readonly lines_changed: number;
  readonly past_year_additions: number;
  readonly past_year_deletions: number;
  readonly past_year_lines_changed: number;
  readonly commits: number;
}

export interface ContributorRecord {
  readonly id: string;
  readonly login: string;
  readonly avatar_url: string;
  readonly profile_url: string;
  readonly additions: number;
  readonly deletions: number;
  readonly lines_changed: number;
  readonly past_year_additions: number;
  readonly past_year_deletions: number;
  readonly past_year_lines_changed: number;
  readonly commits: number;
  readonly repos_count: number;
  readonly repos: readonly string[];
  readonly top_repos: readonly RepoBreakdown[];
}

export interface ContributorSnapshot {
  readonly generated_at: string;
  readonly org: string;
  readonly repos_scanned: number;
  readonly window_weeks: number;
  readonly formula: string;
  readonly contributors: readonly ContributorRecord[];
}

export interface RegionOptIn {
  readonly id: string;
  readonly login?: string;
  readonly region: string;
}

export interface ImpactKarmaSeed {
  readonly edition: string;
  readonly status: string;
  readonly min_ratings: number;
  readonly visibility_mode: string;
  readonly entries: readonly unknown[];
}

export interface StatsBundle {
  readonly org: string;
  readonly generated_at: string;
  readonly repos_scanned: number;
  readonly window_weeks: number;
  readonly formula: string;
  readonly contributors_count: number;
  readonly opted_in_count: number;
  readonly total_commits: number;
  readonly total_additions: number;
  readonly total_deletions: number;
  readonly total_lines_changed: number;
  readonly past_year_additions: number;
  readonly past_year_deletions: number;
  readonly past_year_lines_changed: number;
  readonly regions: Readonly<Record<string, number>>;
}

function assertNonNegInt(value: unknown, label: string): number {
  assert.equal(typeof value, "number", `${label} must be a number`);
  const num = value as number;
  assert.ok(Number.isInteger(num) && num >= 0, `${label} must be a non-negative integer`);
  return num;
}

function assertHttpsUrl(value: unknown, label: string): string {
  assert.equal(typeof value, "string", `${label} must be a string`);
  const str = value as string;
  const parsed = new URL(str);
  assert.equal(parsed.protocol, "https:", `${label} must use https://`);
  return str;
}

function assertString(value: unknown, label: string): string {
  assert.equal(typeof value, "string", `${label} must be a string`);
  return value as string;
}

/** Parse simple opt-in entries from data/regions.yaml without runtime YAML dependencies. */
export function parseRegionOptIns(yamlText: string): RegionOptIn[] {
  const entries: RegionOptIn[] = [];
  let inContributors = false;
  let current: { id?: string; login?: string; region?: string } | null = null;

  const flush = () => {
    if (!current) return;
    if (current.id && current.region) {
      assert.ok(VALID_REGIONS.has(current.region), `invalid region slug: ${current.region}`);
      entries.push({
        id: normalizeContributorId(current.id),
        ...(current.login ? { login: current.login } : {}),
        region: current.region,
      });
    }
    current = null;
  };

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed === "contributors: []") return [];
    if (trimmed === "contributors:") {
      inContributors = true;
      continue;
    }
    if (!inContributors) continue;
    if (!rawLine.startsWith(" ") && !rawLine.startsWith("\t")) {
      flush();
      inContributors = false;
      continue;
    }
    if (trimmed.startsWith("- id:")) {
      flush();
      current = { id: trimmed.slice("- id:".length).trim().replace(/^["']|["']$/g, "") };
    } else if (current && trimmed.startsWith("id:")) {
      current.id = trimmed.slice("id:".length).trim().replace(/^["']|["']$/g, "");
    } else if (current && trimmed.startsWith("login:")) {
      current.login = trimmed.slice("login:".length).trim().replace(/^["']|["']$/g, "");
    } else if (current && trimmed.startsWith("region:")) {
      current.region = trimmed.slice("region:".length).trim().replace(/^["']|["']$/g, "");
    }
  }
  flush();
  return entries;
}

export function validateSnapshot(raw: unknown): ContributorSnapshot {
  assert.ok(raw && typeof raw === "object" && !Array.isArray(raw), "snapshot must be an object");
  const snap = raw as Record<string, unknown>;
  const generatedAt = assertString(snap.generated_at, "generated_at");
  assert.ok(!Number.isNaN(Date.parse(generatedAt)), "generated_at must be an ISO timestamp");
  assert.equal(snap.org, "Colorado-Startups", "org must be Colorado-Startups");
  const reposScanned = assertNonNegInt(snap.repos_scanned, "repos_scanned");
  const windowWeeks = assertNonNegInt(snap.window_weeks, "window_weeks");
  assert.equal(windowWeeks, CONTRIBUTOR_WINDOW_WEEKS, "window_weeks must equal 52");
  const formula = assertString(snap.formula, "formula");
  assert.equal(formula, CONTRIBUTOR_FORMULA, `formula must be ${CONTRIBUTOR_FORMULA}`);
  assert.ok(Array.isArray(snap.contributors), "contributors must be an array");

  const seenIds = new Set<string>();
  const contributors: ContributorRecord[] = snap.contributors.map((item, idx) => {
    assert.ok(item && typeof item === "object" && !Array.isArray(item), `contributors[${idx}] must be object`);
    const c = item as Record<string, unknown>;
    const id = assertString(c.id, `contributors[${idx}].id`);
    assert.ok(!seenIds.has(id), `duplicate contributor id: ${id}`);
    seenIds.add(id);
    const login = assertString(c.login, `contributors[${idx}].login`);
    assert.ok(!isBotContributor(login), `bot account must be excluded: ${login}`);
    const additions = assertNonNegInt(c.additions, `contributors[${idx}].additions`);
    const deletions = assertNonNegInt(c.deletions, `contributors[${idx}].deletions`);
    const linesChanged = assertNonNegInt(c.lines_changed, `contributors[${idx}].lines_changed`);
    assert.equal(linesChanged, computeLinesChanged(additions, deletions), `lines_changed mismatch for ${id}`);
    const pastYearAdditions = assertNonNegInt(c.past_year_additions, `contributors[${idx}].past_year_additions`);
    const pastYearDeletions = assertNonNegInt(c.past_year_deletions, `contributors[${idx}].past_year_deletions`);
    const pastYearLinesChanged = assertNonNegInt(c.past_year_lines_changed, `contributors[${idx}].past_year_lines_changed`);
    assert.equal(
      pastYearLinesChanged,
      computeLinesChanged(pastYearAdditions, pastYearDeletions),
      `past_year_lines_changed mismatch for ${id}`,
    );
    const commits = assertNonNegInt(c.commits, `contributors[${idx}].commits`);
    const reposCount = assertNonNegInt(c.repos_count, `contributors[${idx}].repos_count`);
    assert.ok(Array.isArray(c.repos), `contributors[${idx}].repos must be array`);
    assert.ok(Array.isArray(c.top_repos), `contributors[${idx}].top_repos must be array`);
    assert.equal(reposCount, c.top_repos.length, `repos_count mismatch for ${id}`);
    assert.equal(reposCount, c.repos.length, `repos length mismatch for ${id}`);
    const topRepos: RepoBreakdown[] = c.top_repos.map((rawRepo, rIdx) => {
      assert.ok(rawRepo && typeof rawRepo === "object" && !Array.isArray(rawRepo), `contributors[${idx}].top_repos[${rIdx}] must be object`);
      const rr = rawRepo as Record<string, unknown>;
      const repoName = assertString(rr.repo, `contributors[${idx}].top_repos[${rIdx}].repo`);
      const rAdd = assertNonNegInt(rr.additions, `contributors[${idx}].top_repos[${rIdx}].additions`);
      const rDel = assertNonNegInt(rr.deletions, `contributors[${idx}].top_repos[${rIdx}].deletions`);
      const rLines = assertNonNegInt(rr.lines_changed, `contributors[${idx}].top_repos[${rIdx}].lines_changed`);
      assert.equal(rLines, computeLinesChanged(rAdd, rDel), `repo lines_changed mismatch for ${id}/${repoName}`);
      const rPyAdd = assertNonNegInt(rr.past_year_additions, `contributors[${idx}].top_repos[${rIdx}].past_year_additions`);
      const rPyDel = assertNonNegInt(rr.past_year_deletions, `contributors[${idx}].top_repos[${rIdx}].past_year_deletions`);
      const rPyLines = assertNonNegInt(rr.past_year_lines_changed, `contributors[${idx}].top_repos[${rIdx}].past_year_lines_changed`);
      assert.equal(rPyLines, computeLinesChanged(rPyAdd, rPyDel), `repo past_year_lines_changed mismatch for ${id}/${repoName}`);
      const rCommits = assertNonNegInt(rr.commits, `contributors[${idx}].top_repos[${rIdx}].commits`);
      return {
        repo: repoName,
        additions: rAdd,
        deletions: rDel,
        lines_changed: rLines,
        past_year_additions: rPyAdd,
        past_year_deletions: rPyDel,
        past_year_lines_changed: rPyLines,
        commits: rCommits,
      };
    });
    return {
      id,
      login,
      avatar_url: assertHttpsUrl(c.avatar_url, `contributors[${idx}].avatar_url`),
      profile_url: assertHttpsUrl(c.profile_url, `contributors[${idx}].profile_url`),
      additions,
      deletions,
      lines_changed: linesChanged,
      past_year_additions: pastYearAdditions,
      past_year_deletions: pastYearDeletions,
      past_year_lines_changed: pastYearLinesChanged,
      commits,
      repos_count: reposCount,
      repos: c.repos.map((r) => assertString(r, `contributors[${idx}].repos[]`)),
      top_repos: topRepos,
    };
  });

  return {
    generated_at: generatedAt,
    org: "Colorado-Startups",
    repos_scanned: reposScanned,
    window_weeks: windowWeeks,
    formula,
    contributors,
  };
}

export function buildArtifacts(root = ROOT): {
  contributors: ContributorSnapshot;
  stats: StatsBundle;
  impactKarma: ImpactKarmaSeed;
} {
  const contributors = validateSnapshot(JSON.parse(readFileSync(join(root, "data/contributors.json"), "utf8")));
  const regionOptIns = parseRegionOptIns(readFileSync(join(root, "data/regions.yaml"), "utf8"));
  const impactKarma = JSON.parse(readFileSync(join(root, "data/impact-karma/2026-seed.json"), "utf8")) as ImpactKarmaSeed;
  const rubric = JSON.parse(readFileSync(join(root, "rubric/tracks.json"), "utf8")) as {
    tracks: Array<{ id: string; criteria?: Array<{ weight: number }> }>;
  };

  assert.equal(impactKarma.min_ratings, 10, "min_ratings must be 10");
  assert.equal(impactKarma.visibility_mode, "full-public", "visibility_mode must be full-public");
  const karmaTrack = rubric.tracks.find((t) => t.id === "world-impact-karma");
  assert.ok(karmaTrack?.criteria && karmaTrack.criteria.length === 7, "rubric must define 7 karma criteria");
  const weightSum = karmaTrack.criteria.reduce((sum, c) => sum + c.weight, 0);
  assert.ok(Math.abs(weightSum - 1) < 1e-9, `karma weights must total 1.0, got ${weightSum}`);

  const regions: Record<string, number> = {};
  for (const r of VALID_REGIONS) regions[r] = 0;
  const contributorIds = new Set(contributors.contributors.map((c) => c.id));
  let optedInCount = 0;
  for (const optIn of regionOptIns) {
    if (contributorIds.has(optIn.id)) {
      optedInCount += 1;
      regions[optIn.region] = (regions[optIn.region] ?? 0) + 1;
    }
  }

  let totalCommits = 0;
  let totalAdditions = 0;
  let totalDeletions = 0;
  let totalLinesChanged = 0;
  let pastYearAdditions = 0;
  let pastYearDeletions = 0;
  let pastYearLinesChanged = 0;
  for (const c of contributors.contributors) {
    totalCommits += c.commits;
    totalAdditions += c.additions;
    totalDeletions += c.deletions;
    totalLinesChanged += c.lines_changed;
    pastYearAdditions += c.past_year_additions;
    pastYearDeletions += c.past_year_deletions;
    pastYearLinesChanged += c.past_year_lines_changed;
  }

  const stats: StatsBundle = {
    org: contributors.org,
    generated_at: contributors.generated_at,
    repos_scanned: contributors.repos_scanned,
    window_weeks: contributors.window_weeks,
    formula: contributors.formula,
    contributors_count: contributors.contributors.length,
    opted_in_count: optedInCount,
    total_commits: totalCommits,
    total_additions: totalAdditions,
    total_deletions: totalDeletions,
    total_lines_changed: totalLinesChanged,
    past_year_additions: pastYearAdditions,
    past_year_deletions: pastYearDeletions,
    past_year_lines_changed: pastYearLinesChanged,
    regions,
  };

  return { contributors, stats, impactKarma };
}

function selfTest(): number {
  assert.equal(computeLinesChanged(10, 5), 15);
  assert.equal(computeLinesChanged(-10, -5), 15);
  assert.equal(isBotContributor("dependabot[bot]"), true);
  assert.equal(isBotContributor("paul-co-startups"), false);
  assert.equal(normalizeContributorId("  Paul_CO! "), "paul-co");
  assert.deepEqual(parseRegionOptIns("contributors: []\n"), []);
  assert.deepEqual(
    parseRegionOptIns("schema_version: 1\ncontributors:\n  - id: alice\n    region: photon-mountain\n"),
    [{ id: "alice", region: "photon-mountain" }],
  );
  assert.throws(() => validateSnapshot({}), /generated_at/);
  console.log("validate_and_build self-test: ok");
  return 0;
}

function main(argv: string[]): number {
  if (argv.length === 1 && argv[0] === "--self-test") return selfTest();
  const checkOnly = argv.length === 1 && argv[0] === "--check";
  if (argv.length > 0 && !checkOnly) {
    console.error("usage: node scripts/validate_and_build.ts [--check|--self-test]");
    return 2;
  }
  const { contributors, stats, impactKarma } = buildArtifacts(ROOT);
  const outputs: ReadonlyArray<readonly [string, string]> = [
    ["dist/contributors.json", `${JSON.stringify(contributors, null, 2)}\n`],
    ["dist/stats.json", `${JSON.stringify(stats, null, 2)}\n`],
    ["dist/impact-karma.json", `${JSON.stringify(impactKarma, null, 2)}\n`],
  ];
  for (const [rel, content] of outputs) {
    const target = join(ROOT, rel);
    if (checkOnly) {
      assert.ok(existsSync(target), `missing ${rel}; run node scripts/validate_and_build.ts`);
      assert.equal(readFileSync(target, "utf8"), content, `stale ${rel}; run node scripts/validate_and_build.ts`);
    } else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content, "utf8");
    }
  }
  console.log(checkOnly ? "validate_and_build: dist up to date" : `validate_and_build: built ${outputs.length} files`);
  return 0;
}

const isEntrypoint =
  typeof process.argv[1] === "string" && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  process.exit(main(process.argv.slice(2)));
}

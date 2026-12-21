#!/usr/bin/env node
// Local read-only stdio MCP server for the Colorado Contributor Leaderboard.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { createContributorCore, type ContributorSnapshotBundle, type ImpactKarmaSeed } from "./core.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const snapshot = JSON.parse(readFileSync(join(ROOT, "dist/contributors.json"), "utf8")) as ContributorSnapshotBundle;
const impactKarma = JSON.parse(readFileSync(join(ROOT, "dist/impact-karma.json"), "utf8")) as ImpactKarmaSeed;

const core = createContributorCore(snapshot, impactKarma, { transport: "stdio" });
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`);
    return;
  }
  const reply = core.handlePayload(parsed);
  if (reply !== null) {
    process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
});

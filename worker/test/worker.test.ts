import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createWorkerApp } from "../src/index.ts";

describe("contributor leaderboard worker", () => {
  const app = createWorkerApp();

  it("serves Core-Register HTML and JSON endpoints", async () => {
    const html = await app.fetch(new Request("https://contributors.example.com/"));
    assert.equal(html.status, 200);
    const body = await html.text();
    assert.match(body, /Colorado Contributor Leaderboard/);
    assert.match(body, /Leaderbeard is an AI-powered Hero Agent and open-source leaderboard engine run by Colorado Startups/);
    assert.equal((body.match(/id="rate-karma"/g) ?? []).length, 1);
    assert.ok(body.includes('data-quest-key="karma-contributors"'));
    assert.ok(body.includes('data-member-quest-id="karma_contributors"'));
    assert.ok(body.includes('data-fast-path="verified-member"'));
    assert.ok(body.includes("https://coloradostartups.org/contributors/rate/#rate-karma"));
    assert.ok(body.includes("verified Colorado Startups account"));
    assert.ok(body.includes("one rating per contributor"));
    assert.ok(body.includes("update it anytime"));
    assert.equal(body.includes("anonymous raters confirm"), false);
    assert.equal(body.includes("Turnstile"), false);

    for (const path of ["/contributors.json", "/stats.json", "/impact-karma.json", "/.well-known/oauth-protected-resource"]) {
      const res = await app.fetch(new Request(`https://contributors.example.com${path}`));
      assert.equal(res.status, 200, path);
    }
  });

  it("serves MCP discovery and JSON-RPC tools/call", async () => {
    const disc = await app.fetch(new Request("https://contributors.example.com/mcp/contributors"));
    assert.equal(disc.status, 200);
    const info = (await disc.json()) as { readOnly: boolean; protocols: string[] };
    assert.equal(info.readOnly, true);
    assert.ok(info.protocols.includes("2026-07-28"));

    const call = await app.fetch(
      new Request("https://contributors.example.com/mcp/contributors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "contributor_summary", arguments: {} } }),
      }),
    );
    assert.equal(call.status, 200);
    const json = (await call.json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(json.result.content[0]!.text) as { cadence: string };
    assert.equal(parsed.cadence, "continuous-weekly-github-sync");

    await app.scheduled({ cron: "0 6 * * 1" });
  });
});

// Contributor Leaderboard Worker: Cloudflare Free Edge host for Core-Register UI,
// contributors.json, stats.json, impact-karma.json, and dual-spec Streamable HTTP /mcp.

import distContributors from "../../dist/contributors.json" with { type: "json" };
import distImpactKarma from "../../dist/impact-karma.json" with { type: "json" };
import distStats from "../../dist/stats.json" with { type: "json" };
import {
  createContributorCore,
  DISCLOSURE,
  HTTP_PROTOCOL_VERSIONS,
  SERVER_INFO,
  type ContributorSnapshotBundle,
  type ImpactKarmaSeed,
} from "../../mcp/core.ts";

import {
  BAYESIAN_PRIOR_MEAN,
  BAYESIAN_SHRINKAGE_M,
  DECAY_HALF_LIFE_MONTHS,
  DEFAULT_VISIBILITY_MODE,
  RATING_MIN_PUBLIC,
} from "./tiers.ts";

export interface StatsBundle {
  readonly org: string;
  readonly generated_at: string;
  readonly repos_scanned: number;
  readonly contributors_count: number;
  readonly total_commits: number;
  readonly past_year_lines_changed: number;
}

export const RATE_KARMA_ANCHOR = "#rate-karma";
export const KARMA_QUEST_KEY = "karma-contributors";
export const MEMBER_QUEST_ID = "karma_contributors";
export const CANONICAL_RATE_URL = "https://coloradostartups.org/contributors/rate/#rate-karma";

const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
};

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const MAX_BODY_BYTES = 65_536;

async function readLimitedText(request: Request, maxBytes = MAX_BODY_BYTES): Promise<string | null> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function validUrl(url: unknown): string {
  const text = String(url ?? "").trim();
  if (!text || text.length > 500 || /[\u0000-\u0020]/.test(text)) return "";
  try {
    const u = new URL(text);
    return /^https?:$/.test(u.protocol) ? u.toString() : "";
  } catch {
    return "";
  }
}

export function renderCoreRegisterHtml(
  snapshot: ContributorSnapshotBundle,
  stats: StatsBundle,
  origin: string,
): string {
  const rows = snapshot.contributors
    .slice(0, 100)
    .map((c, i) => {
      const safeUrl = validUrl(c.profile_url);
      const handle = safeUrl
        ? `<a href="${esc(safeUrl)}" rel="noopener noreferrer">@${esc(c.login)}</a>`
        : `@${esc(c.login)}`;
      return `<tr><td>${i + 1}</td><td>${handle}</td><td>${esc(c.past_year_lines_changed)}</td><td>${esc(c.lines_changed)}</td><td>${esc(c.commits)}</td></tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Colorado Contributor Leaderboard | Core-Register UI</title>
<style>
:root{color-scheme:only light;--bg:#FFFFFF;--surface:#F2F4F8;--ink:#001970;--dim:#384C8F;--rule:#D6DAE8;--gold:#FFD100}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,sans-serif}
main{max-width:62rem;margin:0 auto;padding:2rem 1rem}
.card{background:var(--surface);border:1px solid var(--rule);border-radius:10px;padding:1rem;margin:1rem 0}
.kpis{display:flex;gap:1rem;flex-wrap:wrap}
.kpi{background:var(--bg);border:1px solid var(--rule);border-radius:8px;padding:.75rem 1rem}
.btn{display:inline-block;background:var(--gold);color:var(--ink);font-weight:700;padding:.5rem .9rem;border-radius:6px;text-decoration:none}
table{width:100%;border-collapse:collapse;background:var(--bg)}td,th{text-align:left;padding:.5rem;border-bottom:1px solid var(--rule)}
</style>
</head>
<body>
<main>
<h1>Colorado Contributor Leaderboard</h1>
<p>${esc(DISCLOSURE)} Core-Register UI only.</p>
<div class="kpis">
  <div class="kpi"><strong>${esc(stats.contributors_count)}</strong> public contributors</div>
  <div class="kpi"><strong>${esc(stats.repos_scanned)}</strong> active public repos</div>
  <div class="kpi"><strong>C = ${BAYESIAN_PRIOR_MEAN.toFixed(1)}, m = ${BAYESIAN_SHRINKAGE_M}</strong> World Impact Karma (${DECAY_HALF_LIFE_MONTHS}m decay, N >= ${RATING_MIN_PUBLIC} ${esc(DEFAULT_VISIBILITY_MODE)})</div>
  <div class="kpi"><strong>${esc(origin)}/mcp/contributors</strong> Dual-spec MCP</div>
</div>
<div class="card">
  <h2>Open Data &amp; Feeds</h2>
  <p><a class="btn" href="/contributors.json">contributors.json</a> <a href="/stats.json">stats.json</a> | <a href="/impact-karma.json">impact-karma.json</a> | <a href="/mcp/contributors">/mcp/contributors discovery</a></p>
</div>
<section id="rate-karma" class="card" data-quest-key="${KARMA_QUEST_KEY}" data-member-quest-id="${MEMBER_QUEST_ID}" data-fast-path="verified-member">
  <h2>Rate World Impact Karma (7 Criteria)</h2>
  <p>Rating requires a verified Colorado Startups account. Each account holds one rating per contributor and can update it anytime on <a href="${CANONICAL_RATE_URL}">coloradostartups.org/contributors/rate/#rate-karma</a>. Your first rating completes the quest (<code>${KARMA_QUEST_KEY}</code> / <code>${MEMBER_QUEST_ID}</code>).</p>
  <p><a class="btn" href="${CANONICAL_RATE_URL}">Rate a Contributor</a></p>
</section>
<div class="card">
  <h2>Standings (|additions| + |deletions|)</h2>
  <table><thead><tr><th>Rank</th><th>Contributor</th><th>Past 52w</th><th>All Time</th><th>Commits</th></tr></thead><tbody>${rows}</tbody></table>
</div>
</main>
</body>
</html>`;
}

export interface WorkerEnv {
  readonly REBUILD_WEBHOOK_URL?: string;
}

export function createWorkerApp(
  snapshot: ContributorSnapshotBundle = distContributors as ContributorSnapshotBundle,
  stats: StatsBundle = distStats as StatsBundle,
  impactKarma: ImpactKarmaSeed = distImpactKarma as ImpactKarmaSeed,
) {
  const core = createContributorCore(snapshot, impactKarma, { transport: "http" });

  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (url.pathname === "/" && request.method === "GET") {
        return new Response(renderCoreRegisterHtml(snapshot, stats, url.origin), {
          headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" },
        });
      }
      if (url.pathname === "/contributors.json" && request.method === "GET") {
        return new Response(JSON.stringify(snapshot, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/stats.json" && request.method === "GET") {
        return new Response(JSON.stringify(stats, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/impact-karma.json" && request.method === "GET") {
        return new Response(JSON.stringify(impactKarma, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/.well-known/oauth-protected-resource" && request.method === "GET") {
        return new Response(
          JSON.stringify({
            resource: `${url.origin}/mcp/contributors`,
            scopes_supported: ["mcp:read"],
            bearer_methods_supported: [],
            resource_documentation: "https://github.com/Colorado-Startups/contributor-leaderboard",
          }),
          { headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
        );
      }
      if (url.pathname === "/mcp" || url.pathname === "/mcp/contributors") {
        if (request.method === "GET") {
          const accept = (request.headers.get("accept") ?? "").toLowerCase();
          if (accept.includes("text/event-stream")) {
            return new Response("Method Not Allowed", {
              status: 405,
              headers: { Allow: "POST, OPTIONS", "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS },
            });
          }
          return new Response(
            JSON.stringify({
              id: SERVER_INFO.id,
              name: SERVER_INFO.name,
              title: SERVER_INFO.title,
              transport: "streamable-http",
              protocols: [...HTTP_PROTOCOL_VERSIONS],
              mcp: `${url.origin}/mcp/contributors`,
              instructions: DISCLOSURE,
              readOnly: true,
            }),
            { headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
          );
        }
        if (request.method === "POST") {
          const rawBody = await readLimitedText(request);
          if (rawBody === null) {
            return new Response(
              JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request body too large" } }),
              { status: 413, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
            );
          }
          let message: unknown;
          try {
            message = JSON.parse(rawBody);
          } catch {
            return new Response(
              JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }),
              { headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
            );
          }
          const protocolVersion = request.headers.get("mcp-protocol-version")?.trim() || undefined;
          const out = core.handlePayload(message, { protocolVersion });
          if (out === null) return new Response(null, { status: 202, headers: CORS_HEADERS });
          return new Response(JSON.stringify(out), {
            headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
          });
        }
      }
      return new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    },

    async scheduled(event: { readonly cron?: string }, env: WorkerEnv = {}): Promise<void> {
      console.log(
        JSON.stringify({
          event: "weekly-contributor-sync-check",
          cron: event.cron ?? "manual",
          webhookConfigured: Boolean(env.REBUILD_WEBHOOK_URL),
        }),
      );
    },
  };
}

export default createWorkerApp();

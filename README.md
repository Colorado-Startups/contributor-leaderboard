# Colorado Contributor Leaderboard

Leaderbeard is an AI-powered Hero Agent and open-source leaderboard engine run by Colorado Startups. Its MCP endpoint is read-only and AI can make mistakes, so verify leaderboard scores, nominations, and Cloudflare changes before publishing ([`Colorado-Startups/brand@v6.1.0`](https://github.com/Colorado-Startups/brand/releases/tag/v6.1.0), Decisions 147 and 151 to 154).

```mermaid
flowchart LR
  GH["Active public Colorado-Startups repos"] --> SY["Weekly GitHub sync (no manual submission)"]
  SY --> LB["|additions| + |deletions| standings"]
  LB --> MCP["Leaderbeard MCP (read-only)"]
  LB --> UI["Core-Register UI"]
  R["Verified community ratings (N >= 10)"] --> K["World Impact Karma (m=10, C=3.0, 24m decay, full-public)"]
```

## Dual-pillar scoring

| Pillar | Measure | Publication rule |
| --- | --- | --- |
| Lines Changed (`abs(additions) + abs(deletions)`) | Trailing 52-week and all-time public-repo activity across active, non-archived, non-fork `Colorado-Startups` repositories. | Continuous weekly GitHub sync. Deletions count equally with additions. Bot and AI automation accounts are excluded. |
| World Impact Karma | Seven world-impact, code-craft, review, and community criteria rated from `1` to `5`. | Verified Colorado Startups account required; one active rating per contributor per account, updatable anytime. Bayesian prior `C = 3.0` with `m = 10`, `24`-month decay half-life, `N >= 10` minimum public quorum, and `full-public` visibility. Anchor: `#rate-karma` (`karma-contributors` / `karma_contributors`) at `https://coloradostartups.org/contributors/rate/#rate-karma`. |

## Core-Register UI standard

| Rule | Purpose |
| --- | --- |
| Core-register UI only | Keeps contributor standings readable as an institutional ledger. |
| Zero private contact data | Tracks public GitHub handles, profile links, and line counts only. |
| Opt-in region credit | Contributors opt into Region Games by adding their handle and region to `data/regions.yaml`. |

## Locked Colorado Startups regions

| Region slug | Domain | Coverage |
| --- | --- | --- |
| `photon-mountain` | `photonmountain.co` | Boulder, Golden, Arvada, west Denver |
| `fluxon-ridge` | `fluxon-ridge.coloradostartups.org` | Colorado Springs, Fountain |
| `plasma-prairie` | `plasma-prairie.coloradostartups.org` | Fort Collins, Loveland, Windsor |
| `neuron-basin` | `neuron-basin.coloradostartups.org` | Fitzsimons, CU Anschutz, RiNo, central and east Denver |
| `graviton-upland` | `graviton-upland.coloradostartups.org` | Denver International Airport corridor through Aurora to Centennial Airport |
| `therma-mesa` | `thermamesa.co` | Durango and Southwest Colorado |
| `zeolite-plateau` | `zeolite-plateau.coloradostartups.org` | Grand Junction, Fruita, and Palisade |

`elsewhere` is the fallback slug for statewide or outside-corridor contributors.

## Leaderbeard MCP (`io.github.Colorado-Startups/contributor-leaderboard`)

**Leaderbeard is an AI-powered Hero Agent and open-source leaderboard engine run by Colorado Startups.** Its MCP endpoint is read-only and AI can make mistakes, so verify leaderboard scores, nominations, and Cloudflare changes before publishing. Its contributor tools are read-only: `search_contributors`, `contributor_profile`, `contributor_leaderboard`, `contributor_impact_karma`, and `contributor_summary`.

| Mode | Endpoint or command | Protocol support |
| --- | --- | --- |
| Aggregated Streamable HTTP | `https://coloradostartups.org/mcp/leaderbeard` | Shared five-board Leaderbeard MCP endpoint. |
| Standalone Worker HTTP | `/mcp/contributors` | Dual-spec `2026-07-28` (`server/discover`) and `2025-06-18` (`initialize`). |
| Local Stdio | `node mcp/stdio-server.ts` | Offline read-only JSON-RPC over stdio against `dist/contributors.json`. |

## Public resources and verification

| Resource | Link |
| --- | --- |
| Live Contributor Leaderboard | [coloradostartups.org/contributors/](https://coloradostartups.org/contributors/) |
| GitHub Pages JSON Feed | [colorado-startups.github.io/contributor-leaderboard/](https://colorado-startups.github.io/contributor-leaderboard/) |
| Official MCP Registry | `io.github.Colorado-Startups/contributor-leaderboard` (`v1.0.1` target; live `v1.0.0`) |
| Public Project Board | [Contributor Leaderboard (#52)](https://github.com/orgs/Colorado-Startups/projects/52) |
| Repository Issues | [Bugs & Prioritized Queue](https://github.com/Colorado-Startups/contributor-leaderboard/issues) |
| Rubric | [rubric/tracks.json](rubric/tracks.json) |
| Snapshot | [data/contributors.json](data/contributors.json) |
| Region opt-ins | [data/regions.yaml](data/regions.yaml) |

```sh
npx tsc --noEmit
node tools/checks.ts --self-test
node tools/checks.ts
node scripts/validate_and_build.ts --self-test
node scripts/validate_and_build.ts --check
node --test scripts/test_contributors.ts mcp/test-stdio.ts worker/test/worker.test.ts
```

// Pure, dependency-free Leaderbeard Contributor MCP definitions and read-only tool logic.
// Zero Node builtins or import.meta.url so Node stdio and Cloudflare Workers share one core.

export const DISCLOSURE = "Leaderbeard is an AI-powered Hero Agent and open-source leaderboard engine run by Colorado Startups. Its MCP endpoint is read-only and AI can make mistakes, so verify leaderboard scores, nominations, and Cloudflare changes before publishing." as const;

export const SERVER_ID = "io.github.Colorado-Startups/contributor-leaderboard" as const;

export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2026-07-28",
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

export const HTTP_PROTOCOL_VERSIONS = [
  "2026-07-28",
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
] as const;

export const MAX_BATCH_SIZE = 20;

export const TOOL_NAMES = [
  "search_contributors",
  "contributor_profile",
  "contributor_leaderboard",
  "contributor_impact_karma",
  "contributor_summary",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

export interface ContributorRepoRecord {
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
  readonly top_repos: readonly ContributorRepoRecord[];
}

export interface ContributorSnapshotBundle {
  readonly generated_at: string;
  readonly org: string;
  readonly repos_scanned: number;
  readonly window_weeks: number;
  readonly formula: string;
  readonly contributors: readonly ContributorRecord[];
}

export interface ImpactKarmaSeed {
  readonly edition: string;
  readonly status: string;
  readonly min_ratings: number;
  readonly visibility_mode: string;
  readonly entries: readonly unknown[];
}

export interface ToolSchema {
  readonly type: "object";
  readonly additionalProperties: false;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly required?: readonly string[];
}

export interface ToolDefinition {
  readonly name: ToolName;
  readonly description: string;
  readonly inputSchema: ToolSchema;
}

export interface JsonRpcResponse {
  readonly jsonrpc: "2.0";
  readonly id: unknown;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string };
}

export const SERVER_INFO = {
  id: SERVER_ID,
  name: "contributor-leaderboard",
  title: "Leaderbeard Contributor Leaderboard by Colorado Startups",
  version: "1.0.1",
  description: DISCLOSURE,
} as const;

const TOOL_SCHEMAS: Record<
  ToolName,
  { readonly properties: Readonly<Record<string, unknown>>; readonly required?: readonly string[] }
> = {
  search_contributors: {
    properties: {
      query: { type: "string" },
      repo: { type: "string" },
    },
  },
  contributor_profile: {
    properties: { id: { type: "string" } },
    required: ["id"],
  },
  contributor_leaderboard: {
    properties: {
      window: { type: "string", enum: ["past_year", "all_time"] },
      repo: { type: "string" },
    },
  },
  contributor_impact_karma: { properties: {} },
  contributor_summary: { properties: {} },
};

export const TOOLS: readonly ToolDefinition[] = TOOL_NAMES.map((name) => ({
  name,
  description: `${DISCLOSURE} Read-only ${name.replaceAll("_", " ")}.`,
  inputSchema: {
    type: "object",
    additionalProperties: false,
    ...TOOL_SCHEMAS[name],
  },
}));

function norm(value: unknown): string {
  return String(value ?? "").toLowerCase().trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isToolName(value: unknown): value is ToolName {
  return typeof value === "string" && (TOOL_NAMES as readonly string[]).includes(value);
}

export function negotiateProtocolVersion(
  requested: unknown,
  supported: readonly string[] = SUPPORTED_PROTOCOL_VERSIONS,
): string {
  return typeof requested === "string" && supported.includes(requested) ? requested : "2025-06-18";
}

export interface DispatchContext {
  readonly protocolVersion?: string;
}

export function createContributorCore(
  snapshot: ContributorSnapshotBundle,
  impactKarma: ImpactKarmaSeed,
  options?: { readonly transport?: "http" | "stdio" },
) {
  if (!Array.isArray(snapshot.contributors)) {
    throw new Error("Invalid contributor snapshot bundle");
  }
  const all = snapshot.contributors;
  const transport = options?.transport ?? "stdio";
  const supportedVersions = transport === "http" ? HTTP_PROTOCOL_VERSIONS : SUPPORTED_PROTOCOL_VERSIONS;
  let sessionProtocolVersion: string | undefined;

  function decorateResult(obj: Record<string, unknown>, isModern: boolean, cacheable: boolean): Record<string, unknown> {
    if (!isModern) return obj;
    if (cacheable) return { ...obj, resultType: "complete", ttlMs: 300_000, cacheScope: "public" };
    return { ...obj, resultType: "complete" };
  }

  function runTool(name: unknown, rawArgs: unknown): Record<string, unknown> {
    if (!isToolName(name)) throw new Error("Unknown tool");
    if (!isRecord(rawArgs)) throw new Error("Arguments must be an object");

    const allowedProps = TOOL_SCHEMAS[name].properties;
    const args: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawArgs)) {
      if (!Object.hasOwn(allowedProps, key)) throw new Error("Unknown argument");
      if (typeof val !== "string") throw new Error("Arguments must be strings");
      args[key] = val;
    }

    if (name === "contributor_impact_karma") {
      return {
        disclosure: DISCLOSURE,
        status: impactKarma.status,
        min_ratings: impactKarma.min_ratings,
        visibility_mode: impactKarma.visibility_mode,
        bayesian: { m: 10, prior_mean: 3.0 },
        recency_decay_half_life_months: 24,
        entries: impactKarma.entries,
        note: "World Impact Karma ratings are open in real time anytime and unlock publicly at N >= 10.",
      };
    }

    if (name === "contributor_summary") {
      return {
        disclosure: DISCLOSURE,
        org: snapshot.org,
        generated_at: snapshot.generated_at,
        repos_scanned: snapshot.repos_scanned,
        window_weeks: snapshot.window_weeks,
        formula: snapshot.formula,
        contributors_count: all.length,
        cadence: "continuous-weekly-github-sync",
      };
    }

    if (name === "contributor_profile") {
      if (!args.id || !norm(args.id)) throw new Error("id is required");
      const needle = norm(args.id);
      return {
        disclosure: DISCLOSURE,
        core_register_ui: true,
        contributor: all.find((c) => norm(c.id) === needle || norm(c.login) === needle) ?? null,
      };
    }

    if (name === "contributor_leaderboard") {
      if (args.window !== undefined && args.window !== "past_year" && args.window !== "all_time") {
        throw new Error('window must be "past_year" or "all_time"');
      }
      const windowMode = args.window === "all_time" ? "all_time" : "past_year";
      const repoNeedle = args.repo ? norm(args.repo) : "";
      const filtered = repoNeedle
        ? all.filter((c) => c.repos.some((r: string) => norm(r) === repoNeedle))
        : [...all];
      filtered.sort((a, b) =>
        windowMode === "all_time"
          ? b.lines_changed - a.lines_changed
          : b.past_year_lines_changed - a.past_year_lines_changed,
      );
      return {
        disclosure: DISCLOSURE,
        org: snapshot.org,
        formula: snapshot.formula,
        window: windowMode,
        repo: args.repo ?? null,
        count: filtered.length,
        entries: filtered.slice(0, 100),
      };
    }

    const query = args.query ? norm(args.query) : "";
    const repo = args.repo ? norm(args.repo) : "";
    const matches = all.filter((c) => {
      const okQuery = !query || norm(c.login).includes(query) || c.repos.some((r: string) => norm(r).includes(query));
      const okRepo = !repo || c.repos.some((r: string) => norm(r) === repo);
      return okQuery && okRepo;
    });
    return {
      disclosure: DISCLOSURE,
      core_register_ui: true,
      count: matches.length,
      contributors: matches.slice(0, 100),
    };
  }

  function isValidRpcId(id: unknown): id is string | number | null {
    return typeof id === "string" || (typeof id === "number" && Number.isFinite(id)) || id === null;
  }

  function isValidEnvelope(raw: unknown): raw is Record<string, unknown> & { jsonrpc: "2.0"; method: string } {
    return isRecord(raw) && raw.jsonrpc === "2.0" && typeof raw.method === "string";
  }

  function handleMessage(raw: unknown, ctx?: DispatchContext): JsonRpcResponse | null {
    if (!isValidEnvelope(raw)) {
      const id = isRecord(raw) && isValidRpcId(raw.id) ? raw.id : null;
      return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid request" } };
    }
    if (raw.id === undefined) return null;
    if (!isValidRpcId(raw.id)) {
      return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } };
    }

    const id = raw.id;
    const params = isRecord(raw.params) ? raw.params : undefined;
    const metaProto =
      params && isRecord(params._meta) && typeof params._meta["io.modelcontextprotocol/protocolVersion"] === "string"
        ? params._meta["io.modelcontextprotocol/protocolVersion"]
        : undefined;
    let isModern =
      (ctx?.protocolVersion ?? metaProto ?? (transport === "stdio" ? sessionProtocolVersion : undefined)) === "2026-07-28";

    try {
      let result: unknown;
      if (raw.method === "server/discover") {
        result = decorateResult(
          {
            supportedVersions: [...supportedVersions],
            capabilities: { tools: {} },
            instructions: DISCLOSURE,
            serverInfo: SERVER_INFO,
            _meta: {
              "io.modelcontextprotocol/serverInfo": {
                name: SERVER_INFO.name,
                title: SERVER_INFO.title,
                version: SERVER_INFO.version,
                description: DISCLOSURE,
              },
            },
          },
          isModern,
          true,
        );
      } else if (raw.method === "initialize") {
        const negotiated = negotiateProtocolVersion(params?.protocolVersion, supportedVersions);
        if (transport === "stdio") sessionProtocolVersion = negotiated;
        isModern = negotiated === "2026-07-28";
        result = decorateResult(
          {
            protocolVersion: negotiated,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
            instructions: DISCLOSURE,
          },
          isModern,
          false,
        );
      } else if (raw.method === "ping") {
        result = decorateResult({}, isModern, false);
      } else if (raw.method === "tools/list") {
        result = decorateResult({ tools: TOOLS }, isModern, true);
      } else if (raw.method === "tools/call") {
        const output = runTool(params?.name, params?.arguments ?? {});
        result = decorateResult({ content: [{ type: "text", text: JSON.stringify(output) }] }, isModern, false);
      } else {
        return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
      }
      return { jsonrpc: "2.0", id, result };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        jsonrpc: "2.0",
        id,
        result: decorateResult({ isError: true, content: [{ type: "text", text: `${DISCLOSURE} ${msg}` }] }, isModern, false),
      };
    }
  }

  function handlePayload(payload: unknown, ctx?: DispatchContext): JsonRpcResponse | JsonRpcResponse[] | null {
    if (!Array.isArray(payload)) return handleMessage(payload, ctx);
    if (payload.length === 0) return handleMessage(null, ctx);
    if (payload.length > MAX_BATCH_SIZE) {
      return { jsonrpc: "2.0", id: null, error: { code: -32600, message: `Batch size exceeds limit of ${MAX_BATCH_SIZE}` } };
    }
    const replies = payload.map((item) => handleMessage(item, ctx)).filter((item): item is JsonRpcResponse => item !== null);
    return replies.length > 0 ? replies : null;
  }

  return { runTool, handleMessage, handlePayload };
}

import { generateId } from "../lib/security.js";
import type { ToolTrace, UserProfile } from "../lib/types.js";

export interface McpCallResult<T = Record<string, unknown>> {
  ok: boolean;
  data: T;
  trace: ToolTrace;
  rawText: string;
}

/**
 * Calls the live Twiggy MCP Server over Streamable HTTP (POST /mcp) using the user's
 * bearer token — ensuring Genie Web Agent uses the exact same authenticated MCP boundary
 * as Claude, ChatGPT, or Gemini.
 */
export class TwiggyMcpHttpClient {
  private readonly endpoint: string;
  private readonly token: string;
  private seq = 1;

  constructor(endpoint: string, user: UserProfile) {
    this.endpoint = endpoint;
    this.token = user.mcp_token;
  }

  public async callTool<T = Record<string, unknown>>(
    name: string,
    args: Record<string, unknown> = {},
    summarize?: (data: T, isError: boolean) => string
  ): Promise<McpCallResult<T>> {
    const start = Date.now();
    const id = this.seq++;

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name,
          arguments: args,
        },
      }),
    });

    const latency_ms = Date.now() - start;
    const rawBody = await response.text();

    if (!response.ok) {
      const trace: ToolTrace = {
        id: generateId("TC"),
        tool: name,
        args,
        result_summary: `HTTP ${response.status}: ${rawBody.slice(0, 120)}`,
        status: "error",
        latency_ms,
        timestamp: new Date().toISOString(),
      };
      return {
        ok: false,
        data: { error: rawBody } as T,
        trace,
        rawText: rawBody,
      };
    }

    // Parse either direct JSON or SSE `data:` frame
    let rpcPayload: {
      result?: { content?: Array<{ type: string; text?: string }>; isError?: boolean };
      error?: { message?: string };
    };

    const trimmed = rawBody.trim();
    if (trimmed.startsWith("event:") || trimmed.startsWith("data:")) {
      const dataLine = trimmed
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .pop();
      rpcPayload = JSON.parse(dataLine || "{}");
    } else {
      rpcPayload = JSON.parse(trimmed);
    }

    if (rpcPayload.error) {
      const trace: ToolTrace = {
        id: generateId("TC"),
        tool: name,
        args,
        result_summary: rpcPayload.error.message || "RPC Error",
        status: "error",
        latency_ms,
        timestamp: new Date().toISOString(),
      };
      return {
        ok: false,
        data: rpcPayload.error as T,
        trace,
        rawText: JSON.stringify(rpcPayload.error),
      };
    }

    const isError = Boolean(rpcPayload.result?.isError);
    const text = rpcPayload.result?.content?.[0]?.text ?? "{}";
    let parsed: T;
    try {
      parsed = JSON.parse(text) as T;
    } catch {
      parsed = { text } as T;
    }

    const summary = summarize
      ? summarize(parsed, isError)
      : isError
      ? `Blocked/Error: ${text.slice(0, 120)}`
      : `OK (${latency_ms}ms)`;

    const trace: ToolTrace = {
      id: generateId("TC"),
      tool: name,
      args,
      result_summary: summary,
      status: isError ? "blocked" : "ok",
      latency_ms,
      timestamp: new Date().toISOString(),
    };

    return {
      ok: !isError,
      data: parsed,
      trace,
      rawText: text,
    };
  }
}

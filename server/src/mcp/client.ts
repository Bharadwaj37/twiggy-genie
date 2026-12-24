import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { persistStateNow } from "../lib/auth.js";
import { generateId } from "../lib/security.js";
import type { ToolTrace, UserProfile } from "../lib/types.js";
import { createTwiggyMcpServer } from "./server.js";

/**
 * Serverless deployments (Vercel) have no stable loopback port and may route
 * two HTTP calls to different instances, which would split in-memory state.
 * There, Genie talks to the same MCP server over the SDK's in-memory transport.
 */
function useInProcessMcp(): boolean {
  if (process.env.TWIGGY_MCP_INPROCESS === "true") return true;
  if (process.env.TWIGGY_MCP_INPROCESS === "false") return false;
  return Boolean(process.env.VERCEL);
}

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
  private readonly user: UserProfile;
  private seq = 1;

  constructor(endpoint: string, user: UserProfile) {
    this.endpoint = endpoint;
    this.token = user.mcp_token;
    this.user = user;
  }

  public async callTool<T = Record<string, unknown>>(
    name: string,
    args: Record<string, unknown> = {},
    summarize?: (data: T, isError: boolean) => string
  ): Promise<McpCallResult<T>> {
    if (useInProcessMcp()) return this.callToolInProcess<T>(name, args, summarize);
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

  /** Same MCP server + tools, connected over an in-memory transport pair. */
  private async callToolInProcess<T = Record<string, unknown>>(
    name: string,
    args: Record<string, unknown>,
    summarize?: (data: T, isError: boolean) => string
  ): Promise<McpCallResult<T>> {
    const start = Date.now();
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const mcpServer = createTwiggyMcpServer(this.user);
    const client = new Client({ name: "twiggy-genie-web-agent", version: "1.0.0" });
    try {
      await mcpServer.connect(serverTransport);
      await client.connect(clientTransport);
      const result = await client.callTool({ name, arguments: args });

      // Persist signed-in state before returning: a serverless function may be
      // frozen as soon as the response completes. Guests have no account row,
      // so persistStateNow is a no-op for them (nothing is ever saved).
      if (!this.user.id.startsWith("guest_")) {
        await persistStateNow(this.user.id);
      }

      const latency_ms = Date.now() - start;
      const isError = Boolean(result.isError);
      const content = Array.isArray(result.content) ? result.content : [];
      const textBlock = content.find(
        (c): c is { type: "text"; text: string } =>
          c.type === "text" && typeof (c as { text?: unknown }).text === "string"
      );
      const text = textBlock?.text ?? "{}";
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
    } catch (err) {
      const latency_ms = Date.now() - start;
      const message = err instanceof Error ? err.message : "MCP tool error";
      const trace: ToolTrace = {
        id: generateId("TC"),
        tool: name,
        args,
        result_summary: message.slice(0, 160),
        status: "error",
        latency_ms,
        timestamp: new Date().toISOString(),
      };
      return {
        ok: false,
        data: { error: message } as T,
        trace,
        rawText: message,
      };
    } finally {
      await client.close().catch(() => {});
      await mcpServer.close().catch(() => {});
    }
  }
}

import { generateId } from "../lib/security.js";
/**
 * Calls the live Twiggy MCP Server over Streamable HTTP (POST /mcp) using the user's
 * bearer token — ensuring Genie Web Agent uses the exact same authenticated MCP boundary
 * as Claude, ChatGPT, or Gemini.
 */
export class TwiggyMcpHttpClient {
    endpoint;
    token;
    seq = 1;
    constructor(endpoint, user) {
        this.endpoint = endpoint;
        this.token = user.mcp_token;
    }
    async callTool(name, args = {}, summarize) {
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
            const trace = {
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
                data: { error: rawBody },
                trace,
                rawText: rawBody,
            };
        }
        // Parse either direct JSON or SSE `data:` frame
        let rpcPayload;
        const trimmed = rawBody.trim();
        if (trimmed.startsWith("event:") || trimmed.startsWith("data:")) {
            const dataLine = trimmed
                .split(/\r?\n/)
                .filter((l) => l.startsWith("data:"))
                .map((l) => l.slice(5).trim())
                .pop();
            rpcPayload = JSON.parse(dataLine || "{}");
        }
        else {
            rpcPayload = JSON.parse(trimmed);
        }
        if (rpcPayload.error) {
            const trace = {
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
                data: rpcPayload.error,
                trace,
                rawText: JSON.stringify(rpcPayload.error),
            };
        }
        const isError = Boolean(rpcPayload.result?.isError);
        const text = rpcPayload.result?.content?.[0]?.text ?? "{}";
        let parsed;
        try {
            parsed = JSON.parse(text);
        }
        catch {
            parsed = { text };
        }
        const summary = summarize
            ? summarize(parsed, isError)
            : isError
                ? `Blocked/Error: ${text.slice(0, 120)}`
                : `OK (${latency_ms}ms)`;
        const trace = {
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
//# sourceMappingURL=client.js.map
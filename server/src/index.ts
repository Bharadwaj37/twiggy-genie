import "./lib/loadEnv.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { z } from "zod";
import { runGenieAgent } from "./agent/genie.js";
import {
  attachSession,
  ensureHydrated,
  persistStateNow,
  resolveRequestUser,
  type AuthedRequest,
} from "./lib/auth.js";
import { getAllowedOrigins, getLlmMode, getPublicBaseUrl } from "./lib/config.js";
import { store } from "./lib/store.js";
import { createApiRouter } from "./routes/api.js";
import { createAuthRouter } from "./routes/auth.js";
import {
  MCP_TOOL_CATALOG,
  handleMcpMethodNotAllowed,
  handleMcpPost,
} from "./mcp/server.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * The MCP endpoint Genie's agent calls. Locally/Docker this is the same server's
 * loopback port; on Vercel there is no listening port inside a function, so
 * fall back to the deployment's public HTTPS URL (the agent normally uses the
 * in-process MCP transport there — see mcp/client.ts).
 */
function resolveMcpEndpoint(req: Request): string {
  const explicit = process.env.TWIGGY_INTERNAL_MCP_URL?.trim();
  if (explicit) return explicit;
  if (process.env.VERCEL) {
    const host =
      (process.env.VERCEL_URL || req.get("host") || "localhost:3000")
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
    return `https://${host}/mcp`;
  }
  const port = Number(process.env.PORT || 3000);
  const actualPort = req.socket.localPort || port;
  return `http://127.0.0.1:${actualPort}/mcp`;
}

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  void ensureHydrated();

  // Reflecting every Origin while allowing credentials would let any site read
  // authenticated responses. Allow an explicit allowlist, plus localhost/same-origin
  // defaults so local development and the built SPA keep working out of the box.
  const allowedOrigins = getAllowedOrigins();
  const sameOrigin = getPublicBaseUrl();
  app.use(
    cors({
      origin: (origin, callback) => {
        // Non-browser clients (curl, MCP SDK, health probes) send no Origin.
        if (!origin) return callback(null, true);
        if (allowedOrigins) return callback(null, allowedOrigins.includes(origin));
        const isLocalDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
        return callback(null, origin === sameOrigin || isLocalDev);
      },
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "x-twiggy-token",
        "x-user-id",
        "x-guest-id",
        "mcp-session-id",
      ],
      exposedHeaders: ["mcp-session-id"],
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(attachSession);

  // Persist carts/orders for real accounts after any mutating API or MCP request.
  // On serverless (Vercel) the function can freeze as soon as the response ends,
  // so hold the end of the response until the Postgres write has completed.
  app.use((req: AuthedRequest, res: Response, next) => {
    if (!["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
      next();
      return;
    }
    const originalEnd = res.end.bind(res) as (...args: unknown[]) => Response;
    let ending = false;
    (res as unknown as { end: (...args: unknown[]) => Response }).end = (...args: unknown[]) => {
      if (ending) return res;
      ending = true;
      const userId = req.persistUserId ?? req.sessionUserId;
      if (res.statusCode >= 400 || !userId) {
        originalEnd(...args);
        return res;
      }
      void persistStateNow(userId).finally(() => {
        originalEnd(...args);
      });
      return res;
    };
    next();
  });

  // Health probe for Render/Railway/Docker
  app.get("/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "twiggy-genie",
      version: "1.0.0",
      restaurants: store.restaurants.length,
      dishes: store.dishes.length,
      mcp_endpoint: "/mcp",
      mcp_tools: MCP_TOOL_CATALOG.length,
      llm_mode: getLlmMode(),
      timestamp: new Date().toISOString(),
    });
  });

  // Public MCP tool catalog metadata for UI Inspector
  app.get("/api/mcp/tools", (_req: Request, res: Response) => {
    res.json({
      name: "twiggy-genie-mcp",
      transport: "Streamable HTTP",
      endpoint: "/mcp",
      tools: MCP_TOOL_CATALOG,
    });
  });

  // Real account auth (email/password + Google OAuth)
  app.use("/api/auth", createAuthRouter());

  // Twiggy Commerce REST API (guests allowed in memory; signed-in accounts persist)
  app.use("/api", createApiRouter());

  // Genie Web Agent streaming SSE endpoint (calls /mcp over Streamable HTTP!)
  app.post("/api/chat", async (req: Request, res: Response) => {
    const schema = z.object({
      message: z.string().min(1).max(1000),
      user_id: z.string().optional(),
      history: z
        .array(
          z.object({
            role: z.enum(["user", "assistant"]),
            content: z.string(),
          })
        )
        .max(20)
        .optional(),
      last_dish_ids: z.array(z.string()).max(20).optional(),
      // Optional voice reply-language hint (English / Hinglish / Telugu).
      language: z.enum(["en", "hinglish", "te"]).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    // Session cookie and MCP bearer token take precedence; body.user_id is
    // only honored for legacy demo/eval traffic when strict auth is disabled.
    const user = resolveRequestUser(req as AuthedRequest, parsed.data.user_id);

    // Set SSE headers
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const localMcpUrl = resolveMcpEndpoint(req);

    const sendEvent = (type: string, data: unknown) => {
      res.write(`event: ${type}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await runGenieAgent(
        user,
        parsed.data.message,
        localMcpUrl,
        (evt) => {
          sendEvent(evt.type, evt.data);
        },
        {
          history: parsed.data.history,
          last_dish_ids: parsed.data.last_dish_ids,
          language: parsed.data.language,
        }
      );
    } catch (err) {
      sendEvent("error", {
        message: err instanceof Error ? err.message : "Agent execution error",
      });
    } finally {
      res.end();
    }
  });

  // Remote Twiggy MCP Server (Streamable HTTP, per-user authenticated)
  app.post("/mcp", handleMcpPost);
  app.get("/mcp", handleMcpMethodNotAllowed);
  app.delete("/mcp", handleMcpMethodNotAllowed);

  // Serve built React SPA in production
  const webDistCandidates = [
    path.resolve(__dirname, "../../web/dist"),
    path.resolve(process.cwd(), "web/dist"),
    path.resolve(process.cwd(), "../web/dist"),
  ];
  const webDist = webDistCandidates.find((d) =>
    fs.existsSync(path.join(d, "index.html"))
  );

  if (webDist) {
    app.use(express.static(webDist));
  }

  // Never answer a missing static asset (image, JS, CSS) with index.html or an
  // HTML error page: browsers would try to decode HTML as an image and caching
  // breaks. Registered even when webDist is absent because on Vercel the
  // function receives missing /images/* and /assets/* through vercel.json
  // rewrites after the CDN's filesystem check, and must return the same JSON 404
  // as the self-hosted server.
  app.get(
    ["/images/{*splat}", "/assets/{*splat}"],
    (_req: Request, res: Response) => {
      res.status(404).json({ error: "Not found" });
    }
  );

  if (webDist) {
    app.get("/{*splat}", (req: Request, res: Response) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/mcp")) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.sendFile(path.join(webDist, "index.html"));
    });
  } else {
    app.get("/", (_req: Request, res: Response) => {
      res.json({
        name: "Twiggy Genie API & MCP Server",
        mcp: "/mcp",
        api: "/api/restaurants",
        health: "/health",
        note: "Web UI not built yet — run `npm run build` in repo root.",
      });
    });
  }

  return app;
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const port = Number(process.env.PORT || 3000);
  void ensureHydrated().finally(() => {
  const app = createApp();
  app.listen(port, "0.0.0.0", () => {
    console.log(`Twiggy Genie listening on http://localhost:${port}`);
    console.log(`  Commerce API : http://localhost:${port}/api/restaurants`);
    console.log(`  MCP Server   : http://localhost:${port}/mcp (Streamable HTTP)`);
    console.log(`  Health check : http://localhost:${port}/health`);
    console.log(
      `  Dataset      : ${store.restaurants.length} restaurants, ${store.dishes.length} dishes (${store.restaurants.filter((r) => r.injection_detected).length} prompt injections neutralized)`
    );
  });
  });
}

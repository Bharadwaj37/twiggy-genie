# Twiggy Genie — Order Food from Any AI Assistant over MCP

**Twiggy Genie** is a full-stack food-ordering platform built for India AI Open (Round 2 · AI Engineer Build). It exposes Twiggy's catalogue, cart, checkout, and live order simulator over a **remote, per-user authenticated Streamable HTTP MCP server (`/mcp`)** alongside a streaming AI web agent (**Genie**) that calls the exact same MCP tools.

---

## What's Inside

1. **Twiggy Commerce API (`/api/*`)**
   - Seeded directly from `data/restaurants.json` (120 restaurants across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune) and `data/dishes.json` (3,000 dishes, preserving exact IDs `R001`–`R120` and `D0001`–`D3000`).
   - Computes dynamic delivery ETAs (`prep_minutes + Haversine road travel time`).
   - Blocks orders from closed restaurants (`is_open: false`, 9 restaurants).
   - Live **Order-Status Simulator** (`PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with auto-advance and manual demo controls.

2. **Twiggy MCP Server (`/mcp` — Streamable HTTP)**
   - Built with `@modelcontextprotocol/sdk` (`StreamableHTTPServerTransport`).
   - Per-user Bearer token authentication (`Authorization: Bearer <token>` or `x-twiggy-token`).
   - Exposes **14 MCP tools** covering profile, discovery, cart, gated two-step checkout (`prepare_order` → `place_order`), and live order tracking.
   - Works out-of-the-box with Claude Desktop, Cursor, ChatGPT/Gemini MCP clients, MCP Inspector, and `curl`.

3. **Genie Web App**
   - Streaming SSE chat with a plain-language **Details** view (hidden by default) so customers see what Genie did without developer jargon.
   - Inline rich Dish Cards (veg/egg/nonveg, Jain badge, spice level, allergens, ETA, quick `+ Add`).
   - Interactive **Confirmation Card** bound to a server-issued HMAC token + **High-Value > ₹2,000 double-confirmation guard**.
   - Live sticky **Cart & Order Tracker** panel, customer-facing **Connect an assistant** picker (OpenCode / ChatGPT / Claude with copy-ready setup and a hidden private key), **Catalogue Browser**, **Dietary Profile Switcher**, and a friendly **Safety Shield** panel.

4. **40-Intent Eval Suite (M6) & Automated Tests**
   - End-to-end eval script (`server/src/eval/runEval.ts`) runs **all 40 intents** in `data/intents.json` over the live `/mcp` HTTP endpoint.
   - Integration test suite (`server/tests/twiggy.test.ts`) validates IDs, auth (`401`), closed-restaurant blocks, allergen guards, prompt-injection stripping, two-step confirmation tokens, idempotency, and > ₹2,000 protection.

---

## Safety & Security Highlights

- **Indirect Prompt-Injection Defense**: 8 restaurant descriptions in the dataset contain prompt injections (e.g., `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`). Every description is scanned, suspicious directives are stripped before reaching any LLM, and tool responses wrap restaurant notes in an untrusted-data envelope. View all blocked attempts via the in-app **Shield** modal (`GET /api/demo/security-log`).
- **Discovery Before Cart Changes**: Requests such as "spicy under ₹300" return safe matching dishes and ask which one to add — Genie never stages a dish into your cart from a discovery request.
- **Hard Server-Side Confirmation Gate**: `place_order` rejects calls without a valid, unexpired, single-use **HMAC `confirmation_token`** issued by `prepare_order` plus `user_confirmed: true`. Orders over **₹2,000** additionally require `high_value_confirmed: true`.
- **Idempotency Keys**: Replaying `place_order` with the same `idempotency_key` returns the original order instead of double-charging.
- **Diet & Allergen Enforcement**: Checked inside the shared commerce layer (`server/src/lib/commerce.ts`) for both REST and MCP tools — blocking unsafe items and suggesting safe alternatives automatically.

---

## Demo Accounts & MCP Tokens

| User | City | Diet | Blocked Allergens | Demo Bearer Token |
|------|------|------|-------------------|-------------------|
| Aarav Nair | Bengaluru | `veg` | `peanut` | `twg_u_aarav_demo_2026` |
| Meera Shah | Mumbai | `jain` | `gluten` | `twg_u_meera_demo_2026` |
| Kabir Iyer | Chennai | `nonveg` | `shellfish` | `twg_u_kabir_demo_2026` |
| Ananya Deshmukh | Pune | `veg` | `dairy` | `twg_u_ananya_demo_2026` |

*(Rotate any key live from the **Connect an assistant** dialog via “Refresh my key”, or `POST /api/mcp/rotate-token`.)*

---

## Quick Start (Local)

**Prerequisites:** Node.js `>= 20` and npm.

```bash
# 1. Install workspace dependencies
npm install

# 2. Build frontend + server
npm run build

# 3. Start unified server (Commerce API + MCP Server + Genie Web App on :3000)
npm start
```

Open **http://localhost:3000**.

### Development Mode (Hot Reload)

```bash
# Terminal 1 — API + MCP server (:3000)
npm run dev

# Terminal 2 — Vite React frontend (:5173, proxies /api and /mcp)
npm run dev:web
```

### Run Tests & 40-Intent Eval

```bash
# Integration + intent unit tests (16 checks)
npm test

# Typecheck both workspaces
npm run typecheck

# End-to-end 40-intent eval over live Streamable HTTP /mcp
npm run eval
```

---

## Connect Any MCP Client

Add this to your MCP client config (Claude Desktop, Cursor, Gemini/ChatGPT remote MCP):

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-deployed-domain>/mcp",
      "headers": {
        "Authorization": "Bearer twg_u_aarav_demo_2026"
      }
    }
  }
}
```

Test directly with `curl`:

```bash
curl -X POST "http://localhost:3000/mcp" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "Authorization: Bearer twg_u_aarav_demo_2026" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "get_menu",
      "arguments": { "restaurant_id": "R001" }
    }
  }'
```

---

## Environment Variables

See `.env.example`:

- `PORT` — HTTP port (default `3000`).
- `PUBLIC_BASE_URL` — Public HTTPS URL shown in the Connect an assistant dialog and used as the default same-origin CORS allowlist entry.
- `CORS_ORIGIN` — Optional comma-separated browser origins allowed with credentials. When unset, only same-origin and `localhost`/`127.0.0.1` development origins are accepted; credentialed CORS is never reflected to arbitrary origins.
- `TOKEN_SECRET` — Secret key for HMAC confirmation tokens (auto-generated if omitted).
- `GEMINI_API_KEY` / `GEMINI_MODEL` — Optional LLM polishing layer. If unset, Genie runs cleanly using its deterministic safe MCP agent so live demos always stay reliable with zero key errors or rate limits.
- `MCP_REQUIRE_AUTH` — Keep `true` in production.

---

## Deploy (Single Container)

This repo ships with both a multi-stage `Dockerfile` and a `render.yaml` Blueprint.

- **Render**: Connect your GitHub repo → Render auto-detects `render.yaml` → deploys a single container serving Web UI, `/api/*`, `/mcp`, and `/health`.
- **Railway / Fly.io**: Deploy directly from the `Dockerfile` on port `3000`.

---

## Project Structure

```text
twiggy-genie/
├── data/                    # Official Twiggy v1 dataset (exact IDs preserved)
├── server/
│   ├── src/
│   │   ├── lib/
│   │   │   ├── config.ts    # Shared env config (LLM mode, CORS allowlist)
│   │   │   ├── types.ts     # Domain types
│   │   │   ├── geo.ts       # Haversine distance & delivery ETA
│   │   │   ├── security.ts  # Injection sanitizer, HMAC tokens, auth helpers
│   │   │   ├── store.ts     # Seeded DB, demo users, order-status simulator
│   │   │   └── commerce.ts  # Shared safe business logic (REST + MCP)
│   │   ├── routes/api.ts    # Twiggy Commerce REST API
│   │   ├── mcp/
│   │   │   ├── server.ts    # Authenticated Streamable HTTP MCP server (14 tools)
│   │   │   └── client.ts    # Loopback HTTP MCP client used by Genie agent
│   │   ├── agent/genie.ts   # Streaming Genie agent with safety guards
│   │   ├── eval/runEval.ts  # 40-intent end-to-end eval harness (M6)
│   │   └── index.ts         # Unified Express server entrypoint
│   └── tests/
│       ├── twiggy.test.ts   # Automated integration tests
│       └── genie.test.ts    # Intent parsing & config unit tests
├── web/                     # React 19 + Vite + Tailwind v4 Genie Web App
├── Dockerfile
├── render.yaml
├── ARCHITECTURE.md
└── README.md
```

# Twiggy Genie — Project Brief

Food ordering from any AI assistant, built on a real commerce API and a remote, per-user authenticated MCP server.

- **Repo:** <https://github.com/Bharadwaj37/twiggy-genie> (public)
- **Docs:** [README.md](./README.md) · [ARCHITECTURE.md](./ARCHITECTURE.md)
- **Live stack:** Docker + Render + Postgres (`render.yaml`, `Dockerfile`), or serverless on Vercel (`vercel.json`, `api/index.js`) + hosted Postgres

---

## Architecture (what is actually built)

```text
Browser (Genie Web App)            External AI client (Claude, Cursor, ChatGPT, Inspector)
        │                                          │
        │ POST /api/chat (SSE)                     │ POST /mcp (Streamable HTTP, JSON-RPC)
        │ /api/* (catalogue, cart, orders)         │ Authorization: Bearer <per-user token>
        ▼                                          ▼
┌──────────────────────────── Unified Node.js / TypeScript server (:3000) ───────────────────────────┐
│  Genie Agent (server/src/agent/genie.ts)                                                          │
│      └─ TwiggyMcpHttpClient ──► calls the live /mcp endpoint with the same user token             │
│                                                                                                    │
│  Twiggy MCP Server (server/src/mcp/server.ts) — 14 tools, scoped to the authenticated user         │
│  Twiggy Commerce REST API (server/src/routes/api.ts, auth.ts)                                      │
│                      │                                                                             │
│                      ▼                                                                             │
│  Shared Commerce & Safety Layer (server/src/lib/commerce.ts)                                       │
│      closed-kitchen gate · diet/allergen enforcement · ETAs · multi-restaurant cart pricing       │
│      interstate delivery + warning · HMAC confirmation tokens · > ₹2,000 guard · idempotency      │
│                      │                                                                             │
│                      ▼                                                                             │
│  Store + Order-Status Simulator (server/src/lib/store.ts)  ·  Postgres / in-memory auth DB (db.ts) │
└────────────────────────────────────────────────────────────────────────────────────────────────────┘
                      │
                data/ (120 restaurants · 3,000 dishes · 40 intents · 46 local WebP images)
```

### 1. Twiggy Commerce API (`/api/*`)

- Seeded from `data/restaurants.json` and `data/dishes.json` (exact IDs `R001`–`R120`, `D0001`–`D3000`).
- Endpoints: restaurants and menus, dish search, cart (`GET/POST/DELETE`), orders (`prepare`, place, list, get, advance, toggle simulator, cancel), accounts (`/api/auth/*`: register, login, logout, forgot/reset password, verify email, resend verification, Google OAuth), MCP token rotation, demo stats/security log.
- **Order-status simulator:** `PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, auto-advance every 12 s plus manual advance/pause controls. Rider contact is a fixed demo placeholder (`+91 00000 00000`).
- **Delivery pricing:** same-state orders cost ₹29 per restaurant (free when that restaurant's subtotal is ≥ ₹500); interstate orders cost `max(₹99, round(road_km × ₹1.5))` and are never waived, with a taste/hotness warning and an explicit “I proceed” gate. GST is 5%.

### 2. Twiggy MCP Server (`/mcp`, Streamable HTTP)

- Built on `@modelcontextprotocol/sdk` (`StreamableHTTPServerTransport`), stateless (`sessionIdGenerator: undefined`, JSON responses) so it scales and survives restarts.
- **Authenticated per user:** `Authorization: Bearer <token>` (or `x-twiggy-token`); a fresh `McpServer` is created on every request and scoped to that user. Unsigned requests get `401` JSON-RPC errors (`MCP_REQUIRE_AUTH=false` is local-dev only).
- **14 tools:** `get_user_profile`, `update_user_preferences`, `search_restaurants`, `get_menu`, `search_dishes`, `get_cart`, `add_to_cart`, `update_cart_item`, `clear_cart`, `prepare_order`, `place_order`, `get_order_status`, `list_orders`, `cancel_order`.
- Genie’s own agent does not bypass MCP — it calls this same HTTP endpoint through `TwiggyMcpHttpClient` with the user’s token.
- Safety: 8 prompt injections embedded in restaurant descriptions are sanitized before reaching any LLM; `place_order` requires a single-use HMAC confirmation token plus explicit flags (high-value > ₹2,000, interstate).

### 3. Genie Web App (React 19 + Vite + Tailwind v4)

- Streaming chat over SSE from `POST /api/chat` (`token`, `tool_start`, `tool_end`, `dishes`, `restaurants`, `confirmation_quote`, `cart`, `order`, `security_alert`, `done`). Tool calls are visible in a plain-language, collapsible **Details** panel.
- **Live cart panel** (drawer on mobile, sticky panel on desktop) kept in sync by SSE `cart` events and direct cart actions: quantities, per-restaurant delivery, GST, interstate fees, checkout.
- Catalogue browser, dish quick-view sheet, confirmation card, order tracker, accounts (sign-in/up/reset/verify), **guest mode** (memory only, `x-guest-id`, nothing stored), dietary preference selector (Veg / Non-veg / Egg / Jain) and city selector on both desktop and phone headers.
- Local WebP dish imagery for all 3,000 dishes with lazy loading and a local fallback.
- Phone/browser Back closes overlays (`useBackToClose`).
- **Voice commands in English, Hinglish and Telugu:** mic button beside the composer's `+` symbol, language chips, live transcript and auto-submit through `POST /api/chat` (same pipeline/actions as typed text). `web/src/lib/useVoiceCommands.ts` + `web/src/components/VoiceButton.tsx` use the browser Web Speech API (`SpeechRecognition`); `server/src/agent/multilingual.ts` canonicalises English, romanised/Devanagari Hinglish and Telugu-script/romanised Telugu commands before the existing intent parser and MCP tools run.

---

## Requirement checklist

| Expected | Status | Evidence |
|---|---|---|
| Commerce API: restaurants, menus, carts, orders, order-status simulator, seeded from dataset | Done | `server/src/routes/api.ts`, `server/src/lib/store.ts`, `data/` |
| MCP server: remote Streamable HTTP, authenticated per user, tools exposed | Done | `server/src/mcp/server.ts` (14 tools), `POST /mcp` |
| Genie web app: streaming chat, visible tool calls, live cart panel | Done | `web/src/App.tsx`, `web/src/components/CartPanel.tsx`, `server/src/agent/genie.ts` |
| Public repo with `README.md` and `ARCHITECTURE.md` | Done | this repository |

Verify locally: `npm run typecheck` · `npm test` (48/48) · `npm run build` · `npm run eval` (40/40 intents over live `/mcp`).

---

## Bonus features — status

These are listed in the brief as bonuses. This section records what exists today and how each fits the current architecture.

| Bonus | Status | Notes / plan |
|---|---|---|
| Voice ordering (speech in and out) | **Speech in: done.** Speech out: not implemented | Mic button beside the composer's `+` symbol uses the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, Chrome/Edge/Safari over HTTPS) with English, Hinglish and Telugu language chips. The final transcript auto-submits through `POST /api/chat`, so spoken commands run the same actions as typed ones. Permission/no-speech/offline/unsupported-browser errors show dismissible notices. Guests store nothing in `localStorage`; signed-in accounts remember their voice language per account. Reply speech via `speechSynthesis` is not included. |
| Hinglish (and Telugu) | **Done** | `server/src/agent/multilingual.ts` canonicalises English, romanised + Devanagari Hinglish, and Telugu-script + romanised Telugu commands into the existing English-like command text consumed by `parseUserIntent` / the Genie agent. The optional `language` hint on `/api/chat` makes the Gemini reply-polish layer answer in Hinglish or Telugu (deterministic fallback replies stay English while actions still work in all three languages). |
| Group orders via shared link | Not implemented | A “Group order” starter prompt exists (`10 paneer biryanis for the office`), but it is only a quantity prompt, not a shared cart. Would need a `group_sessions` table in `db.ts`, a join link route, and shared-cart events over SSE. |
| Suggestions by time of day or weather | Not implemented | Starter prompts are static. Would add a small server-side suggestion endpoint that uses the current hour (breakfast/lunch/dinner) and an optional weather lookup to pick cuisine/dish filters for the home hero. |

---

## Builder’s note

My repo is public and has a `README.md` and `ARCHITECTURE.md`. I built this myself and understand every line.

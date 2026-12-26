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
   - Live sticky **Cart & Order Tracker** panel, customer-facing **Connect an assistant** picker (OpenCode / ChatGPT / Claude with copy-ready setup and a hidden private key), **Catalogue Browser**, and **Account & Dietary Profile** settings.
   - **Unlimited multi-restaurant cart**: add as many dishes as you like from any number of restaurants in one cart — the same dish stacks quantity, and nothing is ever replaced or blocked by a switch-restaurant prompt.
   - **Interstate delivery charges & quality warning**: when a dish ships from a state different from your delivery city's state, a distance-based delivery charge (`max(₹99, round(road_km × ₹1.5))`) is added and you are warned that **food taste and hotness will be reduced** in transit. Dishes can only be added/ordered after explicit confirmation (e.g. typing or clicking **“I proceed”**).
   - **Optional accounts + guest mode**: browse, chat and order as a guest without signing in (guest state is memory-only and never saved). Sign in with email/password or Google to persist profile, cart, orders and chat history in Postgres.
   - **Voice commands in English, Hinglish and Telugu**: tap the mic beside the `+` button, pick a language and speak. The transcript is sent through the same `POST /api/chat` pipeline as typed text, so spoken commands add/remove dishes, search, switch diet, show the cart, check out and ask delivery questions exactly like typing. See [Voice Commands](#voice-commands-english--hinglish--తెలుగు).

4. **Real Accounts, Email Delivery & Persistence**
   - Email + password accounts (`scrypt` hashing, HTTP-only 30-day session cookie) and optional Google OAuth 2.0.
   - Real email delivery for verification and password-reset links via **Gmail SMTP app password**, generic **SMTP**, or **Resend**.
   - Clear errors for invalid or mis-typed emails (e.g. `gmail.con` → “Did you mean …@gmail.com?”), unregistered accounts, and unconfigured delivery.
   - Signed-in users see “What are you craving, {name}?" (guests see “What are you craving?”) and their data persists in Postgres (`twiggy_accounts`, `twiggy_sessions`, `twiggy_auth_tokens`, `twiggy_user_state`). Without `DATABASE_URL` (or if Postgres is unreachable) the server falls back to in-memory storage instead of crash-looping.

5. **40-Intent Eval Suite (M6) & Automated Tests**
   - End-to-end eval script (`server/src/eval/runEval.ts`) runs **all 40 intents** in `data/intents.json` over the live `/mcp` HTTP endpoint.
   - Integration test suites (`server/tests/*.test.ts`, 50 tests across 7 suites) validate IDs, auth (`401`), closed-restaurant blocks, allergen guards, prompt-injection stripping, two-step confirmation tokens, idempotency, > ₹2,000 protection, accounts/sessions/email tokens, guest isolation, unlimited multi-restaurant cart stacking, distance-based interstate charges + explicit “I proceed” confirmation, and multilingual (English / Hinglish / Telugu) commands over `/api/chat`.

---

## Safety & Security Highlights

- **Indirect Prompt-Injection Defense**: 8 restaurant descriptions in the dataset contain prompt injections (e.g., `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`). Every description is scanned and suspicious directives are stripped before reaching any LLM; tool responses wrap restaurant notes in an untrusted-data envelope. Blocked attempts are logged server-side (`GET /api/demo/security-log`).
- **Discovery Before Cart Changes**: Requests such as "spicy under ₹300" return safe matching dishes and ask which one to add — Genie never stages a dish into your cart from a discovery request.
- **Hard Server-Side Confirmation Gate**: `place_order` rejects calls without a valid, unexpired, single-use **HMAC `confirmation_token`** issued by `prepare_order` plus `user_confirmed: true`. Orders over **₹2,000** additionally require `high_value_confirmed: true`. Carts containing any interstate item additionally require `interstate_confirmed: true` (explicit “I proceed”).
- **Local Dish Imagery**: 46 shared WebP thumbnails in `web/public/images`, mapped to all 3,000 dishes through the `image` field in `dishes.json` (and `image_manifest.json`). Regular/Large/Special/Combo variants share one image, every image is lazy-loaded, and a local fallback covers missing assets.
- **Delivery Charges**: Same-state (local) orders cost **₹29 per restaurant** and are **FREE** when that restaurant's items total **₹500 or more**. Interstate (different state) orders cost **max(₹99, round(road_km × ₹1.5))** per restaurant and are never waived by the ₹500 rule; they show a taste/hotness warning and require explicit “I proceed” confirmation. Multi-restaurant carts sum delivery per restaurant, and GST is 5% on the food subtotal. The breakdown is shown on the home page, catalogue, cart and confirmation card, and Genie answers delivery-charge questions directly.
- **Exact Dish Matching**: Naming a dish ("add paneer biryani") only stages a dish whose name actually matches those words. If it isn't available in the customer's city, Genie checks other cities, names the restaurant, and asks for interstate consent instead of silently swapping in a different dish (e.g. Kadai Paneer).
- **Cart Edits by Chat**: "remove paneer biryani from my cart" removes the matching item(s) from the cart; older confirmation cards are cancelled automatically so a stale quote can't be placed.
- **Idempotency Keys**: Replaying `place_order` with the same `idempotency_key` returns the original order instead of double-charging.
- **Simulated Rider Contact**: Delivery riders are simulated and never carry a real phone number — the contact shown is a fixed demo placeholder (`+91 00000 00000`), not a randomly generated real-looking mobile number.
- **Diet & Allergen Enforcement**: Checked inside the shared commerce layer (`server/src/lib/commerce.ts`) for both REST and MCP tools — blocking unsafe items and suggesting safe alternatives automatically.

---

## Accounts, Guest Mode & Email

- **Guest mode (default)**: no sign-in required. The browser keeps a random guest id in memory only (`x-guest-id`), so nothing is written to `localStorage`, `sessionStorage` or Postgres. Reloading starts fresh.
- **Create account**: email + password (min 8 chars) or Google. Signed-in users get a persistent profile, cart, orders and chat history, plus a scoped MCP bearer token.
- **Greeting**: signed-in customers see “What are you craving, {name}?”; guests see “What are you craving?”.
- **Verification email**: sent on sign-up (24-hour one-time link). Unverified accounts can resend from Account settings.
- **Forgot password**: enter the account email → one-time 20-minute reset link by email → choose a new password → all old sessions are signed out.
- **Email delivery**: configure one of the options below in the server environment. If none is set in production, the API returns a clear `EMAIL_NOT_CONFIGURED` error instead of pretending to send. In local development an on-screen one-click reset/verify link is shown instead.

### Email setup (choose one)

1. **Gmail SMTP (easiest for Gmail inboxes)**
   - Enable 2-Step Verification on the Google account.
   - Create a 16-character App Password at <https://myaccount.google.com/apppasswords>.
   - Set `GMAIL_USER=you@gmail.com`, `GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx`, and optionally `EMAIL_FROM=Twiggy Genie <you@gmail.com>`.
2. **Any SMTP provider** (Brevo, Mailgun, SendGrid, Zoho, etc.)
   - Set `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_USER`, `SMTP_PASS`, and optionally `SMTP_SECURE=true`, `EMAIL_FROM`.
3. **Resend**
   - Set `RESEND_API_KEY` and `EMAIL_FROM` using a **verified sending domain** (Resend's test sender only delivers to your own verified address).

### Google sign-in setup (optional)

1. In Google Cloud Console → APIs & Services → Credentials, create an **OAuth client ID** (Web application).
2. Add authorized redirect URI: `<PUBLIC_BASE_URL>/api/auth/google/callback` (for local dev: `http://localhost:3000/api/auth/google/callback`).
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The button appears automatically when both are set.

---

## Voice Commands (English · Hinglish · తెలుగు)

Tap the **mic button beside the `+` symbol** in the chat composer, choose a language chip (**English**, **Hinglish** or **Telugu**), and speak. While listening you can tap the mic again to send early, or press **Cancel** to discard. The final transcript is placed in the chat and submitted through the same `POST /api/chat` endpoint as typed text — every spoken command triggers the same MCP tools and the same safety gates (diet/allergen filtering, closed-kitchen block, two-step confirmation, interstate “I proceed”, ₹2,000 double confirmation).

| Language | Recognition | Example spoken commands |
|----------|-------------|------------------------|
| **English** | `en-IN` | “add paneer biryani to cart” · “remove masala dosa from cart” · “show my cart” · “order from Spice House 7, whatever they recommend” · “switch to non-veg” · “delivery charges to another state?” |
| **Hinglish** (Hindi in Latin script or Devanagari) | `hi-IN` | “paneer biryani cart me dalo” · “mera cart dikhao” · “masala dosa cart se hatao” · “spicy veg under 300 dikhao” · “veg diet pe switch karo” · “haan proceed karo” · “pichhle order dikhao” · “mera order kidhar hai” · “delivery kitne ka hai” · “kuch accha dikhao” · “kya recommend karoge” |
| **Telugu** (Telugu script or romanised) | `te-IN` | “పనీర్ బిర్యానీ కార్ట్‌లో వేయండి” · “నా కార్ట్ చూపించండి” · “మసాలా దోస కార్ట్ నుండి తీసేయండి” · “పనీర్ బిర్యానీ తీసేయండి” · “paneer biryani cart lo veyandi” · “naa cart chupandi” · “rendu cheyandi” · “నాకు సహాయం కావాలి” |

How it works:

- **Typing works in all three languages too.** A deterministic multilingual canonicaliser (`server/src/agent/multilingual.ts`) maps English, Hinglish (romanised + Devanagari) and Telugu (Telugu script + romanised) commands onto the same English-like command string the existing intent parser and Genie agent already understand. It runs before intent detection, so voice and typed input take identical code paths and the same actions. Safety facts (prices, dish names, warnings, confirmation tokens) are never generated by the LLM.
- **Replies**: when `GEMINI_API_KEY` is configured, Genie's reply-polish layer (default model `gemini-3.5-flash-lite`; retired `gemini-2.5-*` ids fall back to it) is instructed to answer in the spoken language (Hinglish or Telugu) while keeping dish names, prices, ETAs, order IDs and warnings accurate. Without a Gemini key (deterministic mode), replies are in English while actions still work in all three languages.
- **Browser support**: uses the browser's built-in **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) — Chrome, Edge and Safari on desktop and Android are supported; it needs HTTPS (the live Vercel site qualifies) or `localhost`. Firefox and insecure origins show a friendly notice and keep the composer usable for typing.
- **Privacy & guest mode**: speech is recognised by the browser's own speech service; Twiggy's server only receives the resulting text transcript. No audio is uploaded to Twiggy servers. For guests the chosen voice language lives in React state only (nothing is written to `localStorage`); signed-in accounts remember their voice language per account (`twiggy_voice_lang_v1_<accountId>`).
- **Errors handled gracefully**: mic permission denied, no microphone, no speech heard, offline, unsupported language, browser without speech recognition — each shows a clear dismissible notice and falls back to typing. Listening stops automatically after 15 seconds, when Genie is replying, or when an overlay / new chat opens.

---

## Test Logins & Demo MCP Tokens

### Web app (live: <https://twiggy-genie1.vercel.app>)

| Login | Credentials | Notes |
|-------|-------------|-------|
| Live demo account | `demo@twiggygenie.app` / `TwiggyDemo#2026` | Pre-created, email-verified account stored in the live Neon Postgres database. Use it to test the signed-in greeting, persistent cart/orders and chat history. Please don't store personal data in this shared demo account. |
| Guest mode | No sign-in | Memory-only (`x-guest-id`): reloading starts fresh and nothing is written to browser storage or Postgres. |
| New account | In-app **Create account** (email + password, min 8 chars) or Google (when configured) | Instant sign-in; real verification/reset emails are delivered via the configured provider. |

### Demo profiles & MCP bearer tokens (`/mcp`)

Demo profiles are available for MCP testing via their bearer tokens (these demo tokens are intentionally public and only expose the seeded demo profiles):

| User | City | Diet | Blocked Allergens | Demo Bearer Token |
|------|------|------|-------------------|-------------------|
| Aarav Nair | Bengaluru | `veg` | `peanut` | `twg_u_aarav_demo_2026` |
| Meera Shah | Mumbai | `jain` | `gluten` | `twg_u_meera_demo_2026` |
| Kabir Iyer | Chennai | `nonveg` | `shellfish` | `twg_u_kabir_demo_2026` |
| Ananya Deshmukh | Pune | `veg` | `dairy` | `twg_u_ananya_demo_2026` |

*(Signed-in customers get a private token shown in **Connect an assistant** and can rotate it there or via `POST /api/mcp/rotate-token`.)*

---

## API & MCP Contract (exact paths & tool names)

All paths and tool names below are unchanged from the build contract and verified in code and against the live deployment.

**HTTP endpoints**

| Method & path | Purpose |
|---------------|---------|
| `GET /health` | Service health, dataset counts, MCP tool count, LLM mode |
| `GET /api/auth/config` | Whether Google sign-in and email delivery are enabled, and which email provider is active |
| `POST /api/auth/register` · `login` · `logout` · `forgot-password` · `reset-password` · `verify-email` · `resend-verification` · `GET /api/auth/me` | Account, session and email flows under `/api/auth/*` |
| `GET /api/restaurants` · `GET /api/restaurants/:id/menu` · `GET /api/dishes` | Catalogue, menu and cross-restaurant dish search |
| `GET /api/cart` · `POST /api/cart/items` · `PATCH /api/cart/items/:dishId` · `DELETE /api/cart` | Cart view and edits |
| `POST /api/orders/prepare` · `POST /api/orders` · `GET /api/orders` · `GET /api/orders/:orderId` · `POST /api/orders/:orderId/advance` · `POST /api/orders/:orderId/toggle-sim` · `POST /api/orders/:orderId/cancel` | Gated checkout, orders and order-status simulator |
| `GET /api/profile` · `PATCH /api/profile` · `GET /api/mcp/tools` · `POST /api/mcp/rotate-token` | Profile, MCP info and token rotation |
| `POST /api/chat` | Genie streaming chat (SSE); optional `language` hint (`en` \| `hinglish` \| `te`) from the voice UI |
| `POST /mcp` | Remote MCP server (Streamable HTTP JSON-RPC, Bearer auth) |

**MCP tool names (14, exact)**

`get_user_profile`, `update_user_preferences`, `search_restaurants`, `get_menu`, `search_dishes`, `get_cart`, `add_to_cart`, `update_cart_item`, `clear_cart`, `prepare_order`, `place_order`, `get_order_status`, `list_orders`, `cancel_order`

Dataset IDs are also preserved exactly: `R001`–`R120` for restaurants and `D0001`–`D3000` for dishes (120 restaurants, 3,000 dishes, 40 eval intents in `data/`).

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
# Integration, auth, guest and intent unit tests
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
- `DATABASE_URL` — Postgres connection string for persistent accounts/sessions/cart/orders/chat. Render provisions this from `render.yaml`; if unset the server uses an in-memory store.
- `GMAIL_USER` + `GMAIL_APP_PASSWORD` — Gmail SMTP delivery for verification and password-reset emails (16-char Google App Password; spaces are ignored).
- `EMAIL_PREVIEW=true` — local development only: with no email provider configured, send the email to an Ethereal test mailbox and show its preview link in the UI. This never delivers to a real inbox; production still requires one of the real providers above.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` — Alternative generic SMTP delivery.
- `RESEND_API_KEY` + `EMAIL_FROM` — Alternative Resend delivery (requires a verified sending domain).
- `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` — Enables “Continue with Google”.
- `MCP_REQUIRE_AUTH` — Keep `true` in production.
- Secrets (`TOKEN_SECRET`, API keys, app passwords) are never committed to git — set them only in Render → Environment or a local `.env`/shell.

---

## Deploy (Render: Docker + Postgres)

This repo ships with a multi-stage `Dockerfile`, a `render.yaml` Blueprint, and the `web/`, `server/`, `data/` folders at the repository root so the Docker build context finds everything.

1. Push `main` to GitHub (`Bharadwaj37/twiggy-genie`).
2. In Render: **New → Blueprint** → select the repo. Render creates the `twiggy-genie-db` Postgres database and the `twiggy-genie` Docker web service, and wires `DATABASE_URL`.
3. In the service's **Environment** tab, set:
   - `PUBLIC_BASE_URL` = `https://<your-service>.onrender.com`
   - Email: `GMAIL_USER` + `GMAIL_APP_PASSWORD` **or** `RESEND_API_KEY` + `EMAIL_FROM`
   - Optional Google sign-in: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (redirect URI `<PUBLIC_BASE_URL>/api/auth/google/callback`)
   - Optional LLM: `GEMINI_API_KEY`
4. **Save Changes** → **Manual Deploy → Deploy latest commit** (env changes only apply after a redeploy).
5. Verify `GET /health` returns `{"status":"ok",...}` and `GET /api/auth/config` shows `email_enabled: true` and your provider.

- **Railway / Fly.io**: Deploy directly from the `Dockerfile` on port `3000` and provide `DATABASE_URL` + email env vars.

---

## Deploy on Vercel (Serverless)

This repo also ships a Vercel setup: `vercel.json` + `api/index.js`. Vercel builds the React app to `web/dist` as static files and runs the Express Commerce API, MCP server and Genie chat in one Node.js function (`api/index.js`, which wraps `server/dist/index.js`).

1. Push `main` to GitHub, then in Vercel **Add New → Project → Import** `Bharadwaj37/twiggy-genie` (Root Directory: repo root). `vercel.json` sets the build command (`npm run build`), output directory (`web/dist`) and rewrites `/api/*`, `/mcp` and `/health` to the function.
2. Add a Postgres database (Neon, Supabase or Vercel Marketplace Postgres) and set `DATABASE_URL` — use the **pooled** connection string. Signed-in accounts, carts and orders persist there; TLS is enabled automatically for non-local hosts on Vercel.
3. In **Settings → Environment Variables** set:
   - `TOKEN_SECRET` and `MCP_REQUIRE_AUTH=true`
   - `PUBLIC_BASE_URL` — optional; derived from `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` when omitted (set it when using a custom domain)
   - `GEMINI_API_KEY` + `GEMINI_MODEL` — optional LLM polishing
   - Email: `GMAIL_USER` + `GMAIL_APP_PASSWORD` (STARTTLS port 587; Vercel blocks only port 25) **or** `RESEND_API_KEY` + `EMAIL_FROM` (HTTP API, most reliable on serverless)
   - Optional Google sign-in: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` with redirect URI `<PUBLIC_BASE_URL>/api/auth/google/callback`
4. **Deploy**. Verify `GET /health` returns `{"status":"ok",...}` and `GET /api/auth/config` shows `email_enabled: true` with your provider.
5. Point MCP clients at `https://<your-domain>/mcp` with the same per-user Bearer tokens.

**Serverless notes**

- Genie’s agent uses the same MCP server over the SDK’s in-memory transport when `VERCEL` is set (`TWIGGY_MCP_INPROCESS`, default on for Vercel, can force `true`/`false`). Tool calls therefore stay inside one function instance while keeping identical MCP schemas and safety checks. External clients still call `POST /mcp` over Streamable HTTP.
- Signed-in cart/order writes are awaited **before** a mutating response ends, so they complete before Vercel freezes the function. Order status also advances lazily on reads, so the simulator works without long-lived timers.
- `POST /api/chat` streams SSE from the Node.js runtime; `maxDuration` is 60 s in `vercel.json`.
- Guest state is memory-only by design. On serverless it lives in whichever warm instance handles the request, so a cold start or another instance begins a fresh guest session — sign in for a cart that follows you across instances.

---

## Feature Status

**Live deployment:** <https://twiggy-genie1.vercel.app> (Vercel serverless + Neon Postgres). Docker + Render remains supported via `Dockerfile` and `render.yaml`.

| Area | Feature | Status |
|------|---------|--------|
| Core | Twiggy Commerce REST API seeded from `data/` (120 restaurants, 3,000 dishes, exact IDs) | ✅ Done |
| Core | Remote MCP server over Streamable HTTP (`POST /mcp`), per-user Bearer auth, 14 tools kept exactly | ✅ Done |
| Core | Genie web app: SSE streaming chat, rich dish cards, confirmation card, live cart/order tracker, catalogue browser | ✅ Done |
| Safety | Indirect prompt-injection sanitizer for the 8 poisoned restaurant descriptions + untrusted-data envelopes | ✅ Done |
| Safety | Two-step gated checkout: HMAC confirmation token, single-use nonce, > ₹2,000 double confirmation, interstate "I proceed" gate, idempotency keys | ✅ Done |
| Orders | Order-status simulator (`PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with auto-advance and manual controls | ✅ Done |
| Accounts | Email/password accounts, scrypt hashing, HTTP-only 30-day sessions, real Gmail/SMTP/Resend verification + reset emails | ✅ Done |
| Accounts | Guest mode (memory-only `x-guest-id`, nothing saved) and signed-in Postgres persistence for profile/cart/orders/chat | ✅ Done |
| Accounts | Google OAuth sign-in | ✅ Implemented — off on the current live deployment until `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are set |
| Cart & pricing | Unlimited multi-restaurant cart; ₹29 per restaurant (free at ₹500+ per restaurant); interstate `max(₹99, round(road_km × ₹1.5))` never waived, with taste/hotness warning and explicit consent; 5% GST; rules shown on home, catalogue, cart, confirmation and chat | ✅ Done |
| UI | Warm Editorial + Midnight Craving design, dark mode, mobile header parity (city, diet, catalogue, connect, theme, account), Back closes overlays | ✅ Done |
| Imagery | 46 local WebP thumbnails mapped to all 3,000 dishes, lazy-loaded with local fallback; missing `/images/*` / `/assets/*` return JSON 404 | ✅ Done |
| Quality | `npm run typecheck`, 50 automated tests (7 suites), `npm run build`, 40/40 intent eval over live HTTP `/mcp` | ✅ Passing |
| Deployment | Vercel serverless function (`api/index.js`, `vercel.json`) + Neon Postgres; Render Docker + Postgres blueprint | ✅ Done |
| Voice | **Voice ordering — speech in**: mic button beside `+`, language chips, live transcript, auto-submit through `/api/chat`, graceful permission/unsupported errors; browser Web Speech API (Chrome/Edge/Safari, HTTPS) | ✅ Done (speech-out/TTS not included) |
| Language | **Hinglish + Telugu + English commands** (typed and spoken): romanised & native-script canonicaliser in `server/src/agent/multilingual.ts`; reply-polish layer answers in the spoken language when Gemini is configured | ✅ Done |
| Bonus | Group orders via shared link | ❌ Not implemented (only a static quantity starter prompt exists) |
| Bonus | Time-of-day / weather suggestions | ❌ Not implemented (starter prompts are static) |

---

## AI Usage Log

**AI inside the product**

- **Genie chat (`POST /api/chat`)**: when `GEMINI_API_KEY` is set, Gemini (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`) is used to understand requests and polish replies. Every catalogue lookup, cart edit, price calculation, safety check and order action is executed through the authenticated MCP tools, so the LLM cannot invent dishes, prices or bypass confirmation gates.
- **Deterministic fallback**: if no API key is configured or the upstream LLM times out, the built-in intent parser + MCP agent answers and acts on its own. The 40-intent eval runs the same Genie agent against the live HTTP `/mcp` endpoint.
- **Guardrails for AI inputs**: restaurant descriptions are sanitized before reaching any LLM, restaurant notes are wrapped as untrusted data, closed-store/diet/allergen rules run server-side, and `place_order` only accepts a server-issued HMAC confirmation token plus explicit confirmation flags.
- **Multilingual understanding & voice**: English, Hinglish (romanised + Devanagari) and Telugu (Telugu script + romanised) voice/typed commands are first mapped to an English-like command by a deterministic canonicaliser (`server/src/agent/multilingual.ts`), then parsed by the same rule-based intent parser and executed through MCP tools. Gemini is only an optional reply-polish layer (instructed to answer in the spoken language) and never selects dishes, prices or actions. The browser's Web Speech API produces the transcript; no audio is sent to Twiggy servers.
- **No training on customer data**: chat history is only stored for signed-in accounts in their Postgres state; guest chats are memory-only and never persisted.

**AI in development**

- Built with an agentic coding assistant (**OpenCode**) used as a pair-programmer for scaffolding, feature implementation, debugging, writing tests/eval cases, documentation and deployment setup. Automated commits use the `Twiggy Genie Builder <builder@twiggy.local>` git identity; repository-link and deployment commits were made as `Bharadwaj37`.
- The human author set the requirements, reviewed behaviour in the browser, and owns the final code. Every AI-assisted change was checked with `npm run typecheck`, `npm test` (50/50), `npm run build`, `npm run eval` (40/40), plus live smoke tests on the Vercel deployment (signup → Gmail verification email, login, cart persisted in Neon, guest chat, Hinglish/Telugu/English voice & typed commands, MCP auth).
- AI assistants were never given secrets to commit; all credentials live only in local `.env` / `.env.local` files (git-ignored) or the Vercel/Render environment variable settings. Repository history was scanned for leaked keys, passwords and tokens before submission.
- **Test data exception**: the `demo@twiggygenie.app` account and the four demo MCP bearer tokens documented above are intentionally public test credentials seeded for evaluation.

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
│   │   │   ├── store.ts     # Seeded DB, ephemeral guests, order-status simulator
│   │   │   ├── commerce.ts  # Shared safe business logic (REST + MCP, multi-restaurant cart + interstate charges)
│   │   │   ├── db.ts        # Postgres/memory auth database
│   │   │   └── auth.ts      # Sessions, scrypt, email tokens, Gmail/SMTP/Resend, Google OAuth
│   │   ├── routes/api.ts    # Twiggy Commerce REST API
│   │   ├── routes/auth.ts   # /api/auth/* account endpoints
│   │   ├── mcp/
│   │   │   ├── server.ts    # Authenticated Streamable HTTP MCP server (14 tools)
│   │   │   └── client.ts    # Loopback HTTP MCP client used by Genie agent
│   │   ├── agent/genie.ts   # Streaming Genie agent with safety guards
│   │   ├── agent/multilingual.ts # English / Hinglish / Telugu command canonicaliser
│   │   ├── eval/runEval.ts  # 40-intent end-to-end eval harness (M6)
│   │   └── index.ts         # Unified Express server entrypoint
│   └── tests/
│       ├── twiggy.test.ts   # Automated integration tests
│       ├── auth.test.ts     # Accounts, sessions, email tokens, guest mode, multi-restaurant cart, interstate charges, multilingual /api/chat
│       ├── genie.test.ts    # Intent parsing & config unit tests
│       └── multilingual.test.ts # English / Hinglish / Telugu voice-command canonicaliser tests
├── web/                     # React 19 + Vite + Tailwind v4 Genie Web App
│   └── src/
│       ├── lib/useVoiceCommands.ts  # Web Speech API hook (languages, errors, auto-submit, per-account language)
│       └── components/VoiceButton.tsx # Mic button beside + and the voice language / transcript strip
├── api/index.js             # Vercel serverless entrypoint (wraps server/dist/index.js)
├── vercel.json              # Vercel build, rewrites and function config
├── Dockerfile               # Render / container deployment
├── render.yaml              # Render web service + Postgres blueprint
├── ARCHITECTURE.md          # System diagram, data model, design decisions, trade-offs
├── PROJECT_BRIEF.md         # Short project brief, requirement checklist, bonus status
└── README.md
```

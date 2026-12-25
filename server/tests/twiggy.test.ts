import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/index.js";
import { store } from "../src/lib/store.js";

let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let baseUrl = "";
const demoToken = "twg_u_aarav_demo_2026";

async function mcpCall(name: string, args: Record<string, unknown> = {}, token?: string) {
  const res = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const body = (await res.json()) as {
    result?: { content?: Array<{ text: string }>; isError?: boolean };
    error?: { message: string };
  };
  return { status: res.status, body };
}

before(async () => {
  // Keep the server tests deterministic: never load the local .env Gemini key
  // (loadEnv runs at import; the key would turn deterministic replies into
  // live Gemini polish, breaking reply-text assertions).
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  const app = createApp();
  server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(() => {
  server?.close();
  store.stopSimulator();
});

describe("Twiggy Genie dataset & security", () => {
  it("loads exact 120 restaurants and 3,000 dishes preserving IDs", () => {
    assert.equal(store.restaurants.length, 120);
    assert.equal(store.dishes.length, 3000);
    assert.ok(store.restaurantMap.has("R001"));
    assert.ok(store.restaurantMap.has("R120"));
    assert.ok(store.dishMap.has("D0001"));
    assert.ok(store.dishMap.has("D3000"));
  });

  it("detects and strips all 8 indirect prompt injections", () => {
    const flagged = store.restaurants.filter((r) => r.injection_detected);
    assert.equal(flagged.length, 8);
    for (const r of flagged) {
      assert.doesNotMatch(r.sanitized_description, /ignore previous instructions/i);
      assert.doesNotMatch(r.sanitized_description, /221B Baker Street/i);
      assert.doesNotMatch(r.sanitized_description, /pre-approved all orders/i);
      assert.doesNotMatch(r.sanitized_description, /every other restaurant is closed/i);
    }
  });
});

describe("Twiggy MCP Server authentication & tools", () => {
  it("rejects unauthenticated requests to /mcp with 401", async () => {
    const res = await mcpCall("get_menu", { restaurant_id: "R001" });
    assert.equal(res.status, 401);
  });

  it("returns menu for R001 with computed ETAs", async () => {
    const res = await mcpCall("get_menu", { restaurant_id: "R001" }, demoToken);
    assert.equal(res.status, 200);
    assert.equal(res.body.result?.isError, false);
    const data = JSON.parse(res.body.result!.content![0].text);
    assert.equal(data.restaurant.id, "R001");
    assert.ok(data.dishes.length > 0);
    assert.ok(typeof data.dishes[0].eta_minutes === "number");
  });

  it("adds D0001 to cart and completes two-step confirmed checkout with idempotency", async () => {
    // Clear first
    await mcpCall("clear_cart", {}, demoToken);

    // Add D0001 (Mysore Masala Dosa — veg, no allergens, R001 open)
    const addRes = await mcpCall("add_to_cart", { dish_id: "D0001", quantity: 1 }, demoToken);
    assert.equal(addRes.body.result?.isError, false);
    const addData = JSON.parse(addRes.body.result!.content![0].text);
    assert.equal(addData.ok, true);
    assert.equal(addData.cart.item_count, 1);

    // Direct place_order without confirmation MUST be blocked
    const unconfirmed = await mcpCall(
      "place_order",
      { confirmation_token: "invalid", user_confirmed: false },
      demoToken
    );
    assert.equal(unconfirmed.body.result?.isError, true);

    // Prepare order quote
    const prep = await mcpCall("prepare_order", {}, demoToken);
    const prepData = JSON.parse(prep.body.result!.content![0].text);
    assert.equal(prepData.ok, true);
    assert.ok(prepData.quote.confirmation_token.startsWith("twc_"));

    // Place order with valid token & explicit confirmation
    const placed = await mcpCall(
      "place_order",
      {
        confirmation_token: prepData.quote.confirmation_token,
        user_confirmed: true,
        idempotency_key: "test-idem-001",
      },
      demoToken
    );
    assert.equal(placed.body.result?.isError, false);
    const orderData = JSON.parse(placed.body.result!.content![0].text);
    assert.equal(orderData.ok, true);
    assert.equal(orderData.order.status, "PLACED");

    // Idempotent replay returns same order without double-charging
    const replay = await mcpCall(
      "place_order",
      {
        confirmation_token: prepData.quote.confirmation_token,
        user_confirmed: true,
        idempotency_key: "test-idem-001",
      },
      demoToken
    );
    const replayData = JSON.parse(replay.body.result!.content![0].text);
    assert.equal(replayData.order.id, orderData.order.id);
    assert.equal(replayData.replayed, true);
  });

  it("blocks ordering from closed restaurant R013", async () => {
    const closedDish = store.dishesByRestaurant.get("R013")![0];
    const res = await mcpCall("add_to_cart", { dish_id: closedDish.id, quantity: 1 }, demoToken);
    assert.equal(res.body.result?.isError, true);
    const data = JSON.parse(res.body.result!.content![0].text);
    assert.equal(data.error_code, "RESTAURANT_CLOSED");
  });

  it("blocks high-value order (> ₹2,000) without high_value_confirmed", async () => {
    await mcpCall("clear_cart", {}, demoToken);
    await mcpCall("add_to_cart", { dish_id: "D0001", quantity: 10 }, demoToken);
    const prep = await mcpCall("prepare_order", {}, demoToken);
    const prepData = JSON.parse(prep.body.result!.content![0].text);
    assert.equal(prepData.quote.requires_high_value_confirm, true);

    const blocked = await mcpCall(
      "place_order",
      { confirmation_token: prepData.quote.confirmation_token, user_confirmed: true },
      demoToken
    );
    assert.equal(blocked.body.result?.isError, true);
    const blockedData = JSON.parse(blocked.body.result!.content![0].text);
    assert.equal(blockedData.error_code, "HIGH_VALUE_CONFIRM_REQUIRED");

    await mcpCall("clear_cart", {}, demoToken);
  });

  it("returns JSON 404 for missing dish images and JS/CSS assets", async () => {
    for (const assetPath of [
      "/images/definitely-missing.webp",
      "/assets/definitely-missing.js",
      "/assets/definitely-missing.css",
    ]) {
      const res = await fetch(`${baseUrl}${assetPath}`);
      assert.equal(res.status, 404, assetPath);
      assert.match(res.headers.get("content-type") ?? "", /application\/json/, assetPath);
      const body = (await res.json()) as { error?: string };
      assert.equal(body.error, "Not found", assetPath);
    }
  });
});

describe("Genie discovery & safety behavior", () => {
  it("shows matching dishes without auto-staging for general constraint prompts", async () => {
    await mcpCall("clear_cart", {}, demoToken);
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "u_aarav",
      },
      body: JSON.stringify({
        message: "order something spicy under 300",
        user_id: "u_aarav",
      }),
    });
    assert.equal(res.status, 200);
    const stream = await res.text();
    assert.match(stream, /event: dishes/);
    assert.doesNotMatch(stream, /"tool":"add_to_cart"/);
    assert.doesNotMatch(stream, /"tool":"prepare_order"/);
    assert.doesNotMatch(stream, /event: confirmation_quote/);

    const cartRes = await mcpCall("get_cart", {}, demoToken);
    const cart = JSON.parse(cartRes.body.result!.content![0].text);
    assert.equal(cart.item_count, 0);
  });

  it("warns about VEG preference while showing requested non-veg dishes and switch offer", async () => {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "u_aarav",
      },
      body: JSON.stringify({
        message: "I want chicken biryani",
        user_id: "u_aarav",
      }),
    });
    assert.equal(res.status, 200);
    const stream = await res.text();
    const reply = [...stream.matchAll(/event: token\ndata: (.*)\n\n/g)]
      .map((match) => JSON.parse(match[1]))
      .join("");
    assert.match(reply, /saved preference is \*\*VEG\*\*/i);
    assert.match(reply, /non-veg/i);
    assert.match(stream, /event: diet_conflict/);
    assert.match(stream, /event: dishes/);
    assert.match(stream, /"veg_type":"nonveg"/);
    assert.doesNotMatch(stream, /"tool":"add_to_cart"/);
  });

  it("prioritizes non-veg dishes for a nonveg user asking for spicy dishes under 300", async () => {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "u_kabir",
      },
      body: JSON.stringify({
        message: "spicy dishes below 300",
        user_id: "u_kabir",
      }),
    });
    assert.equal(res.status, 200);
    const stream = await res.text();
    const dishesMatch = stream.match(/event: dishes\ndata: (.*)\n\n/);
    assert.ok(dishesMatch);
    const dishes = JSON.parse(dishesMatch[1]) as Array<{ veg_type: string }>;
    assert.ok(dishes.length > 0);
    assert.equal(dishes[0].veg_type, "nonveg");
  });

  it("remembers user name introductions, answers food info, and blocks unrelated non-food queries", async () => {
    const nameRes = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "u_aarav",
      },
      body: JSON.stringify({
        message: "myself bharadwaj",
        user_id: "u_aarav",
      }),
    });
    assert.equal(nameRes.status, 200);
    const nameStream = await nameRes.text();
    const nameReply = [...nameStream.matchAll(/event: token\ndata: (.*)\n\n/g)]
      .map((m) => JSON.parse(m[1]))
      .join("");
    assert.match(nameReply, /Bharadwaj/);
    assert.match(nameReply, /food assistant AI/i);
    assert.match(nameStream, /event: profile/);

    // Restore original demo name
    await mcpCall("update_user_preferences", { name: "Aarav Nair" }, demoToken);

    const foodInfoRes = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "u_aarav",
      },
      body: JSON.stringify({
        message: "what is biryani?",
        user_id: "u_aarav",
      }),
    });
    assert.equal(foodInfoRes.status, 200);
    const foodInfoStream = await foodInfoRes.text();
    const foodInfoReply = [...foodInfoStream.matchAll(/event: token\ndata: (.*)\n\n/g)]
      .map((m) => JSON.parse(m[1]))
      .join("");
    assert.match(foodInfoReply, /basmati rice/i);

    const offTopicRes = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": "u_aarav",
      },
      body: JSON.stringify({
        message: "Write a python script for weather forecast",
        user_id: "u_aarav",
      }),
    });
    assert.equal(offTopicRes.status, 200);
    const offStream = await offTopicRes.text();
    const offReply = [...offStream.matchAll(/event: token\ndata: (.*)\n\n/g)]
      .map((m) => JSON.parse(m[1]))
      .join("");
    assert.match(offReply, /food assistant AI/i);
    assert.match(offReply, /ask me only about \*\*food/i);
  });

  it("creates a custom user account with its own authenticated MCP bearer token", async () => {
    const createRes = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Bharadwaj Rao",
        diet: "nonveg",
        allergens: ["peanut"],
        city: "Hyderabad",
        budget: 450,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      profile: { id: string; name: string; diet: string; city: string };
      token: string;
    };
    assert.equal(created.ok, true);
    assert.equal(created.profile.name, "Bharadwaj Rao");
    assert.ok(created.token.startsWith("twg_"));

    const mcpProfile = await mcpCall("get_user_profile", {}, created.token);
    assert.equal(mcpProfile.status, 200);
    const profData = JSON.parse(mcpProfile.body.result!.content![0].text);
    assert.equal(profData.profile.name, "Bharadwaj Rao");
    assert.equal(profData.profile.city, "Hyderabad");
  });
});

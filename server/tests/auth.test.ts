import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/index.js";
import { store } from "../src/lib/store.js";

let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let baseUrl = "";

function cookieFrom(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
}

async function request(path: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = {};
  }
  return { status: res.status, json, cookie: cookieFrom(res), text };
}

before(async () => {
  // The local .env may hold real Gmail/Resend credentials; tests must never
  // send real email or depend on a provider being configured.
  delete process.env.GMAIL_USER;
  delete process.env.GMAIL_APP_PASSWORD;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;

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

describe("Real account authentication", () => {
  const email = `test-${Date.now()}@example.com`;
  const password = "SuperSecret123!";
  let cookie = "";
  let userId = "";
  let token = "";

  it("rejects /api/auth/me when not signed in", async () => {
    const res = await request("/api/auth/me");
    assert.equal(res.status, 401);
  });

  it("registers an account with a hashed password, session cookie and MCP token", async () => {
    const res = await request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Priya Nair",
        email,
        password,
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 350,
      }),
    });
    assert.equal(res.status, 201);
    assert.match(res.cookie, /^twiggy_session=/);
    const profile = res.json.profile as { id: string; email: string; name: string };
    userId = profile.id;
    cookie = res.cookie;
    token = String(res.json.token);
    assert.equal(profile.email, email);
    assert.equal(profile.name, "Priya Nair");
    assert.ok(token.startsWith("twg_"));
  });

  it("does not expose password_hash in the profile", async () => {
    const res = await request("/api/auth/me", { headers: { Cookie: cookie } });
    assert.equal(res.status, 200);
    const profile = res.json.profile as Record<string, unknown>;
    assert.equal(profile.email, email);
    assert.equal(profile.password_hash, undefined);
    assert.equal(res.json.email_verified, false);
  });

  it("scopes cart and chat to the signed-in session", async () => {
    const add = await request("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ dish_id: "D0001", quantity: 1 }),
    });
    assert.equal(add.status, 200);
    const cart = add.json.cart as { user_id: string; item_count: number };
    assert.equal(cart.user_id, userId);
    assert.equal(cart.item_count, 1);

    // Even when another user_id is supplied in the body, the session wins.
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ message: "what is biryani?", user_id: "u_kabir" }),
    });
    assert.equal(chat.status, 200);
    const stream = await chat.text();
    assert.match(stream, /event: token/);
  });

  it("signs out and rejects wrong passwords", async () => {
    const out = await request("/api/auth/logout", {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(out.status, 200);
    const afterOut = await request("/api/auth/me", { headers: { Cookie: cookie } });
    assert.equal(afterOut.status, 401);

    const wrong = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "WrongPassword!" }),
    });
    assert.equal(wrong.status, 401);

    const good = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(good.status, 200);
    assert.match(good.cookie, /^twiggy_session=/);
    cookie = good.cookie;
  });

  it("issues a single-use password reset token and invalidates old sessions", async () => {
    const forgot = await request("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    assert.equal(forgot.status, 200);
    const link = forgot.json.dev_reset_link as string | undefined;
    assert.ok(link, "local dev should expose a reset link when Resend is unset");
    const resetToken = new URL(link).searchParams.get("reset")!;

    const reset = await request("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken, password: "NewSecret456!" }),
    });
    assert.equal(reset.status, 200);

    // Old session was revoked on password reset
    const oldMe = await request("/api/auth/me", { headers: { Cookie: cookie } });
    assert.equal(oldMe.status, 401);

    // Replay of the same token fails
    const replay = await request("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken, password: "AnotherSecret789" }),
    });
    assert.equal(replay.status, 400);

    const login = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "NewSecret456!" }),
    });
    assert.equal(login.status, 200);
    cookie = login.cookie;
  });

  it("verifies email via a one-time link", async () => {
    const resend = await request("/api/auth/resend-verification", {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(resend.status, 200);
    const link = resend.json.dev_verification_link as string | undefined;
    assert.ok(link);
    const verifyToken = new URL(link).searchParams.get("verify")!;

    const verified = await request("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: verifyToken }),
    });
    assert.equal(verified.status, 200);

    const me = await request("/api/auth/me", { headers: { Cookie: cookie } });
    assert.equal(me.json.email_verified, true);
  });

  it("scopes the MCP bearer token to this account", async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_user_profile", arguments: {} },
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { result: { content: Array<{ text: string }> } };
    const data = JSON.parse(body.result.content[0].text);
    assert.equal(data.profile.id, userId);
  });

  it("allows guest browsing without saving to database or exposing real emails in /api/users", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_ephemeral_01",
    };
    const prof = await request("/api/profile", { headers: guestHeaders });
    assert.equal(prof.status, 200);
    assert.equal((prof.json.profile as { id: string }).id, "guest_test_ephemeral_01");

    const add = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: "D0001", quantity: 1 }),
    });
    assert.equal(add.status, 200);
    assert.equal((add.json.cart as { item_count: number }).item_count, 1);

    const { getAuthDb } = await import("../src/lib/db.js");
    assert.equal(await getAuthDb().getAccountById("guest_test_ephemeral_01"), null);

    const usersRes = await request("/api/users");
    const listed = usersRes.json.users as Array<{ email: string }>;
    assert.ok(listed.every((u) => u.email.endsWith("@twiggy.demo")));
  });

  it("keeps unlimited dishes from multiple restaurants and stacks repeated dishes", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_multi_cart",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });

    const d1 = store.dishMap.get("D0001")!;
    const sameRestDishes = (store.dishesByRestaurant.get(d1.restaurant_id) ?? []).filter(
      (d) => d.id !== d1.id && d.veg_type === "veg" && d.allergens.length === 0
    );
    assert.ok(sameRestDishes.length >= 2, "Need at least 2 other safe dishes at R001");
    const [d2] = sameRestDishes;

    type CartBody = {
      restaurant_id: string;
      restaurant_ids: string[];
      restaurant_name: string;
      is_multi_restaurant: boolean;
      item_count: number;
      items: Array<{ dish_id: string; quantity: number; line_total: number }>;
      pricing: { subtotal: number; delivery_fee: number };
    };

    // Selecting the same dish twice stacks its quantity.
    await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 1 }),
    });
    await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 1 }),
    });
    const stackedRes = await request("/api/cart", { headers: guestHeaders });
    const cStacked = stackedRes.json as CartBody;
    assert.equal(cStacked.items.length, 1);
    assert.equal(cStacked.item_count, 2);
    assert.equal(cStacked.items[0].dish_id, d1.id);
    assert.equal(cStacked.items[0].quantity, 2);
    assert.equal(cStacked.items[0].line_total, d1.price * 2);

    // A second dish from the same restaurant is kept alongside the first.
    const second = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d2.id, quantity: 2 }),
    });
    assert.equal(second.status, 200);
    const cTwo = second.json.cart as CartBody;
    assert.equal(cTwo.items.length, 2);
    assert.equal(cTwo.item_count, 4);
    assert.equal(cTwo.is_multi_restaurant, false);

    // Another local restaurant's dish is added too (multi-restaurant cart).
    const otherLocalDish = store.dishes.find((d) => {
      const r = store.restaurantMap.get(d.restaurant_id);
      return (
        r &&
        r.city === "Bengaluru" &&
        r.is_open &&
        d.restaurant_id !== d1.restaurant_id &&
        d.veg_type === "veg" &&
        d.allergens.length === 0
      );
    });
    assert.ok(otherLocalDish, "Need an open safe dish from another Bengaluru restaurant");
    const multiRes = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: otherLocalDish.id, quantity: 1 }),
    });
    assert.equal(multiRes.status, 200);
    const cMulti = multiRes.json.cart as CartBody;
    assert.equal(cMulti.items.length, 3);
    assert.equal(cMulti.item_count, 5);
    assert.equal(cMulti.is_multi_restaurant, true);
    assert.equal(cMulti.restaurant_ids.length, 2);
    assert.ok(cMulti.restaurant_ids.includes(d1.restaurant_id));
    assert.ok(cMulti.restaurant_ids.includes(otherLocalDish.restaurant_id));
    // Earlier items were not replaced.
    assert.equal(
      cMulti.items.find((i) => i.dish_id === d1.id)?.quantity,
      2
    );
    assert.equal(
      cMulti.items.find((i) => i.dish_id === d2.id)?.quantity,
      2
    );
    // Each local restaurant group is charged ₹29 delivery when its subtotal is below ₹500.
    const firstGroupSubtotal = d1.price * 2 + d2.price * 2;
    const expectedLocalDelivery =
      (firstGroupSubtotal >= 500 ? 0 : 29) + (otherLocalDish.price >= 500 ? 0 : 29);
    assert.equal(cMulti.pricing.delivery_fee, expectedLocalDelivery);

    // Quantities above the old 50 cap are allowed (no arbitrary cap).
    const big = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 60 }),
    });
    assert.equal(big.status, 200);
    const cBig = big.json.cart as CartBody;
    assert.equal(cBig.items.find((i) => i.dish_id === d1.id)?.quantity, 62);
  });

  it("waives local delivery at ₹500 per restaurant (not on the whole cart total)", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_free_delivery",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });

    type FreeDeliveryCart = {
      pricing: {
        subtotal: number;
        delivery_fee: number;
        free_delivery_threshold: number;
        amount_for_free_delivery: number;
      };
    };

    const d1 = store.dishMap.get("D0001")!; // ₹343 at R001, Bengaluru
    assert.ok(d1.price < 500, "D0001 should be below the free-delivery threshold");

    // ₹343 at one restaurant → ₹29 delivery, ₹157 more needed for free delivery.
    const below = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 1 }),
    });
    const cBelow = below.json.cart as FreeDeliveryCart;
    assert.equal(cBelow.pricing.free_delivery_threshold, 500);
    assert.equal(cBelow.pricing.delivery_fee, 29);
    assert.equal(cBelow.pricing.amount_for_free_delivery, 500 - d1.price);

    // Same restaurant reaches ₹686 (≥ ₹500) → delivery is FREE.
    const above = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 1 }),
    });
    const cAbove = above.json.cart as FreeDeliveryCart;
    assert.ok(cAbove.pricing.subtotal >= 500);
    assert.equal(cAbove.pricing.delivery_fee, 0);
    assert.equal(cAbove.pricing.amount_for_free_delivery, 0);

    // Two restaurants each under ₹500: whole-cart subtotal is above ₹500, but
    // each restaurant is still charged ₹29 because the waiver is per restaurant.
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });
    const otherDish = store.dishes.find((d) => {
      const r = store.restaurantMap.get(d.restaurant_id);
      return (
        r &&
        r.city === "Bengaluru" &&
        r.is_open &&
        d.restaurant_id !== d1.restaurant_id &&
        d.veg_type === "veg" &&
        d.allergens.length === 0 &&
        d.price < 500 &&
        d1.price + d.price >= 500
      );
    });
    assert.ok(otherDish, "Need a second Bengaluru restaurant dish under ₹500");
    await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 1 }),
    });
    const mixed = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: otherDish.id, quantity: 1 }),
    });
    const cMixed = mixed.json.cart as FreeDeliveryCart;
    assert.ok(cMixed.pricing.subtotal >= 500);
    assert.equal(cMixed.pricing.delivery_fee, 58);
    assert.equal(
      cMixed.pricing.amount_for_free_delivery,
      Math.min(500 - d1.price, 500 - otherDish.price)
    );
  });

  it("charges distance-based interstate delivery and requires explicit 'I proceed' confirmation", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_interstate_cart",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });

    // Bengaluru guest ordering a safe dish from an open Delhi restaurant.
    const delhiDish = store.dishes.find((d) => {
      const r = store.restaurantMap.get(d.restaurant_id);
      return (
        r &&
        r.city === "Delhi" &&
        r.is_open &&
        d.veg_type === "veg" &&
        d.allergens.length === 0
      );
    });
    assert.ok(delhiDish, "Need an open safe Delhi dish");

    type InterstateCart = {
      interstate: boolean;
      interstate_warnings: string[];
      restaurant_ids: string[];
      item_count: number;
      items: Array<{ dish_id: string; quantity: number }>;
      pricing: {
        subtotal: number;
        delivery_fee: number;
        standard_delivery_fee: number;
        interstate_delivery_fee: number;
        total: number;
      };
    };

    // Without explicit confirmation: paused with warning, fee, distance and states.
    const blocked = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: delhiDish.id, quantity: 1 }),
    });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.json.error_code, "INTERSTATE_CONFIRM_REQUIRED");
    const interstate = blocked.json.interstate as {
      from_state: string;
      to_state: string;
      distance_km: number;
      delivery_fee: number;
      warning: string;
    };
    assert.equal(interstate.from_state, "Delhi");
    assert.equal(interstate.to_state, "Karnataka");
    assert.ok(interstate.distance_km > 1000, "Delhi to Bengaluru should be > 1000 km");
    const expectedFee = Math.max(99, Math.round(interstate.distance_km * 1.5));
    assert.equal(interstate.delivery_fee, expectedFee);
    assert.match(interstate.warning, /taste and hotness will be reduced/i);
    const emptyAfterBlock = await request("/api/cart", { headers: guestHeaders });
    assert.equal((emptyAfterBlock.json as InterstateCart).item_count, 0);

    // After explicit confirmation ("I proceed"), the dish is added with the fee.
    const confirmedAdd = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({
        dish_id: delhiDish.id,
        quantity: 1,
        interstate_confirmed: true,
      }),
    });
    assert.equal(confirmedAdd.status, 200);
    const cInter = confirmedAdd.json.cart as InterstateCart;
    assert.equal(cInter.interstate, true);
    assert.equal(cInter.interstate_warnings.length, 1);
    assert.match(cInter.interstate_warnings[0], /taste and hotness will be reduced/i);
    assert.equal(cInter.pricing.interstate_delivery_fee, expectedFee);
    assert.equal(cInter.pricing.delivery_fee, expectedFee);

    // Add a local dish from another restaurant: cart mixes both groups.
    const localDish = store.dishMap.get("D0001")!;
    const mixedRes = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: localDish.id, quantity: 1 }),
    });
    assert.equal(mixedRes.status, 200);
    const cMixed = mixedRes.json.cart as InterstateCart;
    assert.equal(cMixed.restaurant_ids.length, 2);
    assert.equal(cMixed.pricing.interstate_delivery_fee, expectedFee);
    assert.equal(cMixed.pricing.delivery_fee, expectedFee + 29);

    // Interstate fee is never waived by the local free-delivery threshold.
    const bulkLocal = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: localDish.id, quantity: 10 }),
    });
    assert.equal(bulkLocal.status, 200);
    const cBulk = bulkLocal.json.cart as InterstateCart;
    assert.ok(cBulk.pricing.subtotal >= 500);
    assert.equal(cBulk.pricing.standard_delivery_fee, 0);
    assert.equal(cBulk.pricing.interstate_delivery_fee, expectedFee);
    assert.equal(cBulk.pricing.delivery_fee, expectedFee);

    // Checkout quote carries the warning + interstate confirmation requirement.
    const prep = await request("/api/orders/prepare", {
      method: "POST",
      headers: guestHeaders,
    });
    assert.equal(prep.status, 200);
    const quote = prep.json.quote as {
      confirmation_token: string;
      requires_interstate_confirm: boolean;
      interstate_warnings: string[];
      interstate: boolean;
      restaurant_ids: string[];
    };
    assert.equal(quote.requires_interstate_confirm, true);
    assert.equal(quote.interstate, true);
    assert.match(quote.interstate_warnings[0], /taste and hotness will be reduced/i);
    assert.equal(quote.restaurant_ids.length, 2);

    // Placing without interstate_confirmed is blocked even with a valid quote.
    const blockedPlace = await request("/api/orders", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({
        confirmation_token: quote.confirmation_token,
        user_confirmed: true,
        high_value_confirmed: true,
      }),
    });
    assert.equal(blockedPlace.status, 400);
    assert.equal(blockedPlace.json.error_code, "INTERSTATE_CONFIRM_REQUIRED");

    // Explicit "I proceed" places the multi-restaurant interstate order.
    const placed = await request("/api/orders", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({
        confirmation_token: quote.confirmation_token,
        user_confirmed: true,
        high_value_confirmed: true,
        interstate_confirmed: true,
      }),
    });
    assert.equal(placed.status, 200);
    const order = placed.json.order as {
      restaurant_ids: string[];
      interstate: boolean;
      items: unknown[];
    };
    assert.equal(order.interstate, true);
    assert.equal(order.restaurant_ids.length, 2);
    assert.equal(order.items.length, 2);
  });

  it("pauses interstate dishes in chat until the user says 'I proceed'", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_interstate_chat",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });
    const delhiDish = store.dishes.find((d) => {
      const r = store.restaurantMap.get(d.restaurant_id);
      return (
        r &&
        r.city === "Delhi" &&
        r.is_open &&
        d.veg_type === "veg" &&
        d.allergens.length === 0
      );
    })!;

    const ask = "order " + delhiDish.id;
    const first = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ message: ask, last_dish_ids: [delhiDish.id] }),
    });
    assert.equal(first.status, 200);
    const stream1 = await first.text();
    assert.match(stream1, /event: token/);
    const reply1 = [...stream1.matchAll(/event: token\ndata: (.*)\n\n/g)]
      .map((m) => JSON.parse(m[1]))
      .join("");
    assert.match(reply1, /taste and hotness/i);
    assert.match(reply1, /I proceed/i);
    const cart1 = (await request("/api/cart", { headers: guestHeaders })).json as {
      item_count: number;
    };
    assert.equal(cart1.item_count, 0);

    const second = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ message: "I proceed" }),
    });
    assert.equal(second.status, 200);
    const stream2 = await second.text();
    assert.match(stream2, /event: cart/);
    const cart2 = (await request("/api/cart", { headers: guestHeaders })).json as {
      interstate: boolean;
      item_count: number;
    };
    assert.equal(cart2.interstate, true);
    assert.equal(cart2.item_count, 1);
  });

  it("removes a named cart item through chat", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_chat_remove",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });
    const dish = store.dishMap.get("D0001")!;
    await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: dish.id, quantity: 2 }),
    });

    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ message: `remove ${dish.name} from my cart` }),
    });
    assert.equal(res.status, 200);
    const stream = await res.text();
    const reply = [...stream.matchAll(/event: token\ndata: (.*)\n\n/g)]
      .map((m) => JSON.parse(m[1]))
      .join("");
    assert.match(reply, /Removed/i);
    assert.match(reply, /empty/i);

    const cart = (await request("/api/cart", { headers: guestHeaders })).json as {
      item_count: number;
    };
    assert.equal(cart.item_count, 0);
  });

  it("runs Hinglish and Telugu voice commands through the same cart actions", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_multilingual_voice",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });

    const say = async (message: string, language?: "en" | "hinglish" | "te") => {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ message, ...(language ? { language } : {}) }),
      });
      assert.equal(res.status, 200);
      const stream = await res.text();
      const reply = [...stream.matchAll(/event: token\ndata: (.*)\n\n/g)]
        .map((m) => JSON.parse(m[1]))
        .join("");
      return { stream, reply };
    };
    const cartNow = async () =>
      (await request("/api/cart", { headers: guestHeaders })).json as {
        item_count: number;
        items: Array<{ name: string }>;
      };

    // Hinglish voice command: add masala dosa to the cart.
    const add = await say("masala dosa cart me dalo", "hinglish");
    const afterAdd = await cartNow();
    assert.ok(afterAdd.item_count > 0, add.reply);
    assert.ok(afterAdd.items.every((i) => /masala dosa/i.test(i.name)));
    assert.match(add.stream, /event: confirmation_quote/);

    // Hinglish voice command: show my cart.
    const show = await say("mera cart dikhao", "hinglish");
    assert.match(show.reply, /current cart/i);

    // Telugu script voice command: remove the dish from the cart again.
    const remove = await say("మసాలా దోస కార్ట్ నుండి తీసేయండి", "te");
    assert.match(remove.reply, /Removed/i);
    assert.equal((await cartNow()).item_count, 0);

    // Telugu script voice command: clear cart.
    const clear = await say("నా కార్ట్ ఖాళీ చేయండి", "te");
    assert.match(clear.reply, /cleared your cart/i);

    // Telugu romanised voice command triggers the interstate pause, and a
    // Hinglish "haan proceed karo" confirms it exactly like typed "I proceed".
    const interstate = await say("paneer biryani cart lo veyandi", "te");
    assert.match(interstate.reply, /taste and hotness/i);
    assert.match(interstate.reply, /I proceed/i);
    assert.equal((await cartNow()).item_count, 0);

    const proceed = await say("haan proceed karo", "hinglish");
    assert.match(proceed.stream, /event: cart/);
    const afterProceed = await cartNow();
    assert.ok(afterProceed.item_count > 0);
    assert.ok(
      afterProceed.items.every((i) => /paneer/i.test(i.name) && /biryani/i.test(i.name)),
      `expected paneer biryani, got ${afterProceed.items.map((i) => i.name).join(", ")}`
    );
  });

  it("validates the optional voice language hint on /api/chat", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_language_hint",
    };
    const ok = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ message: "mera cart dikhao", language: "hinglish" }),
    });
    assert.equal(ok.status, 200);
    await ok.text();

    const bad = await request("/api/chat", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ message: "hello", language: "fr" }),
    });
    assert.equal(bad.status, 400);
  });

  it("adds the exact named dish and never substitutes a different dish", async () => {
    const guestHeaders = {
      "Content-Type": "application/json",
      "x-guest-id": "guest_test_exact_dish",
    };
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });

    const chat = async (message: string) => {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ message }),
      });
      const stream = await res.text();
      return [...stream.matchAll(/event: token\ndata: (.*)\n\n/g)]
        .map((m) => JSON.parse(m[1]))
        .join("");
    };

    // "masala dosa" exists in Bengaluru → the staged dish must actually be one.
    await chat("add masala dosa to the cart");
    const cart = (await request("/api/cart", { headers: guestHeaders })).json as {
      items: Array<{ name: string }>;
    };
    assert.ok(cart.items.length > 0);
    assert.ok(
      cart.items.every((i) => {
        const name = i.name.toLowerCase();
        return name.includes("masala") && name.includes("dosa");
      }),
      `expected a masala dosa, got ${cart.items.map((i) => i.name).join(", ")}`
    );

    // "paneer biryani" does not exist in Bengaluru. It must NOT silently add
    // another paneer dish; it looks elsewhere and asks for interstate consent.
    await request("/api/cart", { method: "DELETE", headers: guestHeaders });
    const reply = await chat("add paneer biryani to the cart");
    assert.match(reply, /I proceed/i);
    const cartAfter = (await request("/api/cart", { headers: guestHeaders })).json as {
      item_count: number;
    };
    assert.equal(cartAfter.item_count, 0);

    const proceed = await chat("I proceed");
    assert.match(proceed, /paneer biryani/i);
    const cartFinal = (await request("/api/cart", { headers: guestHeaders })).json as {
      items: Array<{ name: string }>;
    };
    assert.ok(cartFinal.items.length > 0);
    assert.ok(
      cartFinal.items.every((i) => /paneer/i.test(i.name) && /biryani/i.test(i.name)),
      `expected paneer biryani, got ${cartFinal.items.map((i) => i.name).join(", ")}`
    );
  });

  it("reports unclear or mis-typed emails clearly on login and forgot-password", async () => {
    const typo = await request("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "someone@gmial.com" }),
    });
    assert.equal(typo.status, 400);
    assert.match(String(typo.json.error), /Did you mean someone@gmail\.com\?/);

    const invalid = await request("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });
    assert.equal(invalid.status, 400);
    assert.match(String(invalid.json.error), /valid email address/i);

    const missing = await request("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody-here-xyz@gmail.com" }),
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.json.code, "EMAIL_NOT_FOUND");
    assert.match(String(missing.json.error), /No account found/i);

    const wrongLoginEmail = await request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody-here-xyz@gmail.com", password: "Whatever123!" }),
    });
    assert.equal(wrongLoginEmail.status, 404);
    assert.match(String(wrongLoginEmail.json.error), /No account found/i);
  });
});

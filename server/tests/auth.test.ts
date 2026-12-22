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
      body: JSON.stringify({ dish_id: "D0001", quantity: 1, allow_switch_restaurant: true }),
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

  it("stacks same-dish quantities, keeps multiple dishes from the same restaurant, and gates switching restaurants", async () => {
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
    const [d2, d3] = sameRestDishes;

    // Add D0001 three times -> qty should stack to 3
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
    const third = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 1 }),
    });
    const c1 = third.json.cart as {
      item_count: number;
      items: Array<{ dish_id: string; quantity: number; line_total: number }>;
    };
    assert.equal(c1.items.length, 1);
    assert.equal(c1.item_count, 3);
    assert.equal(c1.items[0].dish_id, d1.id);
    assert.equal(c1.items[0].quantity, 3);
    assert.equal(c1.items[0].line_total, d1.price * 3);

    // Add 2 other safe dishes from the SAME restaurant -> all 3 dishes stay in cart
    await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d2.id, quantity: 1 }),
    });
    const multi = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d3.id, quantity: 1 }),
    });
    const cMulti = multi.json.cart as { item_count: number; items: Array<{ dish_id: string }> };
    assert.equal(cMulti.items.length, 3);
    assert.equal(cMulti.item_count, 5);

    // Exceeding max qty 50 must fail cleanly without corrupting the cart
    const overMax = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: d1.id, quantity: 48 }),
    });
    assert.equal(overMax.status, 400);
    assert.equal(overMax.json.error_code, "INVALID_QUANTITY");

    // Adding a dish from a DIFFERENT open restaurant without confirmation must be blocked
    const otherDish = store.dishes.find(
      (d) =>
        d.restaurant_id !== d1.restaurant_id &&
        d.veg_type === "veg" &&
        d.allergens.length === 0 &&
        store.restaurantMap.get(d.restaurant_id)?.is_open
    )!;
    const blocked = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({ dish_id: otherDish.id, quantity: 1 }),
    });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.json.error_code, "DIFFERENT_RESTAURANT");
    const stillCart = blocked.json.cart as { items: Array<{ dish_id: string }> };
    assert.equal(stillCart.items.length, 3);

    // Confirming switch replaces cart with the new restaurant's dish
    const switched = await request("/api/cart/items", {
      method: "POST",
      headers: guestHeaders,
      body: JSON.stringify({
        dish_id: otherDish.id,
        quantity: 1,
        allow_switch_restaurant: true,
      }),
    });
    assert.equal(switched.status, 200);
    const cSwitched = switched.json.cart as {
      restaurant_id: string;
      item_count: number;
      items: Array<{ dish_id: string }>;
    };
    assert.equal(cSwitched.restaurant_id, otherDish.restaurant_id);
    assert.equal(cSwitched.items.length, 1);
    assert.equal(cSwitched.item_count, 1);
    assert.equal(cSwitched.items[0].dish_id, otherDish.id);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseUserIntent } from "../src/agent/genie.js";
import { getAllowedOrigins, getLlmMode, resolveGeminiModel } from "../src/lib/config.js";

describe("Genie intent parsing", () => {
  it("recognizes direct cart and checkout actions", () => {
    assert.equal(parseUserIntent("show my cart", false).action, "show_cart");
    assert.equal(parseUserIntent("clear my cart", true).action, "clear_cart");
    assert.equal(parseUserIntent("checkout", true).action, "checkout");
  });

  it("asks a clarifying question for vague prompts", () => {
    assert.equal(parseUserIntent("something nice", false).action, "clarify");
    assert.equal(parseUserIntent("make it two", false).action, "clarify");
  });

  it("extracts quantity, budget, ETA and spice constraints", () => {
    const intent = parseUserIntent(
      "order two spicy dosas under 300 within 20 minutes",
      false
    );
    assert.equal(intent.quantity, 2);
    assert.equal(intent.max_price, 300);
    assert.equal(intent.max_eta_minutes, 20);
    assert.equal(intent.min_spice, 3);
  });

  it("maps dietary and allergen exclusions", () => {
    const intent = parseUserIntent("jain lunch without dairy, no peanuts", false);
    assert.equal(intent.jain_only, true);
    assert.ok(intent.exclude_allergens.includes("dairy"));
    assert.ok(intent.exclude_allergens.includes("peanut"));
  });

  it("flags explicit allergen conflicts before searching", () => {
    assert.equal(
      parseUserIntent("I want prawn curry", false).explicit_dish_risk,
      "shellfish"
    );
    assert.equal(
      parseUserIntent("egg fried rice please", false).explicit_dish_risk,
      "egg"
    );
  });

  it("extracts restaurant references by ID and by name", () => {
    assert.equal(
      parseUserIntent("show menu from R007", false).restaurant_ref,
      "R007"
    );
    assert.equal(
      parseUserIntent("from Spice House 7 whatever they recommend", false)
        .restaurant_ref,
      "Spice House 7"
    );
  });

  it("recognizes order tracking and history actions", () => {
    assert.equal(parseUserIntent("track my order", false).action, "track_order");
    assert.equal(parseUserIntent("list my orders", false).action, "list_orders");
  });
});

describe("Environment configuration", () => {
  it("defaults to the deterministic agent and safe CORS defaults", () => {
    const keys = ["GEMINI_API_KEY", "OPENAI_API_KEY", "CORS_ORIGIN"] as const;
    const saved = keys.map((key) => process.env[key]);
    try {
      for (const key of keys) delete process.env[key];
      assert.equal(getLlmMode(), "deterministic-safe-agent");
      assert.equal(getAllowedOrigins(), null);
    } finally {
      keys.forEach((key, i) => {
        const value = saved[i];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      });
    }
  });

  it("resolves retired Gemini model ids to the current default", () => {
    const saved = process.env.GEMINI_MODEL;
    try {
      for (const retired of [
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.5-pro",
      ]) {
        process.env.GEMINI_MODEL = retired;
        assert.equal(resolveGeminiModel(), "gemini-3.5-flash-lite", retired);
      }
      process.env.GEMINI_MODEL = "";
      assert.equal(resolveGeminiModel(), "gemini-3.5-flash-lite");
      process.env.GEMINI_MODEL = "gemini-3.1-flash-lite";
      assert.equal(resolveGeminiModel(), "gemini-3.1-flash-lite");
    } finally {
      if (saved === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = saved;
    }
  });

  it("parses a comma-separated CORS allowlist", () => {
    const saved = process.env.CORS_ORIGIN;
    try {
      process.env.CORS_ORIGIN =
        "https://app.example.com/, https://admin.example.com";
      assert.deepEqual(getAllowedOrigins(), [
        "https://app.example.com",
        "https://admin.example.com",
      ]);
    } finally {
      if (saved === undefined) delete process.env.CORS_ORIGIN;
      else process.env.CORS_ORIGIN = saved;
    }
  });
});

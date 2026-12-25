import type {
  Allergen,
  CartView,
  City,
  ConfirmationQuote,
  Diet,
  DietConflictOffer,
  Dish,
  McpInfo,
  McpToolMeta,
  Order,
  Restaurant,
  SecurityAlert,
  ToolTrace,
  UserProfile,
} from "../types";

export interface AuthMeResponse {
  profile: UserProfile;
  active_address?: import("../types").SavedAddress;
  mcp_token_preview: string;
  email_verified: boolean;
  provider: "password" | "google";
  is_guest?: boolean;
  dev_verification_link?: string;
  auth_config: AuthConfig;
}

export interface AuthConfig {
  google_enabled: boolean;
  email_enabled?: boolean;
  email_provider?: "gmail" | "smtp" | "resend" | null;
}

/** Ephemeral per-page-load guest id: memory only, never stored on disk or in the database. */
let guestId: string | null = null;
function getGuestId(): string {
  if (!guestId) {
    guestId = `guest_${newId().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)}`;
  }
  return guestId;
}

function resetGuestId(): void {
  guestId = `guest_${newId().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)}`;
}

function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}${Math.random().toString(36).slice(2)}`
  );
}

function headersWithGuest(init?: RequestInit): HeadersInit {
  return {
    "Content-Type": "application/json",
    "x-guest-id": getGuestId(),
    ...(init?.headers ?? {}),
  };
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, data: Record<string, unknown>, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: headersWithGuest(init),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      typeof data?.error === "string" ? data.error : `Request failed (${res.status})`,
      data && typeof data === "object" ? (data as Record<string, unknown>) : {},
      res.status
    );
  }
  return data as T;
}

export const api = {
  resetGuestId,
  // Real account authentication (HTTP-only session cookie)
  getAuthConfig: () =>
    fetch("/api/auth/config", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => d as AuthConfig),

  getMe: () => req<AuthMeResponse>("/api/auth/me"),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget?: number | null;
  }) =>
    req<AuthMeResponse & { ok: boolean; token: string; dev_verification_link?: string }>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  login: (payload: { email: string; password: string }) =>
    req<AuthMeResponse & { ok: boolean; token: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  forgotPassword: (email: string) =>
    req<{
      ok: boolean;
      message: string;
      dev_reset_link?: string;
      preview_url?: string;
    }>(
      "/api/auth/forgot-password",
      { method: "POST", body: JSON.stringify({ email }) }
    ),

  resetPassword: (token: string, password: string) =>
    req<{ ok: boolean; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),

  verifyEmail: (token: string) =>
    req<{ ok: boolean; email_verified: boolean }>("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  resendVerification: () =>
    req<{ ok: boolean; dev_verification_link?: string }>(
      "/api/auth/resend-verification",
      { method: "POST" }
    ),

  // Profile & commerce
  getProfile: () => req<{ profile: UserProfile }>("/api/profile"),

  updateProfile: (patch: {
    diet?: Diet;
    allergens?: Allergen[];
    city?: City;
    budget?: number | null;
    active_address_id?: string;
  }) =>
    req<{ profile: UserProfile; cart: CartView }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  getCart: () => req<CartView>("/api/cart"),

  addToCart: (
    dish_id: string,
    quantity = 1,
    options: { interstate_confirmed?: boolean } = {}
  ) =>
    req<{
      ok: boolean;
      cart: CartView;
      error?: string;
      error_code?: string;
      interstate?: import("../types").InterstateChargeInfo;
    }>("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({
        dish_id,
        quantity,
        interstate_confirmed: options.interstate_confirmed,
      }),
    }),

  updateCartItem: (dish_id: string, quantity: number) =>
    req<{ ok: boolean; cart: CartView }>(
      `/api/cart/items/${encodeURIComponent(dish_id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      }
    ),

  clearCart: () =>
    req<{ ok: boolean; cart: CartView }>("/api/cart", { method: "DELETE" }),

  prepareOrder: () =>
    req<{ ok: boolean; quote: ConfirmationQuote }>("/api/orders/prepare", {
      method: "POST",
    }),

  placeOrder: (payload: {
    confirmation_token: string;
    user_confirmed: boolean;
    high_value_confirmed?: boolean;
    interstate_confirmed?: boolean;
    idempotency_key?: string;
  }) =>
    req<{ ok: boolean; order: Order }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listOrders: () => req<{ count: number; orders: Order[] }>("/api/orders"),

  advanceOrder: (orderId: string) =>
    req<{ ok: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/advance`,
      { method: "POST" }
    ),

  toggleOrderSim: (orderId: string) =>
    req<{ ok: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/toggle-sim`,
      { method: "POST" }
    ),

  cancelOrder: (orderId: string) =>
    req<{ ok: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/cancel`,
      { method: "POST" }
    ),

  searchRestaurants: (params: { city?: City; q?: string }) => {
    const qs = new URLSearchParams();
    if (params.city) qs.set("city", params.city);
    if (params.q) qs.set("q", params.q);
    return req<{ count: number; restaurants: Restaurant[] }>(
      `/api/restaurants?${qs.toString()}`
    );
  },

  getMenu: (restaurantId: string, respectProfile = true) =>
    req<{
      restaurant: Restaurant;
      dishes: Dish[];
      total_dishes: number;
      hidden_by_safety: number;
    }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?respect_profile=${respectProfile}`
    ),

  getFeaturedDishes: (city?: City) => {
    const qs = new URLSearchParams({ limit: "6" });
    if (city) qs.set("city", city);
    return req<{ dishes: Dish[]; total_safe_matches: number }>(
      `/api/dishes?${qs.toString()}`
    );
  },

  getMcpInfo: () => req<McpInfo>("/api/mcp/info"),

  getMcpTools: () =>
    fetch("/api/mcp/tools", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => d.tools as McpToolMeta[]),

  rotateMcpToken: () =>
    req<{ token: string }>("/api/mcp/rotate-token", {
      method: "POST",
    }),
};

export interface StreamHandlers {
  onToken: (chunk: string) => void;
  onToolStart: (payload: {
    call_id: string;
    tool: string;
    args: Record<string, unknown>;
  }) => void;
  onToolEnd: (payload: { call_id: string; trace: ToolTrace }) => void;
  onDishes: (dishes: Dish[]) => void;
  onRestaurants: (restaurants: Restaurant[]) => void;
  onConfirmationQuote: (quote: ConfirmationQuote) => void;
  onDietConflict?: (conflict: DietConflictOffer) => void;
  onProfile?: (profile: UserProfile) => void;
  onOrder: (order: Order) => void;
  onCart: (cart: CartView) => void;
  onSecurityAlert: (alert: SecurityAlert) => void;
  onDone: () => void;
  onError: (msg: string) => void;
}

export async function streamChat(
  message: string,
  handlers: StreamHandlers,
  context?: {
    history?: Array<{ role: "user" | "assistant"; content: string }>;
    last_dish_ids?: string[];
    language?: "en" | "hinglish" | "te";
  }
): Promise<void> {
  const res = await fetch("/api/chat", {
    method: "POST",
    credentials: "include",
    headers: headersWithGuest(),
    body: JSON.stringify({
      message,
      history: context?.history,
      last_dish_ids: context?.last_dish_ids,
      language: context?.language,
    }),
  });

  if (!res.ok || !res.body) {
    handlers.onError(`Chat request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    let payload: unknown;
    try {
      payload = JSON.parse(dataLines.join("\n"));
    } catch {
      payload = dataLines.join("\n");
    }

    switch (eventName) {
      case "token":
        handlers.onToken(String(payload));
        break;
      case "tool_start":
        handlers.onToolStart(
          payload as { call_id: string; tool: string; args: Record<string, unknown> }
        );
        break;
      case "tool_end":
        handlers.onToolEnd(payload as { call_id: string; trace: ToolTrace });
        break;
      case "dishes":
        handlers.onDishes(payload as Dish[]);
        break;
      case "restaurants":
        handlers.onRestaurants(payload as Restaurant[]);
        break;
      case "confirmation_quote":
        handlers.onConfirmationQuote(payload as ConfirmationQuote);
        break;
      case "diet_conflict":
        handlers.onDietConflict?.(payload as DietConflictOffer);
        break;
      case "profile":
        handlers.onProfile?.(payload as UserProfile);
        break;
      case "order":
        handlers.onOrder(payload as Order);
        break;
      case "cart":
        handlers.onCart(payload as CartView);
        break;
      case "security_alert":
        handlers.onSecurityAlert(payload as SecurityAlert);
        break;
      case "done":
        handlers.onDone();
        break;
      case "error":
        handlers.onError((payload as { message?: string })?.message || "Agent error");
        break;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      if (part.trim()) dispatchBlock(part);
    }
  }
  if (buffer.trim()) dispatchBlock(buffer);
}

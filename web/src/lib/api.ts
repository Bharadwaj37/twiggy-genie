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
  SecurityLogResponse,
  ToolTrace,
  UserProfile,
} from "../types";

async function req<T>(
  path: string,
  userId: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-user-id": userId,
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  listUsers: () =>
    fetch("/api/users")
      .then((r) => r.json())
      .then((d) => d.users as UserProfile[]),

  createUser: (payload: {
    name: string;
    email?: string;
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget?: number | null;
  }) =>
    fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(async (r) => {
      const data = await r.json();
      if (!r.ok) throw new Error("Could not create account");
      return data as { ok: boolean; profile: UserProfile; token: string };
    }),

  getProfile: (userId: string) =>
    req<{ profile: UserProfile }>("/api/profile", userId),

  updateProfile: (
    userId: string,
    patch: {
      diet?: Diet;
      allergens?: Allergen[];
      city?: City;
      budget?: number | null;
      active_address_id?: string;
    }
  ) =>
    req<{ profile: UserProfile; cart: CartView }>("/api/profile", userId, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  getCart: (userId: string) => req<CartView>("/api/cart", userId),

  addToCart: (
    userId: string,
    dish_id: string,
    quantity = 1,
    allow_switch_restaurant = false
  ) =>
    req<{ ok: boolean; cart: CartView; error?: string }>(
      "/api/cart/items",
      userId,
      {
        method: "POST",
        body: JSON.stringify({ dish_id, quantity, allow_switch_restaurant }),
      }
    ),

  updateCartItem: (userId: string, dish_id: string, quantity: number) =>
    req<{ ok: boolean; cart: CartView }>(
      `/api/cart/items/${encodeURIComponent(dish_id)}`,
      userId,
      {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      }
    ),

  clearCart: (userId: string) =>
    req<{ ok: boolean; cart: CartView }>("/api/cart", userId, {
      method: "DELETE",
    }),

  prepareOrder: (userId: string) =>
    req<{ ok: boolean; quote: ConfirmationQuote }>(
      "/api/orders/prepare",
      userId,
      { method: "POST" }
    ),

  placeOrder: (
    userId: string,
    payload: {
      confirmation_token: string;
      user_confirmed: boolean;
      high_value_confirmed?: boolean;
      idempotency_key?: string;
    }
  ) =>
    req<{ ok: boolean; order: Order }>("/api/orders", userId, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listOrders: (userId: string) =>
    req<{ count: number; orders: Order[] }>("/api/orders", userId),

  advanceOrder: (userId: string, orderId: string) =>
    req<{ ok: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/advance`,
      userId,
      { method: "POST" }
    ),

  toggleOrderSim: (userId: string, orderId: string) =>
    req<{ ok: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/toggle-sim`,
      userId,
      { method: "POST" }
    ),

  cancelOrder: (userId: string, orderId: string) =>
    req<{ ok: boolean; order: Order }>(
      `/api/orders/${encodeURIComponent(orderId)}/cancel`,
      userId,
      { method: "POST" }
    ),

  searchRestaurants: (userId: string, params: { city?: City; q?: string }) => {
    const qs = new URLSearchParams();
    if (params.city) qs.set("city", params.city);
    if (params.q) qs.set("q", params.q);
    return req<{ count: number; restaurants: Restaurant[] }>(
      `/api/restaurants?${qs.toString()}`,
      userId
    );
  },

  getMenu: (userId: string, restaurantId: string, respectProfile = true) =>
    req<{
      restaurant: Restaurant;
      dishes: Dish[];
      total_dishes: number;
      hidden_by_safety: number;
    }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?respect_profile=${respectProfile}`,
      userId
    ),

  getFeaturedDishes: (userId: string, city?: City) => {
    const qs = new URLSearchParams({ limit: "6" });
    if (city) qs.set("city", city);
    return req<{ dishes: Dish[]; total_safe_matches: number }>(
      `/api/dishes?${qs.toString()}`,
      userId
    );
  },

  getMcpInfo: (userId: string) => req<McpInfo>("/api/mcp/info", userId),

  getMcpTools: () =>
    fetch("/api/mcp/tools")
      .then((r) => r.json())
      .then((d) => d.tools as McpToolMeta[]),

  rotateMcpToken: (userId: string) =>
    req<{ token: string }>("/api/mcp/rotate-token", userId, {
      method: "POST",
    }),

  getSecurityLog: () =>
    fetch("/api/demo/security-log").then((r) =>
      r.json()
    ) as Promise<SecurityLogResponse>,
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
  userId: string,
  message: string,
  handlers: StreamHandlers,
  context?: {
    history?: Array<{ role: "user" | "assistant"; content: string }>;
    last_dish_ids?: string[];
  }
): Promise<void> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-user-id": userId,
    },
    body: JSON.stringify({
      message,
      user_id: userId,
      history: context?.history,
      last_dish_ids: context?.last_dish_ids,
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

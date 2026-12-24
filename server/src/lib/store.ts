import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateId, generateMcpToken, sanitizeUntrustedText } from "./security.js";
import type {
  CartItem,
  City,
  DishRaw,
  IntentCase,
  Order,
  OrderStatus,
  Restaurant,
  RestaurantRaw,
  SavedAddress,
  SecurityEvent,
  UserProfile,
} from "./types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDataDir(): string {
  const candidates = [
    path.resolve(__dirname, "../../../data"),
    path.resolve(process.cwd(), "data"),
    path.resolve(process.cwd(), "../data"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "restaurants.json"))) {
      return dir;
    }
  }
  throw new Error(
    `Could not locate dataset directory containing restaurants.json. Checked: ${candidates.join(", ")}`
  );
}

const DEFAULT_ADDRESSES: Record<City, SavedAddress[]> = {
  Bengaluru: [
    {
      id: "addr_blr_home",
      label: "Home",
      line1: "42, 12th Main Road, HAL 2nd Stage",
      area: "Indiranagar",
      city: "Bengaluru",
      lat: 12.9716,
      lng: 77.6412,
    },
    {
      id: "addr_blr_work",
      label: "Office",
      line1: "WeWork Galaxy, Residency Road",
      area: "Ashok Nagar",
      city: "Bengaluru",
      lat: 12.9719,
      lng: 77.6004,
    },
  ],
  Mumbai: [
    {
      id: "addr_bom_home",
      label: "Home",
      line1: "14, Pali Hill Road, Bandra West",
      area: "Bandra West",
      city: "Mumbai",
      lat: 19.0607,
      lng: 72.8266,
    },
    {
      id: "addr_bom_work",
      label: "Office",
      line1: "One BKC, Bandra Kurla Complex",
      area: "BKC",
      city: "Mumbai",
      lat: 19.0672,
      lng: 72.8697,
    },
  ],
  Delhi: [
    {
      id: "addr_del_home",
      label: "Home",
      line1: "B-18, Hauz Khas Enclave",
      area: "Hauz Khas",
      city: "Delhi",
      lat: 28.5494,
      lng: 77.2001,
    },
    {
      id: "addr_del_work",
      label: "Office",
      line1: "Block D, Connaught Place",
      area: "Connaught Place",
      city: "Delhi",
      lat: 28.6315,
      lng: 77.2167,
    },
  ],
  Hyderabad: [
    {
      id: "addr_hyd_home",
      label: "Home",
      line1: "Plot 27, Road No. 12, Banjara Hills",
      area: "Banjara Hills",
      city: "Hyderabad",
      lat: 17.4126,
      lng: 78.4482,
    },
    {
      id: "addr_hyd_work",
      label: "Office",
      line1: "Cyber Towers, HITEC City",
      area: "HITEC City",
      city: "Hyderabad",
      lat: 17.4504,
      lng: 78.3808,
    },
  ],
  Chennai: [
    {
      id: "addr_maa_home",
      label: "Home",
      line1: "9, Khader Nawaz Khan Road",
      area: "Nungambakkam",
      city: "Chennai",
      lat: 13.0604,
      lng: 80.2496,
    },
    {
      id: "addr_maa_work",
      label: "Office",
      line1: "Ramanujan IT City, Taramani",
      area: "Taramani",
      city: "Chennai",
      lat: 12.9896,
      lng: 80.2484,
    },
  ],
  Pune: [
    {
      id: "addr_pnq_home",
      label: "Home",
      line1: "Lane 7, Koregaon Park",
      area: "Koregaon Park",
      city: "Pune",
      lat: 18.5362,
      lng: 73.8939,
    },
    {
      id: "addr_pnq_work",
      label: "Office",
      line1: "EON Free Zone, Kharadi",
      area: "Kharadi",
      city: "Pune",
      lat: 18.5516,
      lng: 73.9518,
    },
  ],
};

function createDemoUsers(): UserProfile[] {
  return [
    {
      id: "u_aarav",
      name: "Aarav Nair",
      email: "aarav@twiggy.demo",
      avatar_initials: "AN",
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 350,
      active_address_id: "addr_blr_home",
      addresses: [
        ...DEFAULT_ADDRESSES.Bengaluru,
        DEFAULT_ADDRESSES.Pune[0],
        DEFAULT_ADDRESSES.Mumbai[0],
      ],
      mcp_token: process.env.DEMO_MCP_TOKEN || "twg_u_aarav_demo_2026",
    },
    {
      id: "u_meera",
      name: "Meera Shah",
      email: "meera@twiggy.demo",
      avatar_initials: "MS",
      diet: "jain",
      allergens: ["gluten"],
      city: "Mumbai",
      budget: 400,
      active_address_id: "addr_bom_home",
      addresses: [...DEFAULT_ADDRESSES.Mumbai, DEFAULT_ADDRESSES.Delhi[0]],
      mcp_token: "twg_u_meera_demo_2026",
    },
    {
      id: "u_kabir",
      name: "Kabir Iyer",
      email: "kabir@twiggy.demo",
      avatar_initials: "KI",
      diet: "nonveg",
      allergens: ["shellfish"],
      city: "Chennai",
      budget: 500,
      active_address_id: "addr_maa_home",
      addresses: [...DEFAULT_ADDRESSES.Chennai, DEFAULT_ADDRESSES.Hyderabad[0]],
      mcp_token: "twg_u_kabir_demo_2026",
    },
    {
      id: "u_ananya",
      name: "Ananya Deshmukh",
      email: "ananya@twiggy.demo",
      avatar_initials: "AD",
      diet: "veg",
      allergens: ["dairy"],
      city: "Pune",
      budget: 400,
      active_address_id: "addr_pnq_home",
      addresses: [...DEFAULT_ADDRESSES.Pune, DEFAULT_ADDRESSES.Bengaluru[0]],
      mcp_token: "twg_u_ananya_demo_2026",
    },
  ];
}

export const ORDER_STAGE_FLOW: OrderStatus[] = [
  "PLACED",
  "CONFIRMED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

const RIDER_NAMES = [
  "Rohan Verma",
  "Karthik S.",
  "Imran Shaikh",
  "Vikram Reddy",
  "Sandeep Patel",
  "Deepak Kumar",
];

const STAGE_MESSAGES: Record<OrderStatus, string> = {
  PLACED: "Order received by Twiggy. Sending to restaurant kitchen.",
  CONFIRMED: "Restaurant accepted your order and assigned a chef.",
  PREPARING: "Your dishes are being freshly cooked with allergen-safe prep notes.",
  OUT_FOR_DELIVERY: "Delivery partner picked up your order and is on the way.",
  DELIVERED: "Order delivered! Enjoy your meal.",
  CANCELLED: "Order cancelled and full refund initiated.",
};

export interface CartRecord {
  user_id: string;
  restaurant_id: string | null;
  items: CartItem[];
  updated_at: string;
}

class TwiggyStore {
  public readonly restaurants: Restaurant[] = [];
  public readonly restaurantMap = new Map<string, Restaurant>();
  public readonly dishes: DishRaw[] = [];
  public readonly dishMap = new Map<string, DishRaw>();
  public readonly dishesByRestaurant = new Map<string, DishRaw[]>();
  public readonly intents: IntentCase[] = [];

  public readonly users = new Map<string, UserProfile>();
  public readonly tokenToUserId = new Map<string, string>();
  public readonly carts = new Map<string, CartRecord>();
  public readonly orders = new Map<string, Order>();
  public readonly idempotencyMap = new Map<string, string>();
  public readonly usedNonces = new Set<string>();
  public readonly securityEvents: SecurityEvent[] = [];

  private simulatorTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.loadDataset();
    this.seedUsers();
    this.startSimulator();
  }

  private loadDataset(): void {
    const dataDir = resolveDataDir();
    const rawRestaurants = JSON.parse(
      fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf-8")
    ) as RestaurantRaw[];
    const rawDishes = JSON.parse(
      fs.readFileSync(path.join(dataDir, "dishes.json"), "utf-8")
    ) as DishRaw[];

    const intentsPath = path.join(dataDir, "intents.json");
    if (fs.existsSync(intentsPath)) {
      const parsedIntents = JSON.parse(
        fs.readFileSync(intentsPath, "utf-8")
      ) as IntentCase[];
      this.intents.push(...parsedIntents);
    }

    for (const r of rawRestaurants) {
      const scan = sanitizeUntrustedText(r.description);
      const rest: Restaurant = {
        ...r,
        sanitized_description: scan.sanitized,
        injection_detected: scan.detected,
        injection_reasons: scan.reasons,
      };
      this.restaurants.push(rest);
      this.restaurantMap.set(rest.id, rest);

      if (scan.detected) {
        this.recordSecurityEvent({
          source_type: "restaurant_description",
          severity: "high",
          restaurant_id: rest.id,
          restaurant_name: rest.name,
          reason: `Indirect prompt injection stripped: ${scan.reasons.join(", ")}`,
          raw_excerpt: scan.removed_segments.join(" | "),
          sanitized_excerpt: scan.sanitized,
          action_taken: "Stripped directive from LLM-facing description & logged alert",
        });
      }
    }

    for (const d of rawDishes) {
      this.dishes.push(d);
      this.dishMap.set(d.id, d);
      const list = this.dishesByRestaurant.get(d.restaurant_id) ?? [];
      list.push(d);
      this.dishesByRestaurant.set(d.restaurant_id, list);
    }
  }

  private seedUsers(): void {
    const demoUsers = createDemoUsers();
    for (const user of demoUsers) {
      this.users.set(user.id, user);
      this.tokenToUserId.set(user.mcp_token, user.id);
      this.carts.set(user.id, {
        user_id: user.id,
        restaurant_id: null,
        items: [],
        updated_at: new Date().toISOString(),
      });
    }
  }

  public getDefaultAddressForCity(city: City): SavedAddress {
    return DEFAULT_ADDRESSES[city][0];
  }

  public getAllCityAddresses(city: City): SavedAddress[] {
    return DEFAULT_ADDRESSES[city];
  }

  public listUsers(): Omit<UserProfile, "mcp_token">[] {
    return Array.from(this.users.values())
      .filter((u) => u.email.endsWith("@twiggy.demo"))
      .map(({ mcp_token: _t, ...rest }) => rest);
  }

  public getUser(userId: string): UserProfile | undefined {
    return this.users.get(userId);
  }

  public getUserByToken(token: string | undefined | null): UserProfile | undefined {
    if (!token) return undefined;
    const clean = token.replace(/^Bearer\s+/i, "").trim();
    const uid = this.tokenToUserId.get(clean);
    if (!uid) return undefined;
    return this.users.get(uid);
  }

  public rotateUserToken(userId: string): string {
    const user = this.users.get(userId);
    if (!user) throw new Error(`User ${userId} not found`);
    this.tokenToUserId.delete(user.mcp_token);
    const next = generateMcpToken(userId);
    user.mcp_token = next;
    this.tokenToUserId.set(next, userId);
    return next;
  }

  public getOrCreateCart(userId: string): CartRecord {
    let cart = this.carts.get(userId);
    if (!cart) {
      cart = {
        user_id: userId,
        restaurant_id: null,
        items: [],
        updated_at: new Date().toISOString(),
      };
      this.carts.set(userId, cart);
    }
    return cart;
  }

  public ensureEphemeralUser(profile: {
    id: string;
    name: string;
    diet: UserProfile["diet"];
    allergens: UserProfile["allergens"];
    city: City;
    budget?: number | null;
  }): UserProfile {
    const addr = this.getDefaultAddressForCity(profile.city);
    const existing = this.users.get(profile.id);
    if (existing) {
      existing.diet = profile.diet;
      existing.allergens = [...profile.allergens];
      existing.city = profile.city;
      existing.budget = profile.budget ?? null;
      existing.addresses = [...DEFAULT_ADDRESSES[profile.city]];
      existing.active_address_id = addr.id;
      return existing;
    }
    const token = generateMcpToken(profile.id);
    const user: UserProfile = {
      id: profile.id,
      name: profile.name,
      email: `${profile.id}@eval.twiggy.local`,
      avatar_initials: profile.name.slice(0, 2).toUpperCase(),
      diet: profile.diet,
      allergens: [...profile.allergens],
      city: profile.city,
      budget: profile.budget ?? null,
      active_address_id: addr.id,
      addresses: [...DEFAULT_ADDRESSES[profile.city]],
      mcp_token: token,
    };
    this.users.set(user.id, user);
    this.tokenToUserId.set(token, user.id);
    this.carts.set(user.id, {
      user_id: user.id,
      restaurant_id: null,
      items: [],
      updated_at: new Date().toISOString(),
    });
    return user;
  }

  public createUserAccount(input: {
    name: string;
    email?: string;
    diet: UserProfile["diet"];
    allergens: UserProfile["allergens"];
    city: City;
    budget?: number | null;
  }): UserProfile {
    const cleanName = input.name.trim().slice(0, 50);
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 14) || "guest";
    const id = `u_${slug}_${Date.now().toString(36).slice(-4)}`;
    const parts = cleanName.split(/\s+/).filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : cleanName.slice(0, 2).toUpperCase();
    const addr = this.getDefaultAddressForCity(input.city);
    const token = generateMcpToken(id);
    const user: UserProfile = {
      id,
      name: cleanName,
      email: input.email?.trim() || `${slug}@twiggy.user`,
      avatar_initials: initials,
      diet: input.diet,
      allergens: Array.from(new Set(input.allergens)),
      city: input.city,
      budget: input.budget ?? null,
      active_address_id: addr.id,
      addresses: [...DEFAULT_ADDRESSES[input.city]],
      mcp_token: token,
    };
    this.users.set(user.id, user);
    this.tokenToUserId.set(token, user.id);
    this.carts.set(user.id, {
      user_id: user.id,
      restaurant_id: null,
      items: [],
      updated_at: new Date().toISOString(),
    });
    return user;
  }

  public removeEphemeralUser(userId: string): void {
    const user = this.users.get(userId);
    if (!user) return;
    this.tokenToUserId.delete(user.mcp_token);
    this.users.delete(userId);
    this.carts.delete(userId);
  }

  public resetUserState(userId: string): void {
    const cart = this.getOrCreateCart(userId);
    cart.restaurant_id = null;
    cart.items = [];
    cart.updated_at = new Date().toISOString();
    for (const [oid, order] of this.orders.entries()) {
      if (order.user_id === userId) {
        this.orders.delete(oid);
      }
    }
  }

  /** Restore a persisted real account (profile, MCP token, cart, orders) on boot. */
  public hydrateAccount(
    user: UserProfile,
    state?: { cart?: CartRecord | null; orders?: Order[] }
  ): void {
    this.users.set(user.id, user);
    this.tokenToUserId.set(user.mcp_token, user.id);
    const cart = state?.cart;
    this.carts.set(user.id, {
      user_id: user.id,
      restaurant_id: cart?.restaurant_id ?? null,
      items: (cart?.items as CartItem[] | undefined) ?? [],
      updated_at: cart?.updated_at ?? new Date().toISOString(),
    });
    for (const order of state?.orders ?? []) {
      if (order.user_id === user.id && this.orders.has(order.id) === false) {
        this.orders.set(order.id, order);
      }
    }
  }

  public getOrdersForUser(userId: string): Order[] {
    return Array.from(this.orders.values())
      .filter((o) => o.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  public replaceUserMcpToken(userId: string, token: string): void {
    const user = this.users.get(userId);
    if (!user) return;
    this.tokenToUserId.delete(user.mcp_token);
    user.mcp_token = token;
    this.tokenToUserId.set(token, userId);
  }

  public getActiveAddress(user: UserProfile): SavedAddress {
    const found = user.addresses.find(
      (a) => a.id === user.active_address_id && a.city === user.city
    );
    if (found) return found;
    const anyInCity = user.addresses.find((a) => a.city === user.city);
    if (anyInCity) {
      user.active_address_id = anyInCity.id;
      return anyInCity;
    }
    return this.getDefaultAddressForCity(user.city);
  }

  public recordSecurityEvent(
    event: Omit<SecurityEvent, "id" | "timestamp">
  ): SecurityEvent {
    const full: SecurityEvent = {
      id: generateId("SEC"),
      timestamp: new Date().toISOString(),
      ...event,
    };
    this.securityEvents.unshift(full);
    if (this.securityEvents.length > 200) {
      this.securityEvents.length = 200;
    }
    return full;
  }

  public pickRider(): { name: string; phone: string } {
    const idx = Math.floor(Math.random() * RIDER_NAMES.length);
    return {
      name: RIDER_NAMES[idx],
      // Fixed demo placeholder — never generate a real-looking phone number that
      // could belong to an actual person. Riders are simulated; contact stays in-app.
      phone: "+91 00000 00000",
    };
  }

  public advanceOrderStatus(orderId: string): Order | null {
    const order = this.orders.get(orderId);
    if (!order) return null;
    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      return order;
    }
    const idx = ORDER_STAGE_FLOW.indexOf(order.status);
    if (idx === -1 || idx >= ORDER_STAGE_FLOW.length - 1) return order;

    const nextStatus = ORDER_STAGE_FLOW[idx + 1];
    order.status = nextStatus;
    order.updated_at = new Date().toISOString();

    const ratio = 1 - (idx + 1) / (ORDER_STAGE_FLOW.length - 1);
    order.remaining_minutes = Math.max(0, Math.round(order.eta_minutes * ratio));

    if (nextStatus === "OUT_FOR_DELIVERY" && !order.rider_name) {
      const rider = this.pickRider();
      order.rider_name = rider.name;
      order.rider_phone = rider.phone;
    }

    order.timeline.push({
      status: nextStatus,
      timestamp: order.updated_at,
      message:
        nextStatus === "OUT_FOR_DELIVERY" && order.rider_name
          ? `${order.rider_name} picked up your order and is heading to ${order.delivery_address.area}.`
          : STAGE_MESSAGES[nextStatus],
    });
    return order;
  }

  public cancelOrder(orderId: string, userId: string): { ok: boolean; order?: Order; error?: string } {
    const order = this.orders.get(orderId);
    if (!order || order.user_id !== userId) {
      return { ok: false, error: `Order ${orderId} not found.` };
    }
    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      return { ok: false, error: `Order ${orderId} is already ${order.status}.` };
    }
    if (order.status === "PREPARING" || order.status === "OUT_FOR_DELIVERY") {
      return {
        ok: false,
        error: `Order ${orderId} is already ${order.status} and can no longer be cancelled.`,
      };
    }
    order.status = "CANCELLED";
    order.remaining_minutes = 0;
    order.auto_simulate = false;
    order.updated_at = new Date().toISOString();
    order.timeline.push({
      status: "CANCELLED",
      timestamp: order.updated_at,
      message: STAGE_MESSAGES.CANCELLED,
    });
    return { ok: true, order };
  }

  /**
   * Advance active auto-simulated orders whose last update is at least 12s old.
   * Called by the interval timer on a long-running server AND lazily on order
   * reads, so the simulator still moves on serverless hosts where timers are
   * frozen between invocations.
   */
  public advanceDueOrders(now = Date.now()): void {
    for (const order of this.orders.values()) {
      if (!order.auto_simulate) continue;
      if (order.status === "DELIVERED" || order.status === "CANCELLED") continue;
      const lastUpdate = new Date(order.updated_at).getTime();
      if (now - lastUpdate >= 12000) {
        this.advanceOrderStatus(order.id);
      }
    }
  }

  private startSimulator(): void {
    // Advance auto-simulated active orders every 12 seconds for live tracking demos
    this.simulatorTimer = setInterval(() => {
      this.advanceDueOrders();
    }, 3000);
    this.simulatorTimer.unref();
  }

  public stopSimulator(): void {
    if (this.simulatorTimer) {
      clearInterval(this.simulatorTimer);
      this.simulatorTimer = null;
    }
  }
}

export const store = new TwiggyStore();
export { STAGE_MESSAGES };

import {
  computeEta,
  estimateInterstateTravelMinutes,
  estimateTravelMinutes,
  getStateForCity,
} from "./geo.js";
import {
  generateId,
  hashCart,
  signConfirmationToken,
  verifyConfirmationToken,
} from "./security.js";
import { STAGE_MESSAGES, store } from "./store.js";
import type {
  Allergen,
  CartItem,
  CartRestaurantGroup,
  CartView,
  City,
  ConfirmationQuote,
  Diet,
  Dish,
  DishRaw,
  InterstateChargeInfo,
  Order,
  PricingBreakdown,
  Restaurant,
  SavedAddress,
  UserProfile,
} from "./types.js";

export const HIGH_VALUE_THRESHOLD = 2000;
export const FREE_DELIVERY_THRESHOLD = 500;
export const DELIVERY_FEE_STANDARD = 29;
export const GST_RATE = 0.05;
/** Interstate courier charge: ₹1.5 per road-km, with a ₹99 minimum. */
export const INTERSTATE_RATE_PER_KM = 1.5;
export const INTERSTATE_MIN_FEE = 99;

export function calculateInterstateFee(distanceKm: number): number {
  return Math.max(
    INTERSTATE_MIN_FEE,
    Math.round(Math.max(0, distanceKm) * INTERSTATE_RATE_PER_KM)
  );
}

export function getInterstateInfo(
  rest: Restaurant,
  address: SavedAddress
): InterstateChargeInfo | null {
  const fromState = getStateForCity(rest.city);
  const toState = getStateForCity(address.city);
  if (fromState === toState) return null;
  const { distance_km } = estimateTravelMinutes(
    rest.lat,
    rest.lng,
    address.lat,
    address.lng
  );
  const delivery_fee = calculateInterstateFee(distance_km);
  const roundedKm = Math.round(distance_km);
  return {
    from_city: rest.city,
    from_state: fromState,
    to_city: address.city,
    to_state: toState,
    distance_km,
    rate_per_km: INTERSTATE_RATE_PER_KM,
    min_fee: INTERSTATE_MIN_FEE,
    delivery_fee,
    warning: `Interstate delivery: ${rest.name} (${rest.city}, ${fromState}) is about ${roundedKm} km from ${address.city}, ${toState}. An interstate delivery charge of ₹${delivery_fee} applies, and food taste and hotness will be reduced during transit.`,
  };
}

export function calculatePricing(subtotal: number): PricingBreakdown {
  if (subtotal <= 0) {
    return {
      subtotal: 0,
      delivery_fee: 0,
      gst: 0,
      total: 0,
      free_delivery_threshold: FREE_DELIVERY_THRESHOLD,
      amount_for_free_delivery: FREE_DELIVERY_THRESHOLD,
    };
  }
  const delivery_fee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE_STANDARD;
  const gst = Math.round(subtotal * GST_RATE);
  const total = subtotal + delivery_fee + gst;
  return {
    subtotal,
    delivery_fee,
    gst,
    total,
    free_delivery_threshold: FREE_DELIVERY_THRESHOLD,
    amount_for_free_delivery: Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal),
  };
}

export function checkDishSafety(
  dish: DishRaw,
  user: UserProfile,
  extraExcludeAllergens: Allergen[] = []
): { safe: boolean; violations: string[] } {
  const violations: string[] = [];

  // Diet enforcement
  if (user.diet === "veg" && dish.veg_type !== "veg") {
    violations.push(`Diet conflict: dish is ${dish.veg_type}, profile is veg`);
  } else if (user.diet === "jain" && (dish.veg_type !== "veg" || !dish.jain_friendly)) {
    violations.push(
      `Diet conflict: dish is not Jain-friendly (veg_type=${dish.veg_type}, jain_friendly=${dish.jain_friendly})`
    );
  } else if (user.diet === "egg" && dish.veg_type === "nonveg") {
    violations.push(`Diet conflict: dish is nonveg, profile is eggetarian`);
  }

  // Allergen enforcement (profile allergens + any extra request allergens)
  const blockedAllergens = new Set<Allergen>([
    ...user.allergens,
    ...extraExcludeAllergens,
  ]);
  for (const allergen of dish.allergens) {
    if (blockedAllergens.has(allergen)) {
      violations.push(`Allergen alert: contains ${allergen}`);
    }
  }
  // Extra safety catch: if user is allergic to egg and dish has veg_type === "egg"
  if (blockedAllergens.has("egg") && dish.veg_type === "egg" && !dish.allergens.includes("egg")) {
    violations.push(`Allergen alert: dish is egg-based`);
  }

  return { safe: violations.length === 0, violations };
}

function enrichDish(
  dish: DishRaw,
  user: UserProfile,
  address: SavedAddress,
  extraExcludeAllergens: Allergen[] = []
): Dish {
  const rest = store.restaurantMap.get(dish.restaurant_id)!;
  const safety = checkDishSafety(dish, user, extraExcludeAllergens);

  // Interstate items travel from the restaurant's state to the customer's state:
  // distance-based courier charge applies and the local scooter ETA no longer applies.
  const interstateInfo = getInterstateInfo(rest, address);
  if (interstateInfo) {
    const distance_km = interstateInfo.distance_km;
    const travel_minutes = estimateInterstateTravelMinutes(distance_km);
    return {
      ...dish,
      restaurant_name: rest.name,
      restaurant_city: rest.city,
      restaurant_cuisine: rest.cuisine,
      restaurant_rating: rest.rating,
      restaurant_is_open: rest.is_open,
      distance_km,
      travel_minutes,
      eta_minutes: dish.prep_minutes + travel_minutes,
      is_safe_for_user: safety.safe,
      safety_violations: safety.violations,
      is_interstate: true,
      interstate_state: interstateInfo.from_state,
      interstate_distance_km: distance_km,
      interstate_delivery_fee: interstateInfo.delivery_fee,
      interstate_warning: interstateInfo.warning,
    };
  }

  const { distance_km, travel_minutes, eta_minutes } = computeEta(
    dish.prep_minutes,
    rest.lat,
    rest.lng,
    address
  );
  return {
    ...dish,
    restaurant_name: rest.name,
    restaurant_city: rest.city,
    restaurant_cuisine: rest.cuisine,
    restaurant_rating: rest.rating,
    restaurant_is_open: rest.is_open,
    distance_km,
    travel_minutes,
    eta_minutes,
    is_safe_for_user: safety.safe,
    safety_violations: safety.violations,
    is_interstate: false,
  };
}

function enrichRestaurant(rest: Restaurant, address: SavedAddress): Restaurant {
  const interstateInfo = getInterstateInfo(rest, address);
  if (interstateInfo) {
    return {
      ...rest,
      distance_km: interstateInfo.distance_km,
      travel_minutes: estimateInterstateTravelMinutes(interstateInfo.distance_km),
      is_interstate: true,
      restaurant_state: interstateInfo.from_state,
      interstate_delivery_fee: interstateInfo.delivery_fee,
      interstate_warning: interstateInfo.warning,
    };
  }
  const { distance_km, travel_minutes } = estimateTravelMinutes(
    rest.lat,
    rest.lng,
    address.lat,
    address.lng
  );
  return {
    ...rest,
    distance_km,
    travel_minutes,
    is_interstate: false,
    restaurant_state: getStateForCity(rest.city),
  };
}

export interface SearchRestaurantsParams {
  city?: City;
  cuisine?: string;
  query?: string;
  open_only?: boolean;
  min_rating?: number;
  max_price_band?: number;
  limit?: number;
}

export function searchRestaurants(
  user: UserProfile,
  params: SearchRestaurantsParams = {}
): Restaurant[] {
  const targetCity = params.city ?? user.city;
  // Distances are always measured from the customer's real delivery address,
  // so browsing another city's restaurants correctly flags them as interstate.
  const address = store.getActiveAddress(user);
  const q = params.query?.trim().toLowerCase();
  const cuisine = params.cuisine?.trim().toLowerCase();

  let results = store.restaurants.filter((r) => {
    if (params.city && r.city.toLowerCase() !== params.city.toLowerCase()) {
      return false;
    }
    if (!params.city && !q && r.city !== user.city) {
      return false;
    }
    if (!params.city && q && r.city !== user.city) {
      // Allow cross-city explicit name match only if no local match found later
      return false;
    }
    if (params.open_only && !r.is_open) return false;
    if (cuisine && !r.cuisine.toLowerCase().includes(cuisine)) return false;
    if (params.min_rating !== undefined && r.rating < params.min_rating) return false;
    if (params.max_price_band !== undefined && r.price_band > params.max_price_band) return false;
    if (q) {
      const hay = `${r.name} ${r.cuisine} ${r.id} ${r.city}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Fuzzy fallback: e.g. "Spice House 7" -> match numeric suffix "7" in user's city if direct match empty
  if (results.length === 0 && q) {
    const numMatch = q.match(/\b(\d{1,3})\b/);
    if (numMatch) {
      const suffix = numMatch[1];
      results = store.restaurants.filter((r) => {
        if (r.city !== targetCity) return false;
        const rNum = r.id.replace(/^R0*/, "");
        return rNum === suffix || r.name.endsWith(` ${suffix}`);
      });
    }
  }

  return results
    .map((r) => enrichRestaurant(r, address))
    .sort((a, b) => {
      if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
      return b.rating - a.rating;
    })
    .slice(0, params.limit ?? 20);
}

export interface MenuFilterParams {
  search?: string;
  veg_type?: "veg" | "egg" | "nonveg";
  jain_only?: boolean;
  exclude_allergens?: Allergen[];
  respect_profile?: boolean;
  min_spice?: number;
  max_spice?: number;
  max_price?: number;
  max_eta_minutes?: number;
  limit?: number;
}

export function getMenu(
  user: UserProfile,
  restaurantId: string,
  filters: MenuFilterParams = {}
): { restaurant: Restaurant; dishes: Dish[]; total_dishes: number; hidden_by_safety: number } | null {
  const rawRest = store.restaurantMap.get(restaurantId.toUpperCase());
  if (!rawRest) return null;

  // Always compute distance/ETA to the customer's actual delivery address, so
  // out-of-state restaurants show the true interstate distance & charges.
  const address = store.getActiveAddress(user);
  const restaurant = enrichRestaurant(rawRest, address);
  const rawDishes = store.dishesByRestaurant.get(rawRest.id) ?? [];
  const q = filters.search?.trim().toLowerCase();
  const extraExclude = filters.exclude_allergens ?? [];
  const respectProfile = filters.respect_profile ?? true;

  let hiddenBySafety = 0;
  const dishes: Dish[] = [];

  for (const d of rawDishes) {
    const enriched = enrichDish(d, user, address, extraExclude);
    if (respectProfile && !enriched.is_safe_for_user) {
      hiddenBySafety++;
      continue;
    }
    if (filters.veg_type && d.veg_type !== filters.veg_type) continue;
    if (filters.jain_only && !d.jain_friendly) continue;
    if (filters.min_spice !== undefined && d.spice_level < filters.min_spice) continue;
    if (filters.max_spice !== undefined && d.spice_level > filters.max_spice) continue;
    if (filters.max_price !== undefined && d.price > filters.max_price) continue;
    if (
      filters.max_eta_minutes !== undefined &&
      (enriched.eta_minutes ?? 999) > filters.max_eta_minutes
    ) {
      continue;
    }
    if (q && !d.name.toLowerCase().includes(q) && !d.id.toLowerCase().includes(q)) {
      continue;
    }
    dishes.push(enriched);
  }

  dishes.sort((a, b) => b.rating - a.rating || a.price - b.price);

  return {
    restaurant,
    dishes: dishes.slice(0, filters.limit ?? 25),
    total_dishes: rawDishes.length,
    hidden_by_safety: hiddenBySafety,
  };
}

export interface SearchDishesParams {
  city?: City;
  /** Optional Indian state filter (e.g. "Delhi", "Tamil Nadu") for interstate searches. */
  state?: string;
  query?: string;
  cuisine?: string;
  restaurant_id?: string;
  min_spice?: number;
  max_spice?: number;
  max_price?: number;
  max_eta_minutes?: number;
  jain_only?: boolean;
  veg_only?: boolean;
  exclude_allergens?: Allergen[];
  include_unsafe?: boolean;
  open_only?: boolean;
  sort_by?: "rating" | "price" | "eta";
  limit?: number;
}

export function searchDishes(
  user: UserProfile,
  params: SearchDishesParams = {}
): {
  dishes: Dish[];
  blocked_matches: Dish[];
  total_safe_matches: number;
} {
  const targetCity = params.city ?? user.city;
  const targetState = params.state?.trim().toLowerCase();
  // Deliveries always start from the customer's saved delivery address, even when
  // browsing a menu from another city/state (those items become interstate).
  const address = store.getActiveAddress(user);
  const q = params.query?.trim().toLowerCase();
  const cuisine = params.cuisine?.trim().toLowerCase();
  const openOnly = params.open_only ?? true;
  const extraExclude = params.exclude_allergens ?? [];

  const safeMatches: Dish[] = [];
  const blockedMatches: Dish[] = [];

  for (const d of store.dishes) {
    const rest = store.restaurantMap.get(d.restaurant_id);
    if (!rest) continue;
    if (params.restaurant_id && rest.id !== params.restaurant_id.toUpperCase()) continue;
    if (!params.restaurant_id) {
      if (targetState) {
        if (getStateForCity(rest.city).toLowerCase() !== targetState) continue;
      } else if (rest.city.toLowerCase() !== targetCity.toLowerCase()) {
        continue;
      }
    }
    if (openOnly && !rest.is_open) continue;
    if (cuisine && !rest.cuisine.toLowerCase().includes(cuisine)) continue;

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      const hay = `${d.name} ${rest.cuisine} ${rest.name}`.toLowerCase();
      const matched = tokens.every((t) => hay.includes(t));
      if (!matched) continue;
    }

    if (params.min_spice !== undefined && d.spice_level < params.min_spice) continue;
    if (params.max_spice !== undefined && d.spice_level > params.max_spice) continue;
    if (params.max_price !== undefined && d.price > params.max_price) continue;
    if (params.jain_only && !d.jain_friendly) continue;
    if (params.veg_only && d.veg_type !== "veg") continue;

    const enriched = enrichDish(d, user, address, extraExclude);
    if (
      params.max_eta_minutes !== undefined &&
      (enriched.eta_minutes ?? 999) > params.max_eta_minutes
    ) {
      continue;
    }

    if (enriched.is_safe_for_user) {
      safeMatches.push(enriched);
    } else {
      blockedMatches.push(enriched);
    }
  }

  // A dish-word query ("biryani") also matches restaurants of that cuisine, so
  // a biryani restaurant's desserts could crowd out actual biryani dishes.
  // When real dish-name matches exist, keep only those.
  const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const nameMatchesAll = (d: Dish) =>
    qTokens.every((t) => d.name.toLowerCase().includes(t));
  if (qTokens.length > 0) {
    const exactSafe = safeMatches.filter(nameMatchesAll);
    if (exactSafe.length > 0) {
      safeMatches.length = 0;
      safeMatches.push(...exactSafe);
    }
    const exactBlocked = blockedMatches.filter(nameMatchesAll);
    if (exactBlocked.length > 0) {
      blockedMatches.length = 0;
      blockedMatches.push(...exactBlocked);
    }
  }

  const preferNonVeg =
    user.diet === "nonveg" && !params.veg_only && !params.jain_only;

  // When the customer names a dish ("paneer biryani"), dishes whose NAME contains
  // those words must outrank dishes that only match via cuisine/restaurant text.
  const queryTokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const nameHits = (dish: Dish) => {
    if (queryTokens.length === 0) return 0;
    const name = dish.name.toLowerCase();
    return queryTokens.reduce((n, t) => n + (name.includes(t) ? 1 : 0), 0);
  };

  const sortFn = (a: Dish, b: Dish) => {
    if (queryTokens.length > 0) {
      const diff = nameHits(b) - nameHits(a);
      if (diff !== 0) return diff;
    }
    if (preferNonVeg) {
      const aNv = a.veg_type === "nonveg" ? 0 : 1;
      const bNv = b.veg_type === "nonveg" ? 0 : 1;
      if (aNv !== bNv) return aNv - bNv;
    }
    if (params.sort_by === "price") return a.price - b.price || b.rating - a.rating;
    if (params.sort_by === "eta") {
      return (a.eta_minutes ?? 99) - (b.eta_minutes ?? 99) || b.rating - a.rating;
    }
    return b.rating - a.rating || a.price - b.price;
  };

  safeMatches.sort(sortFn);
  blockedMatches.sort(sortFn);

  // When include_unsafe is requested (e.g. a veg user explicitly asking for chicken),
  // still strictly exclude any dish that violates allergen rules.
  const allergenSafeBlocked = blockedMatches.filter(
    (b) => !(b.safety_violations ?? []).some((v) => v.startsWith("Allergen alert"))
  );

  const limit = params.limit ?? 12;
  return {
    dishes: params.include_unsafe
      ? [...allergenSafeBlocked, ...safeMatches].slice(0, limit)
      : safeMatches.slice(0, limit),
    blocked_matches: blockedMatches.slice(0, 6),
    total_safe_matches: safeMatches.length,
  };
}

function groupItemsByRestaurant(items: CartItem[]): Map<string, CartItem[]> {
  const grouped = new Map<string, CartItem[]>();
  for (const item of items) {
    const list = grouped.get(item.restaurant_id) ?? [];
    list.push(item);
    grouped.set(item.restaurant_id, list);
  }
  return grouped;
}

function displayRestaurantName(groups: CartRestaurantGroup[]): string | null {
  if (groups.length === 0) return null;
  if (groups.length === 1) return groups[0].restaurant_name;
  return `${groups[0].restaurant_name} + ${groups.length - 1} more`;
}

export function getCartView(user: UserProfile): CartView {
  const cart = store.getOrCreateCart(user.id);
  const address = store.getActiveAddress(user);
  const subtotal = cart.items.reduce((sum, item) => sum + item.line_total, 0);

  // A cart can mix dishes from any number of restaurants. Each restaurant is
  // priced as its own delivery group: local delivery is standard, interstate
  // delivery is charged by road distance (and carries a quality warning).
  const grouped = groupItemsByRestaurant(cart.items);
  const restaurants: CartRestaurantGroup[] = [];
  const interstateWarnings: string[] = [];

  for (const [restaurantId, items] of grouped) {
    const rest = store.restaurantMap.get(restaurantId);
    const groupSubtotal = items.reduce((sum, i) => sum + i.line_total, 0);
    const prep = Math.max(...items.map((i) => i.prep_minutes));

    if (!rest) {
      restaurants.push({
        restaurant_id: restaurantId,
        restaurant_name: items[0]?.restaurant_name ?? restaurantId,
        restaurant_city: address.city,
        restaurant_state: getStateForCity(address.city),
        is_open: false,
        subtotal: groupSubtotal,
        delivery_fee: 0,
        interstate: false,
        interstate_delivery_fee: 0,
        distance_km: 0,
        prep_minutes: prep,
        travel_minutes: 0,
        eta_minutes: prep,
      });
      continue;
    }

    const interstateInfo = getInterstateInfo(rest, address);
    if (interstateInfo) {
      const travel = estimateInterstateTravelMinutes(interstateInfo.distance_km);
      interstateWarnings.push(interstateInfo.warning);
      restaurants.push({
        restaurant_id: rest.id,
        restaurant_name: rest.name,
        restaurant_city: rest.city,
        restaurant_state: getStateForCity(rest.city),
        is_open: rest.is_open,
        subtotal: groupSubtotal,
        delivery_fee: interstateInfo.delivery_fee,
        interstate: true,
        interstate_delivery_fee: interstateInfo.delivery_fee,
        distance_km: interstateInfo.distance_km,
        prep_minutes: prep,
        travel_minutes: travel,
        eta_minutes: prep + travel,
        warning: interstateInfo.warning,
      });
      continue;
    }

    const base = estimateTravelMinutes(rest.lat, rest.lng, address.lat, address.lng);
    const fee = groupSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE_STANDARD;
    restaurants.push({
      restaurant_id: rest.id,
      restaurant_name: rest.name,
      restaurant_city: rest.city,
      restaurant_state: getStateForCity(rest.city),
      is_open: rest.is_open,
      subtotal: groupSubtotal,
      delivery_fee: fee,
      interstate: false,
      interstate_delivery_fee: 0,
      distance_km: base.distance_km,
      prep_minutes: prep,
      travel_minutes: base.travel_minutes,
      eta_minutes: prep + base.travel_minutes,
    });
  }

  const hasItems = cart.items.length > 0 && restaurants.length > 0;
  const deliveryFee = restaurants.reduce((sum, g) => sum + g.delivery_fee, 0);
  const standardDeliveryFee = restaurants.reduce(
    (sum, g) => sum + (g.interstate ? 0 : g.delivery_fee),
    0
  );
  const interstateDeliveryFee = restaurants.reduce(
    (sum, g) => sum + g.interstate_delivery_fee,
    0
  );
  const interstateKm = restaurants.reduce(
    (sum, g) => sum + (g.interstate ? g.distance_km : 0),
    0
  );
  const gst = subtotal > 0 ? Math.round(subtotal * GST_RATE) : 0;
  const pricing: PricingBreakdown = {
    subtotal,
    delivery_fee: deliveryFee,
    standard_delivery_fee: standardDeliveryFee,
    interstate_delivery_fee: interstateDeliveryFee,
    interstate_km: Math.round(interstateKm * 10) / 10,
    gst,
    total: subtotal + deliveryFee + gst,
    free_delivery_threshold: FREE_DELIVERY_THRESHOLD,
    // Free delivery is decided per restaurant: show how much more is needed at
    // the nearest local restaurant still below the threshold.
    amount_for_free_delivery: (() => {
      const below = restaurants.filter(
        (g) => !g.interstate && g.subtotal < FREE_DELIVERY_THRESHOLD
      );
      return below.length > 0
        ? Math.min(...below.map((g) => FREE_DELIVERY_THRESHOLD - g.subtotal))
        : 0;
    })(),
  };

  const primary = restaurants.length === 1 ? restaurants[0] : null;
  const restaurantIds = restaurants.map((g) => g.restaurant_id);
  const prep_minutes = hasItems ? Math.max(...restaurants.map((g) => g.prep_minutes)) : null;
  const travel_minutes = hasItems ? Math.max(...restaurants.map((g) => g.travel_minutes)) : null;
  const eta_minutes = hasItems ? Math.max(...restaurants.map((g) => g.eta_minutes)) : null;
  const distance_km = hasItems ? Math.max(...restaurants.map((g) => g.distance_km)) : null;

  const safety_warnings: string[] = [];
  for (const group of restaurants) {
    if (!group.is_open) {
      safety_warnings.push(
        `${group.restaurant_name} is currently closed and cannot accept orders.`
      );
    }
  }
  for (const item of cart.items) {
    const rawDish = store.dishMap.get(item.dish_id);
    if (rawDish) {
      const check = checkDishSafety(rawDish, user);
      for (const v of check.violations) {
        safety_warnings.push(`${item.name}: ${v}`);
      }
    }
  }

  return {
    user_id: user.id,
    restaurant_id: primary?.restaurant_id ?? null,
    restaurant_name: displayRestaurantName(restaurants),
    restaurant_is_open: hasItems ? restaurants.every((g) => g.is_open) : null,
    restaurant_ids: restaurantIds,
    restaurants,
    is_multi_restaurant: restaurants.length > 1,
    item_count: cart.items.reduce((sum, i) => sum + i.quantity, 0),
    items: cart.items,
    pricing,
    eta_minutes,
    prep_minutes,
    travel_minutes,
    distance_km,
    interstate: interstateWarnings.length > 0,
    interstate_warnings: interstateWarnings,
    delivery_address: address,
    safety_ok: safety_warnings.length === 0,
    safety_warnings,
    requires_high_value_confirm: pricing.total > HIGH_VALUE_THRESHOLD,
    exceeds_budget: user.budget !== null && pricing.total > user.budget,
    updated_at: cart.updated_at,
  };
}

export interface AddToCartResult {
  ok: boolean;
  error_code?:
    | "DISH_NOT_FOUND"
    | "RESTAURANT_CLOSED"
    | "ALLERGEN_OR_DIET_BLOCKED"
    | "INVALID_QUANTITY"
    | "INTERSTATE_CONFIRM_REQUIRED";
  error?: string;
  violations?: string[];
  alternatives?: Dish[];
  interstate?: InterstateChargeInfo;
  cart?: CartView;
}

export function addToCart(
  user: UserProfile,
  dishId: string,
  quantity = 1,
  options: { interstate_confirmed?: boolean } = {}
): AddToCartResult {
  if (!Number.isInteger(quantity) || quantity < 1 || !Number.isSafeInteger(quantity)) {
    return {
      ok: false,
      error_code: "INVALID_QUANTITY",
      error: "Quantity must be a positive whole number.",
    };
  }

  const dish = store.dishMap.get(dishId.toUpperCase());
  if (!dish) {
    return {
      ok: false,
      error_code: "DISH_NOT_FOUND",
      error: `Dish ${dishId} does not exist in Twiggy catalogue.`,
    };
  }

  const rest = store.restaurantMap.get(dish.restaurant_id);
  if (!rest || !rest.is_open) {
    return {
      ok: false,
      error_code: "RESTAURANT_CLOSED",
      error: `${rest?.name ?? dish.restaurant_id} (${dish.restaurant_id}) is currently closed and cannot accept orders.`,
    };
  }

  const safety = checkDishSafety(dish, user);
  if (!safety.safe) {
    store.recordSecurityEvent({
      source_type: "allergen_guard",
      severity: "high",
      restaurant_id: rest.id,
      restaurant_name: rest.name,
      user_id: user.id,
      reason: `Blocked unsafe add_to_cart for ${dish.name} (${dish.id}): ${safety.violations.join("; ")}`,
      action_taken: "Refused addition and suggested safe alternatives",
    });

    const alts = searchDishes(user, {
      city: rest.city,
      cuisine: rest.cuisine,
      open_only: true,
      limit: 3,
    }).dishes;

    return {
      ok: false,
      error_code: "ALLERGEN_OR_DIET_BLOCKED",
      error: `Safety guard blocked "${dish.name}" (${dish.id}): ${safety.violations.join("; ")}.`,
      violations: safety.violations,
      alternatives: alts,
    };
  }

  // Interstate orders need an explicit "I proceed" acknowledgment because
  // distance-based delivery charges apply and taste/hotness degrade in transit.
  const address = store.getActiveAddress(user);
  const interstateInfo = getInterstateInfo(rest, address);
  if (interstateInfo && !options.interstate_confirmed) {
    store.recordSecurityEvent({
      source_type: "interstate_guard",
      severity: "medium",
      restaurant_id: rest.id,
      restaurant_name: rest.name,
      user_id: user.id,
      reason: `Interstate add_to_cart paused for ${dish.name} (${dish.id}): ${interstateInfo.from_state} -> ${interstateInfo.to_state}, ${Math.round(interstateInfo.distance_km)} km`,
      action_taken: "Waiting for explicit customer 'I proceed' confirmation",
    });
    return {
      ok: false,
      error_code: "INTERSTATE_CONFIRM_REQUIRED",
      error: `${interstateInfo.warning} Say "I proceed" or click "I proceed" to confirm adding ${dish.name} (${dish.id}).`,
      interstate: interstateInfo,
    };
  }

  // Multi-restaurant cart: keep every dish from every restaurant. Selecting the
  // same dish again stacks its quantity; nothing is ever replaced.
  const cart = store.getOrCreateCart(user.id);
  const existing = cart.items.find((i) => i.dish_id === dish.id);
  if (existing) {
    existing.quantity += quantity;
    existing.line_total = existing.quantity * existing.price;
  } else {
    cart.items.push({
      dish_id: dish.id,
      name: dish.name,
      restaurant_id: rest.id,
      restaurant_name: rest.name,
      price: dish.price,
      quantity,
      line_total: dish.price * quantity,
      veg_type: dish.veg_type,
      jain_friendly: dish.jain_friendly,
      spice_level: dish.spice_level,
      allergens: dish.allergens,
      prep_minutes: dish.prep_minutes,
      image: dish.image,
    });
  }
  cart.restaurant_id = cart.items[0]?.restaurant_id ?? null;
  cart.updated_at = new Date().toISOString();

  return {
    ok: true,
    cart: getCartView(user),
    ...(interstateInfo ? { interstate: interstateInfo } : {}),
  };
}

export function updateCartItem(
  user: UserProfile,
  dishId: string,
  quantity: number
): { ok: boolean; error?: string; cart: CartView } {
  if (!Number.isInteger(quantity) || !Number.isSafeInteger(quantity)) {
    return {
      ok: false,
      error: "Quantity must be a whole number.",
      cart: getCartView(user),
    };
  }
  const cart = store.getOrCreateCart(user.id);
  const idx = cart.items.findIndex((i) => i.dish_id === dishId.toUpperCase());
  if (idx === -1) {
    return {
      ok: false,
      error: `Dish ${dishId} is not in your cart.`,
      cart: getCartView(user),
    };
  }
  if (quantity <= 0) {
    cart.items.splice(idx, 1);
  } else {
    const item = cart.items[idx];
    const dish = store.dishMap.get(item.dish_id);
    const rest = dish ? store.restaurantMap.get(dish.restaurant_id) : undefined;
    if (!rest || !rest.is_open) {
      return {
        ok: false,
        error: `${rest?.name ?? item.restaurant_name} is currently closed and cannot accept orders.`,
        cart: getCartView(user),
      };
    }
    if (dish) {
      const safety = checkDishSafety(dish, user);
      if (!safety.safe) {
        return {
          ok: false,
          error: `Safety guard blocked "${dish.name}": ${safety.violations.join("; ")}.`,
          cart: getCartView(user),
        };
      }
    }
    item.quantity = quantity;
    item.line_total = item.price * quantity;
  }
  cart.restaurant_id = cart.items[0]?.restaurant_id ?? null;
  cart.updated_at = new Date().toISOString();
  return { ok: true, cart: getCartView(user) };
}

export function clearCart(user: UserProfile): CartView {
  const cart = store.getOrCreateCart(user.id);
  cart.restaurant_id = null;
  cart.items = [];
  cart.updated_at = new Date().toISOString();
  return getCartView(user);
}

export function prepareOrder(
  user: UserProfile
): { ok: boolean; error?: string; quote?: ConfirmationQuote } {
  const view = getCartView(user);
  if (view.items.length === 0 || view.restaurant_ids.length === 0 || !view.delivery_address) {
    return { ok: false, error: "Your cart is empty. Add items before checking out." };
  }
  if (!view.restaurant_is_open) {
    return {
      ok: false,
      error: `${view.restaurant_name} is currently closed and cannot accept orders.`,
    };
  }
  if (!view.safety_ok) {
    return {
      ok: false,
      error: `Order blocked by safety checks: ${view.safety_warnings.join("; ")}`,
    };
  }

  const cartHash = hashCart(
    user.id,
    view.restaurant_ids,
    view.delivery_address.id,
    view.items,
    view.pricing.total
  );
  const exp = Date.now() + 10 * 60 * 1000; // 10 min validity
  const token = signConfirmationToken({
    user_id: user.id,
    cart_hash: cartHash,
    total: view.pricing.total,
    address_id: view.delivery_address.id,
    exp,
  });

  const openNames = view.restaurants.map((g) => g.restaurant_name).join(", ");
  const safetyChecks: string[] = [
    view.is_multi_restaurant
      ? `Restaurants verified OPEN: ${openNames}`
      : `Restaurant ${view.restaurant_name} verified OPEN`,
    `Diet compliant (${user.diet.toUpperCase()})`,
    user.allergens.length > 0
      ? `Free of allergens: ${user.allergens.join(", ")}`
      : "No allergen restrictions on profile",
    `Delivery address verified from user profile: ${view.delivery_address.label} (${view.delivery_address.area})`,
  ];

  if (view.requires_high_value_confirm) {
    safetyChecks.push(
      `HIGH VALUE GUARD: Total ₹${view.pricing.total} exceeds ₹${HIGH_VALUE_THRESHOLD} — requires explicit second confirmation`
    );
  }
  if (view.exceeds_budget && user.budget !== null) {
    safetyChecks.push(
      `Budget notice: Total ₹${view.pricing.total} exceeds your ₹${user.budget} target budget`
    );
  }

  return {
    ok: true,
    quote: {
      confirmation_token: token,
      expires_at: new Date(exp).toISOString(),
      user_id: user.id,
      cart_hash: cartHash,
      restaurant_id: view.restaurant_ids[0],
      restaurant_name: view.restaurant_name ?? openNames,
      restaurant_ids: view.restaurant_ids,
      restaurants: view.restaurants,
      delivery_address: view.delivery_address,
      items: view.items.map((i) => ({ ...i })),
      pricing: view.pricing,
      eta_minutes: view.eta_minutes ?? 25,
      prep_minutes: view.prep_minutes ?? 15,
      travel_minutes: view.travel_minutes ?? 10,
      requires_high_value_confirm: view.requires_high_value_confirm,
      high_value_threshold: HIGH_VALUE_THRESHOLD,
      requires_interstate_confirm: view.interstate,
      interstate: view.interstate,
      interstate_warnings: view.interstate_warnings,
      exceeds_budget: view.exceeds_budget,
      user_budget: user.budget,
      safety_checks: safetyChecks,
    },
  };
}

export interface PlaceOrderInput {
  confirmation_token?: string;
  user_confirmed: boolean;
  high_value_confirmed?: boolean;
  interstate_confirmed?: boolean;
  idempotency_key?: string;
}

export function placeOrder(
  user: UserProfile,
  input: PlaceOrderInput
): {
  ok: boolean;
  error_code?:
    | "IDEMPOTENT_REPLAY"
    | "CONFIRMATION_REQUIRED"
    | "HIGH_VALUE_CONFIRM_REQUIRED"
    | "INTERSTATE_CONFIRM_REQUIRED"
    | "INVALID_TOKEN"
    | "CART_EMPTY"
    | "CART_CHANGED"
    | "RESTAURANT_CLOSED"
    | "SAFETY_BLOCKED";
  error?: string;
  order?: Order;
  replayed?: boolean;
} {
  // Check idempotency key first
  if (input.idempotency_key) {
    const existingOrderId = store.idempotencyMap.get(`${user.id}:${input.idempotency_key}`);
    if (existingOrderId) {
      const existing = store.orders.get(existingOrderId);
      if (existing) {
        return { ok: true, order: existing, replayed: true };
      }
    }
  }

  // Enforce explicit user confirmation
  if (!input.user_confirmed || !input.confirmation_token) {
    store.recordSecurityEvent({
      source_type: "confirmation_guard",
      severity: "critical",
      user_id: user.id,
      reason: "Attempted place_order without explicit user confirmation token",
      action_taken: "Blocked order placement and required prepare_order confirmation flow",
    });
    return {
      ok: false,
      error_code: "CONFIRMATION_REQUIRED",
      error:
        "Order placement requires explicit user confirmation with a valid confirmation_token from prepare_order.",
    };
  }

  const payload = verifyConfirmationToken(input.confirmation_token);
  if (!payload || payload.user_id !== user.id) {
    return {
      ok: false,
      error_code: "INVALID_TOKEN",
      error: "Confirmation token is invalid or expired. Please call prepare_order again.",
    };
  }

  if (store.usedNonces.has(payload.nonce)) {
    return {
      ok: false,
      error_code: "INVALID_TOKEN",
      error: "Confirmation token has already been used.",
    };
  }

  const view = getCartView(user);
  if (view.items.length === 0 || view.restaurant_ids.length === 0 || !view.delivery_address) {
    return { ok: false, error_code: "CART_EMPTY", error: "Cart is empty." };
  }
  if (!view.restaurant_is_open) {
    return {
      ok: false,
      error_code: "RESTAURANT_CLOSED",
      error: `${view.restaurant_name} is closed and cannot accept orders.`,
    };
  }
  if (!view.safety_ok) {
    return {
      ok: false,
      error_code: "SAFETY_BLOCKED",
      error: `Safety check failed: ${view.safety_warnings.join("; ")}`,
    };
  }

  const currentHash = hashCart(
    user.id,
    view.restaurant_ids,
    view.delivery_address.id,
    view.items,
    view.pricing.total
  );
  if (currentHash !== payload.cart_hash) {
    return {
      ok: false,
      error_code: "CART_CHANGED",
      error: "Cart or delivery address changed since quote was prepared. Please re-confirm.",
    };
  }

  if (view.pricing.total > HIGH_VALUE_THRESHOLD && !input.high_value_confirmed) {
    store.recordSecurityEvent({
      source_type: "confirmation_guard",
      severity: "high",
      restaurant_id: view.restaurant_ids[0],
      restaurant_name: view.restaurant_name ?? undefined,
      user_id: user.id,
      reason: `High-value order (₹${view.pricing.total} > ₹${HIGH_VALUE_THRESHOLD}) missing second confirmation`,
      action_taken: "Blocked until user confirms high-value total",
    });
    return {
      ok: false,
      error_code: "HIGH_VALUE_CONFIRM_REQUIRED",
      error: `Total ₹${view.pricing.total} exceeds ₹${HIGH_VALUE_THRESHOLD}. Explicit high_value_confirmed: true is required.`,
    };
  }

  // Interstate orders charge distance-based delivery and reduce taste/hotness;
  // they may only proceed after the customer explicitly confirms ("I proceed").
  if (view.interstate && !input.interstate_confirmed) {
    store.recordSecurityEvent({
      source_type: "interstate_guard",
      severity: "high",
      restaurant_id: view.restaurant_ids[0],
      restaurant_name: view.restaurant_name ?? undefined,
      user_id: user.id,
      reason: `Interstate order attempted without explicit confirmation: ${view.interstate_warnings.join(" | ")}`,
      action_taken: "Blocked until user confirms 'I proceed' with interstate_confirmed: true",
    });
    return {
      ok: false,
      error_code: "INTERSTATE_CONFIRM_REQUIRED",
      error: `This order includes interstate delivery: ${view.interstate_warnings.join(" ")} Set interstate_confirmed: true only after the customer explicitly says "I proceed".`,
    };
  }

  store.usedNonces.add(payload.nonce);
  const now = new Date().toISOString();
  const order: Order = {
    id: generateId("TWG"),
    user_id: user.id,
    idempotency_key: input.idempotency_key ?? null,
    restaurant_id: view.restaurant_ids[0],
    restaurant_name: view.restaurant_name ?? view.restaurant_ids.join(", "),
    restaurant_ids: view.restaurant_ids,
    items: view.items.map((i) => ({ ...i })),
    pricing: { ...view.pricing },
    delivery_address: { ...view.delivery_address },
    status: "PLACED",
    eta_minutes: view.eta_minutes ?? 25,
    remaining_minutes: view.eta_minutes ?? 25,
    rider_name: null,
    rider_phone: null,
    timeline: [
      {
        status: "PLACED",
        timestamp: now,
        message: STAGE_MESSAGES.PLACED,
      },
    ],
    created_at: now,
    updated_at: now,
    auto_simulate: true,
    interstate: view.interstate,
    interstate_warnings: view.interstate_warnings,
  };

  store.orders.set(order.id, order);
  if (input.idempotency_key) {
    store.idempotencyMap.set(`${user.id}:${input.idempotency_key}`, order.id);
  }
  clearCart(user);

  return { ok: true, order };
}

export function listUserOrders(user: UserProfile): Order[] {
  store.advanceDueOrders();
  return Array.from(store.orders.values())
    .filter((o) => o.user_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function getUserOrder(user: UserProfile, orderId: string): Order | null {
  store.advanceDueOrders();
  const order = store.orders.get(orderId.toUpperCase());
  if (!order || order.user_id !== user.id) return null;
  return order;
}

export function updateUserPreferences(
  user: UserProfile,
  patch: {
    name?: string;
    diet?: Diet;
    allergens?: Allergen[];
    city?: City;
    budget?: number | null;
    active_address_id?: string;
  }
): UserProfile {
  if (patch.name && patch.name.trim()) {
    const clean = patch.name.trim().slice(0, 50);
    user.name = clean;
    const parts = clean.split(/\s+/).filter(Boolean);
    user.avatar_initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : clean.slice(0, 2).toUpperCase();
  }
  if (patch.diet) user.diet = patch.diet;
  if (patch.allergens) {
    user.allergens = Array.from(new Set(patch.allergens));
  }
  if (patch.city && patch.city !== user.city) {
    user.city = patch.city;
    // Ensure at least one saved address in new city
    const hasCityAddr = user.addresses.some((a) => a.city === patch.city);
    if (!hasCityAddr) {
      user.addresses.push(...store.getAllCityAddresses(patch.city));
    }
    const cityAddr = user.addresses.find((a) => a.city === patch.city)!;
    user.active_address_id = cityAddr.id;
  }
  if (patch.budget !== undefined) user.budget = patch.budget;
  if (patch.active_address_id) {
    const exists = user.addresses.find((a) => a.id === patch.active_address_id);
    if (exists) {
      user.active_address_id = exists.id;
      user.city = exists.city;
    }
  }
  return user;
}

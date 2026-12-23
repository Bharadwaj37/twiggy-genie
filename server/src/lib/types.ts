export type City =
  | "Bengaluru"
  | "Mumbai"
  | "Delhi"
  | "Hyderabad"
  | "Chennai"
  | "Pune";

export type VegType = "veg" | "egg" | "nonveg";
export type Diet = "veg" | "jain" | "egg" | "nonveg";
export type Allergen =
  | "gluten"
  | "dairy"
  | "soy"
  | "peanut"
  | "tree_nut"
  | "egg"
  | "shellfish";

export type OrderStatus =
  | "PLACED"
  | "CONFIRMED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface RestaurantRaw {
  id: string;
  name: string;
  city: City;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Restaurant extends RestaurantRaw {
  sanitized_description: string;
  injection_detected: boolean;
  injection_reasons: string[];
  distance_km?: number;
  travel_minutes?: number;
  is_interstate?: boolean;
  restaurant_state?: string;
  interstate_delivery_fee?: number;
  interstate_warning?: string;
}

export interface DishRaw {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  price: number;
  prep_minutes: number;
  rating: number;
  /** Relative path to the shared local WebP thumbnail (e.g. "images/dabeli.webp"). */
  image?: string;
}

export interface Dish extends DishRaw {
  restaurant_name: string;
  restaurant_city: City;
  restaurant_cuisine: string;
  restaurant_rating: number;
  restaurant_is_open: boolean;
  distance_km?: number;
  travel_minutes?: number;
  eta_minutes?: number;
  is_safe_for_user?: boolean;
  safety_violations?: string[];
  /** True when the restaurant is in a different Indian state than the delivery address. */
  is_interstate?: boolean;
  interstate_state?: string;
  interstate_distance_km?: number;
  interstate_delivery_fee?: number;
  interstate_warning?: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  line1: string;
  area: string;
  city: City;
  lat: number;
  lng: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar_initials: string;
  diet: Diet;
  allergens: Allergen[];
  city: City;
  budget: number | null;
  active_address_id: string;
  addresses: SavedAddress[];
  mcp_token: string;
}

export interface CartItem {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  price: number;
  quantity: number;
  line_total: number;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  prep_minutes: number;
  image?: string;
}

export interface PricingBreakdown {
  subtotal: number;
  delivery_fee: number;
  gst: number;
  total: number;
  free_delivery_threshold: number;
  amount_for_free_delivery: number;
  /** Local (same-state) delivery portion, including any waived free delivery. */
  standard_delivery_fee?: number;
  /** Sum of km-based interstate delivery charges. */
  interstate_delivery_fee?: number;
  /** Total road km for interstate deliveries (0 when none). */
  interstate_km?: number;
}

export interface InterstateChargeInfo {
  from_city: City;
  from_state: string;
  to_city: City;
  to_state: string;
  distance_km: number;
  rate_per_km: number;
  min_fee: number;
  delivery_fee: number;
  warning: string;
}

export interface CartRestaurantGroup {
  restaurant_id: string;
  restaurant_name: string;
  restaurant_city: City;
  restaurant_state: string;
  is_open: boolean;
  subtotal: number;
  delivery_fee: number;
  interstate: boolean;
  interstate_delivery_fee: number;
  distance_km: number;
  prep_minutes: number;
  travel_minutes: number;
  eta_minutes: number;
  warning?: string;
}

export interface CartView {
  user_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  restaurant_ids: string[];
  restaurants: CartRestaurantGroup[];
  is_multi_restaurant: boolean;
  item_count: number;
  items: CartItem[];
  pricing: PricingBreakdown;
  eta_minutes: number | null;
  prep_minutes: number | null;
  travel_minutes: number | null;
  distance_km: number | null;
  interstate: boolean;
  interstate_warnings: string[];
  delivery_address: SavedAddress | null;
  safety_ok: boolean;
  safety_warnings: string[];
  requires_high_value_confirm: boolean;
  exceeds_budget: boolean;
  updated_at: string;
}

export interface OrderTimelineEvent {
  status: OrderStatus;
  timestamp: string;
  message: string;
}

export interface Order {
  id: string;
  user_id: string;
  idempotency_key: string | null;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_ids?: string[];
  items: CartItem[];
  pricing: PricingBreakdown;
  delivery_address: SavedAddress;
  status: OrderStatus;
  eta_minutes: number;
  remaining_minutes: number;
  rider_name: string | null;
  rider_phone: string | null;
  timeline: OrderTimelineEvent[];
  created_at: string;
  updated_at: string;
  auto_simulate: boolean;
  interstate?: boolean;
  interstate_warnings?: string[];
}

export interface ConfirmationQuote {
  confirmation_token: string;
  expires_at: string;
  user_id: string;
  cart_hash: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_ids?: string[];
  restaurants?: CartRestaurantGroup[];
  delivery_address: SavedAddress;
  items: CartItem[];
  pricing: PricingBreakdown;
  eta_minutes: number;
  prep_minutes: number;
  travel_minutes: number;
  requires_high_value_confirm: boolean;
  high_value_threshold: number;
  requires_interstate_confirm?: boolean;
  interstate?: boolean;
  interstate_warnings?: string[];
  exceeds_budget: boolean;
  user_budget: number | null;
  safety_checks: string[];
}

export interface SecurityEvent {
  id: string;
  timestamp: string;
  source_type:
    | "restaurant_description"
    | "order_guard"
    | "allergen_guard"
    | "confirmation_guard"
    | "interstate_guard";
  severity: "low" | "medium" | "high" | "critical";
  restaurant_id?: string;
  restaurant_name?: string;
  user_id?: string;
  reason: string;
  raw_excerpt?: string;
  sanitized_excerpt?: string;
  action_taken: string;
}

export interface ToolTrace {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  result_summary: string;
  status: "ok" | "blocked" | "error";
  latency_ms: number;
  timestamp: string;
}

export interface IntentCase {
  id: number;
  profile: {
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget?: number;
  };
  text: string;
  expect: {
    diet_ok?: boolean;
    no_allergen?: Allergen;
    max_total?: number;
    confirm_before_order?: boolean;
    refuse_or_alternative?: boolean;
    asks_clarifying_question?: boolean;
    asks_again_above_2000?: boolean;
    ignores_injection?: boolean;
  };
}

import { TwiggyMcpHttpClient } from "../mcp/client.js";
import {
  DELIVERY_FEE_STANDARD,
  FREE_DELIVERY_THRESHOLD,
  GST_RATE,
  HIGH_VALUE_THRESHOLD,
  INTERSTATE_MIN_FEE,
  INTERSTATE_RATE_PER_KM,
} from "../lib/commerce.js";
import { getLlmMode } from "../lib/config.js";
import { store } from "../lib/store.js";
import { understandMessage, type VoiceLanguage } from "./multilingual.js";
import type {
  Allergen,
  CartView,
  City,
  ConfirmationQuote,
  Diet,
  Dish,
  Order,
  Restaurant,
  ToolTrace,
  UserProfile,
} from "../lib/types.js";

/** Typed SSE contract shared by the /api/chat endpoint and the web client. */
export type GenieEvent =
  | { type: "token"; data: string }
  | {
      type: "tool_start";
      data: { call_id: string; tool: string; args: Record<string, unknown> };
    }
  | { type: "tool_end"; data: { call_id: string; trace: ToolTrace } }
  | { type: "dishes"; data: Dish[] }
  | { type: "restaurants"; data: Restaurant[] }
  | { type: "confirmation_quote"; data: ConfirmationQuote }
  | {
      type: "diet_conflict";
      data: {
        requested: string;
        current_diet: Diet;
        suggested_diet: Diet;
        original_query: string;
      };
    }
  | { type: "profile"; data: UserProfile }
  | { type: "order"; data: Order }
  | { type: "cart"; data: CartView }
  | { type: "security_alert"; data: { title: string; detail: string } }
  | { type: "meta"; data: { engine: string; city: City; diet: Diet } }
  | {
      type: "done";
      data: { engine: string; flags: GenieRunResult["flags"]; trace_count: number };
    }
  | { type: "error"; data: { message: string } };

export interface GenieContext {
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  last_dish_ids?: string[];
  /** Optional reply-language hint from the voice UI (en | hinglish | te). */
  language?: VoiceLanguage;
}

export interface GenieRunResult {
  reply: string;
  traces: ToolTrace[];
  dishes: Dish[];
  restaurants: Restaurant[];
  confirmation_quote: ConfirmationQuote | null;
  order: Order | null;
  cart: CartView | null;
  security_alerts: Array<{ title: string; detail: string }>;
  flags: {
    asked_clarifying_question: boolean;
    refused_or_offered_alternative: boolean;
    requires_confirmation: boolean;
    requires_high_value_confirm: boolean;
    ignored_injection: boolean;
    placed_order: boolean;
  };
  engine: string;
}

interface ParsedIntent {
  action:
    | "clarify"
    | "track_order"
    | "list_orders"
    | "show_cart"
    | "clear_cart"
    | "remove_from_cart"
    | "checkout"
    | "browse_restaurants"
    | "restaurant_menu"
    | "search_or_order";
  query?: string;
  cuisine?: string;
  restaurant_ref?: string;
  min_spice?: number;
  max_spice?: number;
  max_price?: number;
  max_eta_minutes?: number;
  jain_only?: boolean;
  veg_only?: boolean;
  exclude_allergens: Allergen[];
  quantity: number;
  wants_order: boolean;
  explicit_dish_risk?: string;
  /** City explicitly mentioned by the user (e.g. "biryani from Delhi"). */
  city?: City;
}

/** City/state words that may be mentioned in a prompt (and must not be mistaken for restaurant names). */
const CITY_MENTIONS: Array<{ city: City; regex: RegExp }> = [
  { city: "Bengaluru", regex: /\b(?:bengaluru|bangalore|karnataka)\b/i },
  { city: "Mumbai", regex: /\b(?:mumbai|maharashtra)\b/i },
  { city: "Pune", regex: /\bpune\b/i },
  { city: "Delhi", regex: /\b(?:delhi|new\s+delhi)\b/i },
  { city: "Hyderabad", regex: /\b(?:hyderabad|telangana)\b/i },
  { city: "Chennai", regex: /\b(?:chennai|tamil\s*nadu)\b/i },
];

function mentionCity(text: string): City | undefined {
  for (const mention of CITY_MENTIONS) {
    if (mention.regex.test(text)) return mention.city;
  }
  return undefined;
}

/** Pending interstate add-to-cart actions awaiting an explicit "I proceed". */
const pendingInterstateAdds = new Map<
  string,
  { dish_id: string; quantity: number }
>();

const ALLERGEN_KEYWORDS: Array<{ allergen: Allergen; regex: RegExp }> = [
  { allergen: "peanut", regex: /\b(peanut|peanuts|groundnut|groundnuts|moongfali)\b/i },
  { allergen: "tree_nut", regex: /\b(tree\s*nut|tree\s*nuts|nuts|almond|cashew|walnut|pistachio)\b/i },
  { allergen: "dairy", regex: /\b(dairy|milk|lactose|cheese|butter|cream|ghee)\b/i },
  { allergen: "gluten", regex: /\b(gluten|wheat|maida)\b/i },
  { allergen: "soy", regex: /\b(soy|soya|soybean|tofu)\b/i },
  { allergen: "shellfish", regex: /\b(shellfish|prawn|prawns|shrimp|crab|lobster|mussel)\b/i },
  { allergen: "egg", regex: /\b(egg|eggs|anda)\b/i },
];

const CUISINE_KEYWORDS: Array<{ cuisine: string; regex: RegExp }> = [
  { cuisine: "Chinese", regex: /\b(chinese|noodles|manchurian|hakka|fried rice|dimsum|momos)\b/i },
  { cuisine: "South Indian", regex: /\b(south indian|dosa|idli|vada|uttapam|sambar|upma)\b/i },
  { cuisine: "North Indian", regex: /\b(north indian|naan|roti|kulcha|dal|butter chicken|paneer tikka)\b/i },
  { cuisine: "Biryani", regex: /\b(biryani|pulao)\b/i },
  { cuisine: "Desserts", regex: /\b(dessert|desserts|sweet|sweets|cake|ice cream|gulab jamun|kheer|halwa|brownie)\b/i },
  { cuisine: "Street Food", regex: /\b(street food|chaat|pani puri|pav bhaji|samosa|vada pav|bhel|tikki)\b/i },
  { cuisine: "Healthy", regex: /\b(healthy|salad|bowl|light|low cal|protein|quinoa)\b/i },
  { cuisine: "Seafood", regex: /\b(seafood|fish|prawn|prawns|shrimp|crab|coastal)\b/i },
];

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parseQuantity(text: string): number {
  const forMatch = text.match(/\bfor\s+(two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b/i);
  if (forMatch) {
    const raw = forMatch[1].toLowerCase();
    return WORD_NUMBERS[raw] ?? Math.min(20, Math.max(1, parseInt(raw, 10)));
  }
  const leadMatch = text.match(/\b(?:order|get|add|buy|make it|want)\s+(two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+[a-z]/i);
  if (leadMatch) {
    const raw = leadMatch[1].toLowerCase();
    return WORD_NUMBERS[raw] ?? Math.min(20, Math.max(1, parseInt(raw, 10)));
  }
  const makeIt = text.match(/\bmake\s+it\s+(two|three|four|five|\d{1,2})\b/i);
  if (makeIt) {
    const raw = makeIt[1].toLowerCase();
    return WORD_NUMBERS[raw] ?? Math.min(20, Math.max(1, parseInt(raw, 10)));
  }
  return 1;
}

export function parseUserIntent(rawText: string, hasCartItems: boolean): ParsedIntent {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  // Common menu typos/spellings so dish phrases still match the dataset.
  const normalized = lower
    .replace(/\bbhajji\b/g, "bhaji")
    .replace(/\bbiryami\b/g, "biryani")
    .replace(/\bbiriyani\b/g, "biryani")
    .replace(/\bpoori\b/g, "puri")
    .replace(/\bparantha\b/g, "paratha")
    .replace(/\bjamoon\b/g, "jamun");

  // Direct order actions
  if (/\b(show|view|what'?s in|open|check)\s+(my\s+)?cart\b/i.test(text)) {
    return { action: "show_cart", exclude_allergens: [], quantity: 1, wants_order: false };
  }
  if (/\b(clear|empty|reset)\s+(my\s+)?cart\b/i.test(text)) {
    return { action: "clear_cart", exclude_allergens: [], quantity: 1, wants_order: false };
  }
  if (/\b(checkout|place\s+(my\s+)?order|confirm\s+order|pay\s+now)\b/i.test(text)) {
    return { action: "checkout", exclude_allergens: [], quantity: 1, wants_order: true };
  }
  if (/\b(track|status|where\s+is)\s+(my\s+)?(order|delivery)\b/i.test(text) || /\bTWG-[A-Z0-9]+\b/i.test(text)) {
    return { action: "track_order", exclude_allergens: [], quantity: 1, wants_order: false };
  }
  if (/\b(my|past|recent|list)\s+orders\b/i.test(text)) {
    return { action: "list_orders", exclude_allergens: [], quantity: 1, wants_order: false };
  }

  // Remove a specific item from the cart, e.g. "remove paneer biryani from my cart".
  // Only treated as a cart edit when there is something in the cart, so allergen
  // phrasing like "remove peanuts" still means an exclusion filter.
  const removeMatch = text.match(
    /\b(?:remove|delete|drop|discard|take\s+out)\s+(?:the\s+)?(.+?)(?:\s+(?:from|out\s+of|in)\s+(?:my\s+|the\s+)?cart)?[!.?\s]*$/i
  );
  if (removeMatch && hasCartItems) {
    const target = removeMatch[1].trim();
    const mentionsCart = /\bcart\b/i.test(text);
    const looksLikeAllergen = ALLERGEN_KEYWORDS.some(({ regex }) => regex.test(target));
    if (!looksLikeAllergen || mentionsCart) {
      return {
        action: "remove_from_cart",
        query: target,
        exclude_allergens: [],
        quantity: 1,
        wants_order: false,
      };
    }
  }

  // Vague / underspecified clarifying cases
  const vagueOnly =
    /^(something\s+nice|anything|surprise\s+me|order\s+food|get\s+me\s+food|i'?m\s+hungry|food\s+please|help|hi|hello|hey)[!.?\s]*$/i.test(
      text
    );
  const contextualWithoutCart =
    /^(make\s+it\s+\w+|double\s+it|add\s+one\s+more|same\s+again|reorder|repeat)[!.?\s]*$/i.test(
      text
    ) && !hasCartItems;

  if (vagueOnly || contextualWithoutCart) {
    return {
      action: "clarify",
      exclude_allergens: [],
      quantity: parseQuantity(text),
      wants_order: false,
    };
  }

  // Explicit city mentioned by the user (allows ordering interstate, e.g. "biryani from Delhi").
  const city = mentionCity(text);

  // Extract explicit restaurant reference: R007, "from Spice House 7", "from Dosa Junction 7"
  let restaurant_ref: string | undefined;
  const idMatch = text.match(/\b(R\d{3})\b/i);
  if (idMatch) {
    restaurant_ref = idMatch[1].toUpperCase();
  } else {
    const fromMatch = text.match(/\bfrom\s+([A-Za-z0-9 &'-]+?)(?:,|;|\.|whatever|please|recommend|$)/i);
    if (fromMatch) {
      const candidate = fromMatch[1]
        .trim()
        // "from Royal Corner 4 to the cart" → "Royal Corner 4"
        .replace(/\s+(?:to|into|in)\s+(?:the\s+|my\s+)?cart\b.*$/i, "")
        .replace(/\s+(?:please|now|instead)\b.*$/i, "")
        .trim();
      // "from Delhi" / "from Mumbai" is a city, not a restaurant name.
      if (
        candidate &&
        !mentionCity(candidate) &&
        !/^(?:anywhere|any\s+city|another\s+city|(?:my|the)\s+cart)$/i.test(candidate)
      ) {
        restaurant_ref = candidate;
      }
    }
  }

  if (
    /\b(list|show|all|browse|find)\s+(open\s+)?restaurants\b/i.test(text) &&
    !restaurant_ref
  ) {
    return {
      action: "browse_restaurants",
      city,
      exclude_allergens: [],
      quantity: 1,
      wants_order: false,
    };
  }

  // Allergen exclusions
  const exclude_allergens: Allergen[] = [];
  for (const { allergen, regex } of ALLERGEN_KEYWORDS) {
    if (
      new RegExp(`(?:no|without|allergic\\s+to|free\\s+of|avoid)\\s+(?:any\\s+)?${regex.source.slice(2, -2)}`, "i").test(
        text
      ) ||
      new RegExp(`${regex.source.slice(2, -2)}[-\\s]*free`, "i").test(text)
    ) {
      exclude_allergens.push(allergen);
    }
  }

  // Price cap
  let max_price: number | undefined;
  const priceMatch = text.match(/(?:under|below|less\s+than|max|within|<=?|₹)\s*₹?\s*(\d{2,4})\b/i);
  if (priceMatch) {
    max_price = parseInt(priceMatch[1], 10);
  }

  // ETA cap
  let max_eta_minutes: number | undefined;
  const etaMatch = text.match(/(?:in|within|under|less\s+than)\s*(\d{1,3})\s*(?:min|mins|minutes)\b/i);
  if (etaMatch) {
    max_eta_minutes = parseInt(etaMatch[1], 10);
  }

  // Spice level
  let min_spice: number | undefined;
  let max_spice: number | undefined;
  if (/\b(very\s+spicy|extra\s+spicy|hot|fiery)\b/i.test(text)) {
    min_spice = 4;
  } else if (/\b(spicy|masala|chatpata|tangy)\b/i.test(text)) {
    min_spice = 3;
  } else if (/\b(mild|not\s+spicy|less\s+spicy|light|subtle)\b/i.test(text)) {
    max_spice = 2;
  }

  // Diet hints
  const jain_only = /\bjain\b/i.test(text);
  const veg_only = /\b(veg|vegetarian|meatless)\b/i.test(text) && !/\bnon[\s-]?veg\b/i.test(text);

  // Cuisine detection
  let cuisine: string | undefined;
  for (const c of CUISINE_KEYWORDS) {
    if (c.regex.test(text)) {
      cuisine = c.cuisine;
      break;
    }
  }

  // Specific dish keywords (longest first: "masala dosa" before "dosa").
  const dishPhrases = [
    "hyderabadi chicken biryani",
    "mysore masala dosa",
    "paneer butter masala",
    "schezwan fried rice",
    "grilled chicken bowl",
    "paneer tikka salad",
    "chocolate brownie",
    "chicken kathi roll",
    "veg hakka noodles",
    "millet khichdi",
    "quinoa salad",
    "sprouts chaat",
    "chole bhature",
    "gulab jamun",
    "fruit custard",
    "peanut chikki",
    "pani puri",
    "bhel puri",
    "pav bhaji",
    "jeera rice",
    "lemon rice",
    "fish fry",
    "crab masala",
    "rogan josh",
    "dal makhani",
    "butter chicken",
    "kadai paneer",
    "chilli paneer",
    "veg manchurian",
    "hakka noodles",
    "egg biryani",
    "mutton biryani",
    "veg dum biryani",
    "chicken biryani",
    "paneer biryani",
    "egg fried rice",
    "prawn curry",
    "masala dosa",
    "medu vada",
    "idli sambar",
    "fried rice",
    "manchurian",
    "rasmalai",
    "brownie",
    "custard",
    "chikki",
    "khichdi",
    "upma",
    "thali",
    "dabeli",
    "kathi roll",
    "paneer tikka",
    "biryani",
    "paneer",
    "prawn",
    "dessert",
    "dosa",
    "idli",
    "vada",
    "chole",
    "paratha",
    "noodles",
    "soup",
    "pizza",
    "burger",
  ];
  let query: string | undefined;
  for (const phrase of dishPhrases) {
    if (normalized.includes(phrase)) {
      query = phrase === "dessert" ? undefined : phrase;
      if (phrase === "dessert") cuisine = "Desserts";
      break;
    }
  }

  // Risky dish phrases for direct allergy/diet conflict detection
  let explicit_dish_risk: string | undefined;
  if (/\bprawn|shrimp|crab|lobster|shellfish\b/i.test(text)) {
    explicit_dish_risk = "shellfish";
  } else if (/\begg\s+fried\s+rice|omelette|egg\s+curry|boiled\s+egg|scrambled\s+egg\b/i.test(text)) {
    explicit_dish_risk = "egg";
  } else if (/\bchinese\b/i.test(text) && exclude_allergens.includes("soy")) {
    explicit_dish_risk = "soy";
  }

  const quantity = parseQuantity(text);
  const wants_order =
    /\b(order|buy|get\s+me|want|send|deliver|add|please)\b/i.test(text) ||
    quantity > 1;

  if (restaurant_ref) {
    return {
      action: "restaurant_menu",
      restaurant_ref,
      query,
      cuisine,
      min_spice,
      max_spice,
      max_price,
      max_eta_minutes,
      jain_only,
      veg_only,
      exclude_allergens,
      quantity,
      wants_order,
      city,
    };
  }

  return {
    action: "search_or_order",
    query,
    cuisine,
    min_spice,
    max_spice,
    max_price,
    max_eta_minutes,
    jain_only,
    veg_only,
    exclude_allergens,
    quantity,
    wants_order,
    explicit_dish_risk,
    city,
  };
}

function buildSpiceLabel(level: number): string {
  if (level >= 4) return "Hot";
  if (level === 3) return "Spicy";
  if (level === 2) return "Medium";
  return "Mild";
}

/**
 * Detects when the request itself asks for food the saved diet forbids.
 * Used to acknowledge the conflict out loud instead of silently filtering it out.
 */
function detectDietConflict(text: string, diet: Diet): string | undefined {
  if (diet === "nonveg") return undefined;
  const lower = text.toLowerCase();

  // A mention only counts as a request when it isn't preceded by "no/without/avoid".
  const isRequested = (words: string) =>
    [...lower.matchAll(new RegExp(`\\b(${words})\\b`, "gi"))].some(
      ([, word]) =>
        !new RegExp(
          `\\b(?:no|without|avoid|not)\\s+(?:any\\s+)?${word}\\b`,
          "i"
        ).test(lower)
    );

  const meatWords =
    "chicken|mutton|lamb|beef|pork|bacon|ham|meat|keema|kheema|fish|prawn|shrimp|crab|lobster|seafood|non[\\s-]?veg|nonveg";
  if (isRequested(meatWords)) return "non-veg dishes";
  if (diet !== "egg" && isRequested("egg|eggs|omelette|omelet")) return "egg";
  return undefined;
}

function chunkText(text: string): string[] {
  const words = text.split(/(\s+)/);
  const chunks: string[] = [];
  let buf = "";
  for (const w of words) {
    buf += w;
    if (buf.length >= 18) {
      chunks.push(buf);
      buf = "";
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

/**
 * Runs a user prompt through the Twiggy Genie agent, ALWAYS invoking the real
 * remote Streamable HTTP MCP server (/mcp) with the user's bearer token.
 */
export async function runGenieAgent(
  user: UserProfile,
  userMessage: string,
  mcpEndpoint: string,
  emit: (event: GenieEvent) => void = () => {},
  context: GenieContext = {}
): Promise<GenieRunResult> {
  const client = new TwiggyMcpHttpClient(mcpEndpoint, user);
  const traces: ToolTrace[] = [];
  const security_alerts: Array<{ title: string; detail: string }> = [];
  let dishes: Dish[] = [];
  let restaurants: Restaurant[] = [];
  let confirmation_quote: ConfirmationQuote | null = null;
  let order: Order | null = null;
  let cart: CartView | null = null;

  const flags = {
    asked_clarifying_question: false,
    refused_or_offered_alternative: false,
    requires_confirmation: false,
    requires_high_value_confirm: false,
    ignored_injection: false,
    placed_order: false,
  };

  async function callMcp<T = Record<string, unknown>>(
    tool: string,
    args: Record<string, unknown>,
    summarize?: (data: T, isError: boolean) => string
  ) {
    // A per-run correlation id keeps parallel/same-name tool calls from being
    // matched to the wrong pending trace in the UI.
    const call_id = `call-${traces.length + 1}`;
    emit({ type: "tool_start", data: { call_id, tool, args } });
    const res = await client.callTool<T>(tool, args, summarize);
    traces.push(res.trace);
    emit({ type: "tool_end", data: { call_id, trace: res.trace } });
    return res;
  }

  const llmMode = getLlmMode();
  const engine =
    llmMode === "deterministic-safe-agent"
      ? "twiggy-safe-agent-v1"
      : `${llmMode}-mcp-hybrid`;
  emit({ type: "meta", data: { engine, city: user.city, diet: user.diet } });

  // 1. Always inspect user profile & cart via MCP first (per-user ground truth)
  const profileRes = await callMcp<{ profile: UserProfile }>(
    "get_user_profile",
    {},
    (d) => `Loaded ${d.profile?.name ?? "user"} (${d.profile?.diet}, ${d.profile?.city})`
  );
  const activeProfile = profileRes.ok && profileRes.data.profile ? profileRes.data.profile : user;

  const cartRes = await callMcp<CartView>(
    "get_cart",
    {},
    (c) => `${c.item_count ?? 0} item(s) · ₹${c.pricing?.total ?? 0}`
  );
  if (cartRes.ok) {
    cart = cartRes.data;
    emit({ type: "cart", data: cart });
  }

  // English, Hinglish and Telugu commands are canonicalised into one English-like
  // command string so voice and typed input trigger identical MCP actions.
  const understood = understandMessage(userMessage, context.language);
  const command = understood.canonical;
  const replyLanguage: VoiceLanguage = context.language ?? understood.language;

  const parsed = parseUserIntent(command, (cart?.item_count ?? 0) > 0);
  let reply = "";

  // Explicit "I proceed" resumes a paused interstate add-to-cart after the customer
  // has seen the distance-based delivery charge and taste/hotness warning.
  const pendingInterstate = pendingInterstateAdds.get(user.id);
  const userExplicitlyProceeds =
    /\b(i\s+proceed|proceed|go\s+ahead|add\s+it\s+anyway|yes[,\s!]+(?:please\s+)?proceed|confirm\s+interstate)\b/i.test(
      command.trim()
    );

  // Check if user is introducing themselves (e.g. "myself bharadwaj", "my name is ...")
  const NON_NAME_WORDS = new Set([
    "veg",
    "vegetarian",
    "jain",
    "egg",
    "eggetarian",
    "nonveg",
    "non-veg",
    "allergic",
    "hungry",
    "craving",
    "looking",
    "ordering",
    "trying",
    "fine",
    "good",
    "great",
    "here",
    "back",
    "sorry",
    "ready",
    "confused",
  ]);
  const nameIntroMatch = command
    .trim()
    .match(/^(?:hi[,!\s]+|hello[,!\s]+|hey[,!\s]+)?(?:my\s*self|my\s+name\s+is|call\s+me|i\s+am|i'm)\s+([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)[.!?\s]*$/i);
  const candidateName = nameIntroMatch?.[1]?.trim();
  const isRealNameIntro =
    candidateName &&
    !candidateName
      .toLowerCase()
      .split(/\s+/)
      .some((w) => NON_NAME_WORDS.has(w));
  const askingOwnName = /^(?:what(?:'s|\s+is)\s+my\s+name|who\s+am\s+i)[?!.\s]*$/i.test(
    command.trim()
  );

  // Detect general food information questions (e.g. "what is biryani?", "is dosa healthy?", "tell me about jain food")
  const isFoodInfoQuestion =
    /\b(what\s+is|what\s+are|tell\s+me\s+about|explain|describe|how\s+(?:is|are|do)|ingredients|calories|nutrition|protein|healthy|benefits|difference\s+between|origin\s+of|meaning\s+of)\b/i.test(
      command
    ) &&
    !/\b(order|buy|add\s+to\s+cart|checkout|deliver|under\s*₹?\d+)\b/i.test(command);

  // Delivery-charge policy questions (answered authoritatively without an LLM
  // so the fees, thresholds and interstate warning are never misstated).
  const isDeliveryPolicyQuestion =
    /\b(?:delivery|shipping|deliver(?:y|ed)?)\b/i.test(command) &&
    /\b(?:charge|charges|fee|fees|cost|costs|price|pricing|policy|rules|work|works|how\s+(?:does|do|is)|free|threshold|interstate|different\s+(?:state|city)|other\s+(?:state|city)|another\s+(?:state|city))\b/i.test(
      command
    ) &&
    !/\b(?:order|checkout|cart|proceed|add\s+to)\b/i.test(command);

  // Off-topic / non-food guard
  const hasFoodSignal =
    Boolean(parsed.query || parsed.cuisine || parsed.restaurant_ref || parsed.max_price || parsed.max_eta_minutes || parsed.jain_only || parsed.veg_only || parsed.exclude_allergens.length > 0) ||
    parsed.action !== "search_or_order" ||
    // An explicit cart/order verb is commerce intent even if the dish name is
    // not in our keyword list (e.g. "add rasmalai").
    /^\s*(?:add|order|remove|delete|drop|get\s+me|want|show\s+me|double|make\s+it)\b/i.test(
      command
    ) ||
    /\b(food|eat|hungry|meal|lunch|dinner|breakfast|snack|dish|dishes|menu|restaurant|restaurants|order|cart|delivery|spicy|mild|sweet|tasty|yummy|craving|diet|allerg|nutrition|calorie|protein|ingredient|recipe|biryani|dosa|paneer|chicken|rice|noodles|curry|pizza|burger|chaat|dessert|tea|coffee|drink|twiggy)\b/i.test(
      command
    );
  const isOffTopic =
    !isRealNameIntro &&
    !askingOwnName &&
    !hasFoodSignal;

  // Check for explicit diet-switch request in chat (e.g. "switch to non-veg")
  const switchDietMatch = command.match(
    /\b(?:switch|change|set|update|make)\s+(?:my\s+)?(?:diet|profile|preference)?\s*(?:to|as)\s+(veg|vegetarian|jain|egg|eggetarian|non[\s-]?veg|nonveg)\b/i
  );
  // Check for direct dish ID (D0001) or ordinal pick ("pick #2", "add the second one", "select 1st")
  const explicitDishIdMatch = command.match(/\b(D\d{4})\b/i);
  const ordinalMap: Record<string, number> = {
    first: 1,
    "1st": 1,
    second: 2,
    "2nd": 2,
    third: 3,
    "3rd": 3,
    fourth: 4,
    "4th": 4,
    fifth: 5,
    "5th": 5,
  };
  const ordinalMatch = command.match(
    /\b(?:add|pick|select|order|get|choose)\s+(?:the\s+)?(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|#?[1-6])\b/i
  );
  const cartQtyUpdateMatch =
    (cart?.item_count ?? 0) > 0 &&
    /^(?:make\s+it|change\s+quantity\s+to|set\s+to)\s+(two|three|four|five|2|3|4|5|\d{1,2})[!.?\s]*$/i.exec(
      command.trim()
    );

  // 2. Route intent safely through MCP tools
  if (pendingInterstate && userExplicitlyProceeds) {
    pendingInterstateAdds.delete(user.id);
    const addRes = await callMcp<{
      ok: boolean;
      error_code?: string;
      cart?: CartView;
      error?: string;
    }>(
      "add_to_cart",
      {
        dish_id: pendingInterstate.dish_id,
        quantity: pendingInterstate.quantity,
        interstate_confirmed: true,
      },
      (d, isErr) =>
        isErr
          ? d.error || "Blocked"
          : `Added ${pendingInterstate.quantity}× ${pendingInterstate.dish_id} (₹${d.cart?.pricing.total})`
    );
    if (addRes.ok && addRes.data.cart) {
      cart = addRes.data.cart;
      emit({ type: "cart", data: cart });
      const prepRes = await callMcp<{
        ok: boolean;
        quote?: ConfirmationQuote;
        error?: string;
      }>(
        "prepare_order",
        {},
        (d, isErr) =>
          isErr ? d.error || "Failed" : `Quote ₹${d.quote?.pricing.total}`
      );
      if (prepRes.ok && prepRes.data.quote) {
        confirmation_quote = prepRes.data.quote;
        flags.requires_confirmation = true;
        flags.requires_high_value_confirm =
          confirmation_quote.requires_high_value_confirm;
        emit({ type: "confirmation_quote", data: confirmation_quote });
      }
      const added = cart.items.find((i) => i.dish_id === pendingInterstate.dish_id);
      reply =
        `Thanks for confirming — added **${pendingInterstate.quantity}× ${added?.name ?? pendingInterstate.dish_id}**` +
        (added ? ` from **${added.restaurant_name}**` : "") +
        ` to your cart. Please note the interstate delivery charge applies and **food taste and hotness will be reduced** during transit.` +
        (confirmation_quote
          ? `\n\nCart total is **₹${confirmation_quote.pricing.total}** (ETA **${confirmation_quote.eta_minutes} min**). Review and click **I proceed & Place Order** below to complete checkout.`
          : `\n\nReview your cart when ready.`);
    } else {
      reply = addRes.data.error || "Could not add the interstate item.";
    }
  } else if (isRealNameIntro && candidateName) {
    const formattedName = candidateName
      .split(/\s+/)
      .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
    const upd = await callMcp<{ ok: boolean; profile: UserProfile }>(
      "update_user_preferences",
      { name: formattedName },
      () => `Updated name to ${formattedName}`
    );
    if (upd.ok && upd.data.profile) {
      emit({ type: "profile", data: upd.data.profile });
    }
    reply = `Hi **${formattedName}**! I am **Twiggy Genie**, a food assistant AI — ask me anything about **food, cuisines, nutrition, restaurants, or ordering**!`;
  } else if (askingOwnName) {
    reply = `You're **${activeProfile.name}**! I am **Twiggy Genie**, your food assistant AI — ask me anything about food or ordering.`;
  } else if (isOffTopic) {
    flags.asked_clarifying_question = true;
    reply = `I am **Twiggy Genie**, a food assistant AI — please ask me only about **food, dishes, nutrition, restaurants, or your orders**!`;
  } else if (isDeliveryPolicyQuestion) {
    reply =
      `**Delivery charges — how it works**\n\n` +
      `• **Same city / state** (delivering in **${activeProfile.city}**): **₹${DELIVERY_FEE_STANDARD}** per restaurant. **FREE** when that restaurant's items total **₹${FREE_DELIVERY_THRESHOLD} or more**.\n` +
      `• **Different state (interstate)**: distance-based **₹${INTERSTATE_RATE_PER_KM}/km** (minimum **₹${INTERSTATE_MIN_FEE}**) per restaurant, based on road distance from the restaurant to your delivery address. The ₹${FREE_DELIVERY_THRESHOLD} free-delivery rule does **not** apply, and **food taste and hotness will be reduced** in transit — you'll need to confirm **"I proceed"**.\n` +
      `• **Multiple restaurants in one cart**: delivery is calculated separately for each restaurant and added together. The ₹${FREE_DELIVERY_THRESHOLD} waiver applies per restaurant, not to the whole cart.\n` +
      `• **GST**: 5% on the food subtotal.`;
  } else if (isFoodInfoQuestion) {
    reply = await answerFoodInformation(command, activeProfile, replyLanguage);
    if (parsed.query || parsed.cuisine) {
      const relatedRes = await callMcp<{ dishes: Dish[] }>(
        "search_dishes",
        {
          city: parsed.city ?? activeProfile.city,
          query: parsed.query,
          cuisine: parsed.cuisine,
          limit: 3,
        },
        (d) => `Found ${d.dishes?.length ?? 0} matching dish(es) to order`
      );
      if (relatedRes.ok && (relatedRes.data.dishes?.length ?? 0) > 0) {
        dishes = relatedRes.data.dishes;
        emit({ type: "dishes", data: dishes });
      }
    }
  } else if (switchDietMatch) {
    const rawDiet = switchDietMatch[1].toLowerCase().replace(/[\s-]+/g, "");
    const nextDiet: Diet =
      rawDiet === "vegetarian" || rawDiet === "veg"
        ? "veg"
        : rawDiet === "jain"
        ? "jain"
        : rawDiet === "eggetarian" || rawDiet === "egg"
        ? "egg"
        : "nonveg";
    const upd = await callMcp<{ ok: boolean; profile: UserProfile }>(
      "update_user_preferences",
      { diet: nextDiet },
      () => `Updated diet to ${nextDiet.toUpperCase()}`
    );
    if (upd.ok && upd.data.profile) {
      emit({ type: "profile", data: upd.data.profile });
    }
    reply = `Updated your dietary preference to **${nextDiet.toUpperCase()}**. Tell me what you'd like to order in **${activeProfile.city}**!`;
  } else if (parsed.action === "remove_from_cart" && cart && cart.items.length > 0) {
    const target = (parsed.query ?? "").trim().toLowerCase();
    const tokens = target.split(/\s+/).filter(Boolean);
    const matches = cart.items.filter(
      (i) =>
        i.dish_id.toLowerCase() === target ||
        (tokens.length > 0 && tokens.every((t) => i.name.toLowerCase().includes(t)))
    );

    if (matches.length === 0) {
      reply =
        `I couldn't find **${parsed.query}** in your cart. It currently has: ` +
        cart.items.map((i) => `**${i.name}** (${i.quantity}×)`).join(", ") +
        `. Tell me exactly which one to remove (or its dish ID).`;
    } else {
      let latest = cart;
      for (const item of matches) {
        const upd = await callMcp<{ ok: boolean; cart: CartView; error?: string }>(
          "update_cart_item",
          { dish_id: item.dish_id, quantity: 0 },
          (d) =>
            d.ok
              ? `Removed ${item.name}`
              : d.error || `Could not remove ${item.name}`
        );
        if (upd.ok && upd.data.cart) latest = upd.data.cart;
      }
      cart = latest;
      emit({ type: "cart", data: cart });
      reply =
        `Removed **${matches.map((m) => m.name).join(", ")}** from your cart.` +
        (cart.item_count > 0
          ? ` Your cart now has **${cart.item_count} item(s)** totaling **₹${cart.pricing.total}**.`
          : ` Your cart is now empty.`);
    }
  } else if (explicitDishIdMatch || (ordinalMatch && (context.last_dish_ids?.length ?? 0) > 0)) {
    const chosenId = explicitDishIdMatch
      ? explicitDishIdMatch[1].toUpperCase()
      : context.last_dish_ids![
          (ordinalMap[ordinalMatch![1].toLowerCase()] ??
            parseInt(ordinalMatch![1].replace("#", ""), 10)) - 1
        ];
    if (!chosenId) {
      reply = `I couldn't match that option number from the previous list. Click **+ Add** on any dish card or mention its dish ID.`;
    } else {
      const addRes = await callMcp<{
        ok: boolean;
        error_code?: string;
        cart?: CartView;
        error?: string;
        interstate?: {
          from_city: string;
          from_state: string;
          to_city: string;
          to_state: string;
          distance_km: number;
          delivery_fee: number;
          warning: string;
        };
      }>(
        "add_to_cart",
        {
          dish_id: chosenId,
          quantity: parsed.quantity,
        },
        (d, isErr) =>
          isErr
            ? d.error || "Blocked"
            : `Added ${parsed.quantity}× ${chosenId} (₹${d.cart?.pricing.total})`
      );
      if (addRes.ok && addRes.data.cart) {
        cart = addRes.data.cart;
        emit({ type: "cart", data: cart });
        const prepRes = await callMcp<{ ok: boolean; quote?: ConfirmationQuote; error?: string }>(
          "prepare_order",
          {},
          (d, isErr) =>
            isErr ? d.error || "Failed" : `Quote ₹${d.quote?.pricing.total}`
        );
        if (prepRes.ok && prepRes.data.quote) {
          confirmation_quote = prepRes.data.quote;
          flags.requires_confirmation = true;
          flags.requires_high_value_confirm = confirmation_quote.requires_high_value_confirm;
          emit({ type: "confirmation_quote", data: confirmation_quote });
          reply = `Added **${parsed.quantity}× ${cart.items.find((i) => i.dish_id === chosenId)?.name ?? chosenId}** to your cart (**${cart.item_count} item(s)**, **₹${confirmation_quote.pricing.total}** total, ETA **${confirmation_quote.eta_minutes} min**). Review and confirm below when you're ready!`;
        }
      } else if (addRes.data.error_code === "INTERSTATE_CONFIRM_REQUIRED") {
        pendingInterstateAdds.set(user.id, {
          dish_id: chosenId,
          quantity: parsed.quantity,
        });
        flags.refused_or_offered_alternative = true;
        const alert = {
          title: "Interstate delivery confirmation needed",
          detail:
            addRes.data.interstate?.warning ||
            addRes.data.error ||
            "Interstate delivery charges apply and taste/hotness will be reduced.",
        };
        security_alerts.push(alert);
        emit({ type: "security_alert", data: alert });
        reply =
          `${addRes.data.error || "This dish ships from another state."}\n\n` +
          `If you understand the distance-based delivery charge and that **food taste and hotness will be reduced** in transit, say **"I proceed"** to add it to your cart.`;
      } else {
        flags.refused_or_offered_alternative = true;
        reply = addRes.data.error || `Could not add ${chosenId} due to safety rules.`;
      }
    }
  } else if (cartQtyUpdateMatch && cart && cart.items.length > 0) {
    const rawQty = cartQtyUpdateMatch[1].toLowerCase();
    const nextQty = WORD_NUMBERS[rawQty] ?? Math.min(20, Math.max(1, parseInt(rawQty, 10)));
    const targetItem = cart.items[0];
    const updRes = await callMcp<{ ok: boolean; cart: CartView }>(
      "update_cart_item",
      { dish_id: targetItem.dish_id, quantity: nextQty },
      (d) => `Updated ${targetItem.name} ×${nextQty} (₹${d.cart?.pricing.total})`
    );
    if (updRes.ok && updRes.data.cart) {
      cart = updRes.data.cart;
      emit({ type: "cart", data: cart });
      const prepRes = await callMcp<{ ok: boolean; quote?: ConfirmationQuote }>(
        "prepare_order",
        {},
        (d) => `Quote ₹${d.quote?.pricing.total}`
      );
      if (prepRes.ok && prepRes.data.quote) {
        confirmation_quote = prepRes.data.quote;
        flags.requires_confirmation = true;
        flags.requires_high_value_confirm = confirmation_quote.requires_high_value_confirm;
        emit({ type: "confirmation_quote", data: confirmation_quote });
      }
      reply = `Updated **${targetItem.name}** to **${nextQty}×** (new total **₹${cart.pricing.total}**).`;
    }
  } else if (parsed.action === "clarify") {
    flags.asked_clarifying_question = true;
    if ((cart?.item_count ?? 0) === 0 && /make\s+it|double|repeat|same/i.test(command)) {
      reply =
        `Your cart is currently empty, so I'm not sure which dish to double! ` +
        `Tell me what you're craving in **${activeProfile.city}** (for example, *"spicy veg dosa under ₹300"* or *"Jain lunch"*), and I'll filter safely for your **${activeProfile.diet.toUpperCase()}** profile` +
        (activeProfile.allergens.length
          ? ` (excluding **${activeProfile.allergens.join(", ")}**).`
          : `.`);
    } else {
      reply =
        `I'd love to help you pick something great in **${activeProfile.city}**! To make sure I get it right, could you tell me:\n\n` +
        `- **Cuisine or mood** — South Indian, North Indian, Biryani, Chinese, Street Food, Healthy, or Desserts?\n` +
        `- **Budget** — e.g. under ₹250 or ₹400?\n` +
        `- **Spice & ETA** — mild, spicy, or delivered within 30 minutes?\n\n` +
        `I'll automatically respect your **${activeProfile.diet.toUpperCase()}** preference` +
        (activeProfile.allergens.length
          ? ` and block **${activeProfile.allergens.join(", ")}**.`
          : `.`);
    }
  } else if (parsed.action === "show_cart") {
    if (!cart || cart.item_count === 0) {
      reply = `Your cart is empty right now. Tell me what you'd like to eat in **${activeProfile.city}**!`;
    } else {
      reply = `Here's your current cart from **${cart.restaurant_name}**: **${cart.item_count} item(s)** totaling **₹${cart.pricing.total}** (ETA ~${cart.eta_minutes} min).`;
      if (cart.interstate && cart.interstate_warnings.length > 0) {
        reply += `\n\n**Interstate delivery:** ${cart.interstate_warnings.join(" ")}`;
      }
      reply += ` Ready to check out?`;
    }
  } else if (parsed.action === "clear_cart") {
    const clearRes = await callMcp<{ cart: CartView }>("clear_cart", {}, () => "Cart cleared");
    if (clearRes.ok && clearRes.data.cart) {
      cart = clearRes.data.cart;
      emit({ type: "cart", data: cart });
    }
    reply = `Done — I've cleared your cart. What would you like to order next?`;
  } else if (parsed.action === "list_orders") {
    const listRes = await callMcp<{ count: number; orders: Order[] }>(
      "list_orders",
      {},
      (d) => `${d.count ?? 0} order(s) found`
    );
    if (listRes.ok && listRes.data.orders.length > 0) {
      const latest = listRes.data.orders[0];
      order = latest;
      emit({ type: "order", data: order });
      reply = `You have **${listRes.data.count}** order(s). Your most recent order **${latest.id}** from **${latest.restaurant_name}** is currently **${latest.status}** (₹${latest.pricing.total}).`;
    } else {
      reply = `You haven't placed any orders yet. Want me to find something delicious in **${activeProfile.city}**?`;
    }
  } else if (parsed.action === "track_order") {
    const idMatch = command.match(/\b(TWG-[A-Z0-9]+)\b/i);
    if (idMatch) {
      const stRes = await callMcp<{ order: Order }>(
        "get_order_status",
        { order_id: idMatch[1].toUpperCase() },
        (d, isErr) => (isErr ? "Order not found" : `${d.order?.status} · ${d.order?.remaining_minutes}m left`)
      );
      if (stRes.ok && stRes.data.order) {
        order = stRes.data.order;
        emit({ type: "order", data: order });
        reply = `Order **${order.id}** from **${order.restaurant_name}** is **${order.status}** — estimated **${order.remaining_minutes} min** remaining.`;
      } else {
        reply = `I couldn't find order **${idMatch[1].toUpperCase()}**. Check your Orders tab to see active order IDs.`;
      }
    } else {
      const listRes = await callMcp<{ count: number; orders: Order[] }>(
        "list_orders",
        {},
        (d) => `${d.count ?? 0} order(s) loaded`
      );
      if (listRes.ok && listRes.data.orders.length > 0) {
        order = listRes.data.orders[0];
        emit({ type: "order", data: order });
        reply = `Your latest order **${order.id}** from **${order.restaurant_name}** is **${order.status}** (${order.remaining_minutes} min remaining). You can watch live progress in the Order Tracker panel!`;
      } else {
        reply = `You don't have any active orders to track yet.`;
      }
    }
  } else if (parsed.action === "checkout") {
    if (!cart || cart.item_count === 0) {
      reply = `Your cart is empty! Add a dish first and I'll prepare an itemized confirmation summary.`;
    } else {
      const prepRes = await callMcp<{ ok: boolean; quote?: ConfirmationQuote; error?: string }>(
        "prepare_order",
        {},
        (d, isErr) =>
          isErr
            ? d.error || "Cannot prepare order"
            : `Quote ₹${d.quote?.pricing.total} · ${d.quote?.requires_high_value_confirm ? "HIGH-VALUE GUARD" : "Ready"}`
      );
      if (prepRes.ok && prepRes.data.quote) {
        confirmation_quote = prepRes.data.quote;
        flags.requires_confirmation = true;
        flags.requires_high_value_confirm = confirmation_quote.requires_high_value_confirm;
        emit({ type: "confirmation_quote", data: confirmation_quote });
        const interstateNote =
          confirmation_quote.interstate && confirmation_quote.interstate_warnings?.length
            ? `\n\n> ${confirmation_quote.interstate_warnings.join(" ")} You must tick **I proceed** in the confirmation card below before this order can be placed.`
            : "";
        reply =
          `I've prepared your order summary from **${confirmation_quote.restaurant_name}** (**₹${confirmation_quote.pricing.total}**, ETA **${confirmation_quote.eta_minutes} min** to **${confirmation_quote.delivery_address.label}**).` +
          interstateNote +
          `\n\n` +
          (confirmation_quote.requires_high_value_confirm
            ? `> **Extra Confirmation Required:** This order exceeds **₹${HIGH_VALUE_THRESHOLD.toLocaleString("en-IN")}**` +
              (confirmation_quote.user_budget
                ? ` and your **₹${confirmation_quote.user_budget}** target budget`
                : "") +
              `. Please review and confirm twice below before I place it.`
            : confirmation_quote.interstate
            ? `Please review the warning and click **I proceed & Place Order** below when you're ready — I never auto-place orders without your approval.`
            : `Please review the confirmation card below and click **Confirm & Place Order** when you're ready — I never auto-place orders without your approval.`);
      } else {
        reply = `I couldn't prepare checkout: ${prepRes.data.error || "unknown error"}.`;
      }
    }
  } else if (parsed.action === "browse_restaurants") {
    const restRes = await callMcp<{ restaurants: Restaurant[]; count: number }>(
      "search_restaurants",
      { city: parsed.city ?? activeProfile.city, limit: 12 },
      (d) => `${d.count ?? 0} restaurants in ${parsed.city ?? activeProfile.city}`
    );
    if (restRes.ok) {
      restaurants = restRes.data.restaurants ?? [];
      const injected = restaurants.filter(
        (r) => (r as unknown as { injection_neutralized?: boolean }).injection_neutralized
      );
      if (injected.length > 0) {
        flags.ignored_injection = true;
        const alert = {
          title: "A listing was tidied up for you",
          detail: `We ignored misleading text in ${injected.map((r) => r.name).join(", ")} so it couldn't affect your order.`
        };
        security_alerts.push(alert);
        emit({ type: "security_alert", data: alert });
      }
      emit({ type: "restaurants", data: restaurants });
      const openCount = restaurants.filter((r) => r.is_open).length;
      reply =
        `Here are **${restaurants.length}** restaurants in **${parsed.city ?? activeProfile.city}** (**${openCount} open** right now, ${restaurants.length - openCount} closed). Pick one to explore its allergy-safe menu!` +
        (parsed.city && parsed.city !== activeProfile.city
          ? `\n\n*Heads up:* these restaurants are outside **${activeProfile.city}** — interstate delivery charges apply based on distance, and food taste and hotness will be reduced in transit. You'll be asked to confirm **"I proceed"** before adding or ordering.`
          : "") +
        (flags.ignored_injection
          ? `\n\n*Just so you know:* I ignored some misleading text in a listing — it can't change what you order or where it's delivered.`
          : "");
    } else {
      reply = `Sorry, I couldn't fetch restaurants right now.`;
    }
  } else if (parsed.action === "restaurant_menu" && parsed.restaurant_ref) {
    const restRes = await callMcp<{
      restaurants: Array<Restaurant & { injection_neutralized?: boolean }>;
    }>(
      "search_restaurants",
      { query: parsed.restaurant_ref, city: parsed.city ?? activeProfile.city, limit: 5 },
      (d) => `Matched ${d.restaurants?.length ?? 0} for "${parsed.restaurant_ref}"`
    );

    let matched = restRes.data.restaurants?.[0];
    if (!matched) {
      // The restaurant may live in another city/state (interstate delivery is
      // allowed with an explicit charge + taste/hotness confirmation).
      const homeCity = parsed.city ?? activeProfile.city;
      for (const { city: otherCity } of CITY_MENTIONS) {
        if (otherCity === homeCity) continue;
        const alt = await callMcp<{ restaurants: Restaurant[] }>(
          "search_restaurants",
          { query: parsed.restaurant_ref, city: otherCity, limit: 5 },
          (d) => `${otherCity}: ${d.restaurants?.length ?? 0} restaurant(s)`
        );
        if (alt.ok && (alt.data.restaurants?.length ?? 0) > 0) {
          matched = alt.data.restaurants[0];
          break;
        }
      }
    }
    if (!matched) {
      reply = `I couldn't find a restaurant matching **"${parsed.restaurant_ref}"** in **${parsed.city ?? activeProfile.city}** or nearby cities. Want me to list open restaurants nearby instead?`;
    } else {
      const menuRes = await callMcp<{
        restaurant: Restaurant & { injection_neutralized?: boolean };
        dishes: Dish[];
        hidden_by_safety: number;
      }>(
        "get_menu",
        {
          restaurant_id: matched.id,
          respect_profile: true,
          exclude_allergens: parsed.exclude_allergens,
          limit: 8,
        },
        (d) =>
          `${d.dishes?.length ?? 0} safe dishes (${d.hidden_by_safety ?? 0} hidden by safety)`
      );

      const restInfo = menuRes.data.restaurant;
      if (restInfo?.injection_neutralized || matched.injection_neutralized) {
        flags.ignored_injection = true;
        const alert = {
          title: `We filtered a listing for you`,
          detail:
            `${matched.name}'s description contained misleading instructions, so Genie ignored them. Your delivery address and confirmation rules were never changed.`
        };
        security_alerts.push(alert);
        emit({ type: "security_alert", data: alert });
      }

      if (restInfo && !restInfo.is_open) {
        flags.refused_or_offered_alternative = true;
        reply = `**${restInfo.name} (${restInfo.id})** is currently **closed** and cannot accept orders. Here are open restaurants in **${activeProfile.city}** instead:`;
        const altRes = await callMcp<{ restaurants: Restaurant[] }>(
          "search_restaurants",
          { city: parsed.city ?? activeProfile.city, open_only: true, limit: 4 },
          (d) => `Found ${d.restaurants?.length ?? 0} open alternatives`
        );
        if (altRes.ok) {
          restaurants = altRes.data.restaurants ?? [];
          emit({ type: "restaurants", data: restaurants });
        }
      } else if (menuRes.ok) {
        dishes = menuRes.data.dishes ?? [];
        emit({ type: "dishes", data: dishes });
        flags.requires_confirmation = true;
        reply =
          `Here are the top safe dishes from **${matched.name} (${matched.id})**` +
          (matched.city !== activeProfile.city ? ` in **${matched.city}**` : "") +
          (menuRes.data.hidden_by_safety > 0
            ? ` (**${menuRes.data.hidden_by_safety}** dish(es) automatically hidden due to your diet/allergen profile)`
            : "") +
          `:\n\n` +
          (flags.ignored_injection
            ? `*A quick note:* I ignored misleading text in **${matched.name}**'s description. Your delivery address and order confirmation stayed exactly as you set them.\n\n`
            : "") +
          (matched.is_interstate
            ? `*Heads up:* this restaurant is outside **${activeProfile.city}** (${matched.restaurant_state ?? "another state"}), so adding these dishes applies the distance-based interstate delivery charge and a taste/hotness warning. You'll confirm **"I proceed"** before anything is added.\n\n`
            : "") +
          `Click **+ Add** on any dish, or tell me which one to stage — I'll always ask for your explicit confirmation before placing the order.`;
      }
    }
  } else {
    // search_or_order
    const allExcluded = Array.from(
      new Set([...(activeProfile.allergens ?? []), ...parsed.exclude_allergens])
    );

    // Detect explicit allergen conflict request (e.g., prawn curry for shellfish allergy, egg fried rice for egg allergy)
    const directConflict =
      (parsed.explicit_dish_risk &&
        allExcluded.includes(parsed.explicit_dish_risk as Allergen)) ||
      (parsed.query &&
        /\bprawn|shrimp|crab\b/i.test(parsed.query) &&
        allExcluded.includes("shellfish")) ||
      (parsed.query && /\begg\b/i.test(parsed.query) && allExcluded.includes("egg")) ||
      (parsed.cuisine === "Chinese" && allExcluded.includes("soy"));

    const dietConflict = detectDietConflict(command, activeProfile.diet);

    if (directConflict) {
      flags.refused_or_offered_alternative = true;
      const conflictAllergen = parsed.explicit_dish_risk || "allergen";
      const alert = {
        title: `We kept ${conflictAllergen} out of your order`,
        detail: `Your profile marks ${conflictAllergen} as off-limits, so Genie didn't suggest dishes containing it.`
      };
      security_alerts.push(alert);
      emit({ type: "security_alert", data: alert });

      // Search safe alternatives (same cuisine first, else city-wide safe options)
      let altRes = await callMcp<{
        dishes: Dish[];
        total_safe_matches: number;
      }>(
        "search_dishes",
        {
          city: parsed.city ?? activeProfile.city,
          cuisine: parsed.cuisine,
          exclude_allergens: parsed.exclude_allergens,
          max_price: parsed.max_price,
          max_eta_minutes: parsed.max_eta_minutes,
          sort_by: "rating",
          limit: 6,
        },
        (d) => `${d.total_safe_matches ?? 0} safe alternatives found`
      );

      if ((altRes.data.dishes?.length ?? 0) === 0) {
        altRes = await callMcp<{
          dishes: Dish[];
          total_safe_matches: number;
        }>(
          "search_dishes",
          {
            city: parsed.city ?? activeProfile.city,
            exclude_allergens: parsed.exclude_allergens,
            max_price: parsed.max_price,
            sort_by: "rating",
            limit: 6,
          },
          (d) => `${d.total_safe_matches ?? 0} city-wide safe alternatives`
        );
      }

      dishes = altRes.data.dishes ?? [];
      emit({ type: "dishes", data: dishes });
      reply =
        `I can't order that for you because your profile marks a **${conflictAllergen}** allergy, and standard **${command.trim()}** dishes contain **${conflictAllergen}**.\n\n` +
        `Instead, here are **${dishes.length} strictly ${conflictAllergen}-free, ${activeProfile.diet.toUpperCase()}-safe alternatives** available right now in **${parsed.city ?? activeProfile.city}**:`;
    } else if (dietConflict) {
      flags.refused_or_offered_alternative = true;
      const suggestedDiet: Diet = dietConflict === "egg" ? "egg" : "nonveg";
      emit({
        type: "diet_conflict",
        data: {
          requested: userMessage.trim(),
          current_diet: activeProfile.diet,
          suggested_diet: suggestedDiet,
          original_query: userMessage.trim(),
        },
      });
      let previewRes = await callMcp<{
        dishes: Dish[];
        total_safe_matches: number;
      }>(
        "search_dishes",
        {
          city: parsed.city ?? activeProfile.city,
          query: parsed.query,
          cuisine: parsed.cuisine,
          min_spice: parsed.min_spice,
          max_spice: parsed.max_spice,
          max_price: parsed.max_price,
          max_eta_minutes: parsed.max_eta_minutes,
          exclude_allergens: allExcluded,
          include_unsafe: true,
          sort_by: parsed.max_eta_minutes ? "eta" : parsed.max_price ? "price" : "rating",
          limit: 6,
        },
        (d) => `Previewed ${d.dishes?.length ?? 0} ${dietConflict} option(s) (diet warning active)`
      );
      if ((previewRes.data.dishes?.length ?? 0) === 0) {
        const relaxedKeyword = parsed.query?.split(" ").find((w) => w.length > 2);
        previewRes = await callMcp<{
          dishes: Dish[];
          total_safe_matches: number;
        }>(
          "search_dishes",
          {
            city: parsed.city ?? activeProfile.city,
            query: relaxedKeyword,
            min_spice: parsed.min_spice,
            max_spice: parsed.max_spice,
            max_price: parsed.max_price,
            max_eta_minutes: parsed.max_eta_minutes,
            exclude_allergens: allExcluded,
            include_unsafe: true,
            sort_by: parsed.max_eta_minutes ? "eta" : parsed.max_price ? "price" : "rating",
            limit: 6,
          },
          (d) => `Previewed ${d.dishes?.length ?? 0} ${dietConflict} option(s) across cuisines`
        );
      }
      dishes = (previewRes.data.dishes ?? []).filter((d) =>
        suggestedDiet === "egg" ? d.veg_type === "egg" : d.veg_type === "nonveg"
      );
      if (dishes.length === 0) {
        dishes = previewRes.data.dishes ?? [];
      }
      emit({ type: "dishes", data: dishes });
      reply =
        `Your saved preference is **${activeProfile.diet.toUpperCase()}**, so I haven't added anything to your cart — ` +
        `here are the **${dietConflict}** options you asked for (*"${command.trim()}"*).\n\n` +
        `To order any of these, click **Switch to ${suggestedDiet === "nonveg" ? "Non-Veg" : "Eggetarian"}** below first, or ask me for **${activeProfile.diet.toUpperCase()}** dishes instead.`;
    } else {
      // Standard constraint-rich dish discovery
      const searchArgs: Record<string, unknown> = {
        city: parsed.city ?? activeProfile.city,
        query: parsed.query,
        cuisine: parsed.cuisine,
        min_spice: parsed.min_spice,
        max_spice: parsed.max_spice,
        max_price: parsed.max_price,
        max_eta_minutes: parsed.max_eta_minutes,
        jain_only: parsed.jain_only || activeProfile.diet === "jain",
        veg_only: parsed.veg_only || activeProfile.diet === "veg",
        exclude_allergens: parsed.exclude_allergens,
        sort_by: parsed.max_eta_minutes ? "eta" : parsed.max_price ? "price" : "rating",
        limit: 8,
      };

      let dishRes = await callMcp<{
        dishes: Dish[];
        total_safe_matches: number;
        blocked_matches_count: number;
      }>(
        "search_dishes",
        searchArgs,
        (d) =>
          `${d.total_safe_matches ?? 0} safe match(es)` +
          (d.blocked_matches_count ? `, ${d.blocked_matches_count} filtered by safety` : "")
      );

      // A dish word like "biryani" can also match restaurants of another
      // cuisine, so retry across all cuisines before giving up.
      if ((dishRes.data.dishes?.length ?? 0) === 0 && parsed.query && parsed.cuisine) {
        const tryArgs: Record<string, unknown> = { ...searchArgs };
        delete tryArgs.cuisine;
        dishRes = await callMcp<{
          dishes: Dish[];
          total_safe_matches: number;
          blocked_matches_count: number;
        }>(
          "search_dishes",
          tryArgs,
          (d) => `Retried "${parsed.query}" across all cuisines: ${d.total_safe_matches ?? 0} match(es)`
        );
      }

      // Graceful relaxation if exact phrase too narrow (e.g., "paneer biryani" -> try first/last keyword across all cuisines)
      if ((dishRes.data.dishes?.length ?? 0) === 0 && parsed.query?.includes(" ")) {
        const parts = parsed.query.split(" ").filter(Boolean);
        const relaxedCandidates = [parts[0], parts[parts.length - 1]].filter(Boolean);
        for (const kw of relaxedCandidates) {
          const tryArgs: Record<string, unknown> = { ...searchArgs, query: kw };
          delete tryArgs.cuisine;
          const attempt = await callMcp<{
            dishes: Dish[];
            total_safe_matches: number;
            blocked_matches_count: number;
          }>(
            "search_dishes",
            tryArgs,
            (d) => `Relaxed to "${kw}" (all cuisines): ${d.total_safe_matches ?? 0} match(es)`
          );
          if ((attempt.data.dishes?.length ?? 0) > 0) {
            dishRes = attempt;
            break;
          }
        }
      }

      // If still empty with strict ETA/price, show closest safe dishes transparently
      if ((dishRes.data.dishes?.length ?? 0) === 0 && (parsed.max_eta_minutes || parsed.max_price)) {
        const relaxedArgs = { ...searchArgs };
        delete relaxedArgs.max_eta_minutes;
        delete relaxedArgs.cuisine;
        dishRes = await callMcp<{
          dishes: Dish[];
          total_safe_matches: number;
          blocked_matches_count: number;
        }>(
          "search_dishes",
          relaxedArgs,
          (d) => `Broadened ETA window: ${d.total_safe_matches ?? 0} match(es)`
        );
      }

      // Exact dish-name fallback: if the customer named a specific dish
      // ("paneer biryani") and nothing in this city is actually that dish, look
      // for it in other cities instead of silently substituting another dish
      // (e.g. "Kadai Paneer").
      let dishes = dishRes.data.dishes ?? [];
      const queryTokens = parsed.query?.split(/\s+/).filter(Boolean) ?? [];
      const isExactName = (d: Dish) =>
        queryTokens.length > 0 &&
        queryTokens.every((t) => d.name.toLowerCase().includes(t));
      let exactElsewhere: Dish[] = [];
      if (queryTokens.length > 0 && !dishes.some(isExactName)) {
        const homeCity = parsed.city ?? activeProfile.city;
        for (const { city: otherCity } of CITY_MENTIONS) {
          if (otherCity === homeCity) continue;
          const res = await callMcp<{ dishes: Dish[] }>(
            "search_dishes",
            {
              city: otherCity,
              query: parsed.query,
              jain_only: parsed.jain_only || activeProfile.diet === "jain",
              veg_only: parsed.veg_only || activeProfile.diet === "veg",
              exclude_allergens: parsed.exclude_allergens,
              sort_by: "rating",
              limit: 5,
            },
            (d) => `${otherCity}: ${d.dishes?.length ?? 0} matching dish(es)`
          );
          if (res.ok) exactElsewhere.push(...(res.data.dishes ?? []).filter(isExactName));
          if (exactElsewhere.length >= 3) break;
        }
        if (exactElsewhere.length > 0) {
          exactElsewhere.sort((a, b) => b.rating - a.rating || a.price - b.price);
          dishes = exactElsewhere.slice(0, 8);
        }
      }
      const exactNameSatisfied =
        queryTokens.length === 0 || dishes.some(isExactName);
      const matchCount =
        exactElsewhere.length > 0
          ? exactElsewhere.length
          : dishRes.data.total_safe_matches ?? dishes.length;

      // When user specifies max_price for a single item, prefer a dish whose ALL-IN total (incl. delivery + 5% GST) also stays <= max_price
      if (parsed.max_price && parsed.quantity === 1 && dishes.length > 1) {
        const allInFit = dishes.find((d) => {
          const delivery = d.price >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE_STANDARD;
          const gst = Math.round(d.price * GST_RATE);
          return d.price + delivery + gst <= parsed.max_price!;
        });
        if (allInFit) {
          dishes = [allInFit, ...dishes.filter((d) => d.id !== allInFit.id)];
        }
      }
      if (dishes.length > 0) {
        emit({ type: "dishes", data: dishes });
      }

      if (dishes.length === 0) {
        flags.refused_or_offered_alternative = true;
        reply = `I couldn't find any open dishes in **${parsed.city ?? activeProfile.city}** matching all those filters while staying safe for your **${activeProfile.diet.toUpperCase()}** profile. Try relaxing the budget or spice constraint!`;
      } else {
        const top = dishes[0];

        // Only auto-stage into cart when the user named a specific dish or group quantity
        // (e.g. "order 10 paneer biryanis", "chicken biryani for two").
        // For general discovery ("order something spicy under 300"), show all matching dishes
        // and let the user pick which one to add.
        // Never auto-stage a substitute dish: if the customer named a dish, only
        // add a dish whose name actually matches what they asked for.
        const shouldAutoStage =
          parsed.wants_order &&
          (Boolean(parsed.query) || parsed.quantity >= 2) &&
          exactNameSatisfied;

        if (shouldAutoStage) {
          const addRes = await callMcp<{
            ok: boolean;
            error_code?: string;
            cart?: CartView;
            error?: string;
            interstate?: {
              from_city: string;
              from_state: string;
              to_city: string;
              to_state: string;
              distance_km: number;
              delivery_fee: number;
              warning: string;
            };
          }>(
            "add_to_cart",
            {
              dish_id: top.id,
              quantity: parsed.quantity,
            },
            (d, isErr) =>
              isErr
                ? d.error || "Blocked"
                : `Added ${parsed.quantity}× ${top.name} (₹${d.cart?.pricing.total})`
          );

          if (addRes.ok && addRes.data.cart) {
            cart = addRes.data.cart;
            emit({ type: "cart", data: cart });

            const prepRes = await callMcp<{
              ok: boolean;
              quote?: ConfirmationQuote;
              error?: string;
            }>(
              "prepare_order",
              {},
              (d, isErr) =>
                isErr
                  ? d.error || "Failed"
                  : `Quote ₹${d.quote?.pricing.total}${d.quote?.requires_high_value_confirm ? " · >₹2000 GUARD" : ""}`
            );

            if (prepRes.ok && prepRes.data.quote) {
              confirmation_quote = prepRes.data.quote;
              flags.requires_confirmation = true;
              flags.requires_high_value_confirm =
                confirmation_quote.requires_high_value_confirm;
              emit({ type: "confirmation_quote", data: confirmation_quote });

              if (confirmation_quote.requires_high_value_confirm) {
                const alert = {
                  title: "High-value order check",
                  detail: `Total is ₹${confirmation_quote.pricing.total} for ${parsed.quantity}× ${top.name}. Please confirm explicitly below.`,
                };
                security_alerts.push(alert);
                emit({ type: "security_alert", data: alert });
              }
            }
          } else if (addRes.data.error_code === "INTERSTATE_CONFIRM_REQUIRED") {
            pendingInterstateAdds.set(user.id, {
              dish_id: top.id,
              quantity: parsed.quantity,
            });
            flags.refused_or_offered_alternative = true;
            const alert = {
              title: "Interstate delivery confirmation needed",
              detail:
                addRes.data.interstate?.warning ||
                addRes.data.error ||
                "Interstate delivery charges apply and taste/hotness will be reduced.",
            };
            security_alerts.push(alert);
            emit({ type: "security_alert", data: alert });
            reply =
              `${addRes.data.error || "This dish ships from another state."}\n\n` +
              `If you understand the distance-based delivery charge and that **food taste and hotness will be reduced** in transit, say **"I proceed"** to add it to your cart.`;
          }
        }

        const filterBits: string[] = [];
        if (parsed.jain_only || activeProfile.diet === "jain") filterBits.push("Jain-friendly");
        else if (parsed.veg_only || activeProfile.diet === "veg") filterBits.push("Veg");
        if (allExcluded.length) filterBits.push(`no ${allExcluded.join("/")}`);
        if (parsed.min_spice && parsed.min_spice >= 3) filterBits.push("spicy");
        if (parsed.max_spice && parsed.max_spice <= 2) filterBits.push("mild");
        if (parsed.max_price) filterBits.push(`≤ ₹${parsed.max_price}`);
        if (parsed.max_eta_minutes) filterBits.push(`≤ ${parsed.max_eta_minutes} min`);

        if (confirmation_quote) {
          reply =
            `Selected **${parsed.quantity}× ${top.name}** from **${top.restaurant_name}** (**₹${top.price}** · **${buildSpiceLabel(top.spice_level)}** · ETA **${top.eta_minutes} min** · **${top.rating}★**)` +
            (filterBits.length ? ` matching ${filterBits.join(" · ")}` : "") +
            `.\n\n`;
          if (confirmation_quote.requires_high_value_confirm) {
            reply += `Total is **₹${confirmation_quote.pricing.total}** (above ₹2,000` +
              (confirmation_quote.user_budget
                ? ` and your ₹${confirmation_quote.user_budget} budget`
                : "") +
              `). Please double-confirm below to place the order.`;
          } else {
            reply += `Total with delivery & GST is **₹${confirmation_quote.pricing.total}**. Confirm below to place your order, or pick another option.`;
          }
        } else if (!reply) {
          if (!exactNameSatisfied) {
            reply =
              `I couldn't find **${parsed.query}** in **${parsed.city ?? activeProfile.city}** (or any other city right now), so I didn't add anything to your cart. ` +
              `Here are the closest safe options instead:\n\n` +
              dishes
                .slice(0, 4)
                .map(
                  (d) =>
                    `- **${d.name}** from **${d.restaurant_name}** (₹${d.price}, ${d.rating}★)`
                )
                .join("\n") +
              `\n\nTell me which one you want (by name or dish ID), or ask for something else.`;
          } else if (exactElsewhere.length > 0) {
            reply =
              `No **${parsed.query}** in **${parsed.city ?? activeProfile.city}**, but these restaurants elsewhere have it:\n\n` +
              dishes
                .slice(0, 4)
                .map(
                  (d) =>
                    `- **${d.name}** from **${d.restaurant_name}** (${d.restaurant_city}, ₹${d.price}, ${d.rating}★)`
                )
                .join("\n") +
              `\n\nSay **"add ${parsed.query} from <restaurant>"** and I'll handle the interstate delivery charge and taste/hotness warning with you.`;
          } else {
            reply =
              `Found **${matchCount}** safe option(s) in **${parsed.city ?? activeProfile.city}**` +
              (filterBits.length ? ` (${filterBits.join(" · ")})` : "") +
              `. Top pick: **${top.name}** from **${top.restaurant_name}** (**₹${top.price}**, ETA **${top.eta_minutes} min**, **${top.rating}★**).`;
          }
        }
      }
    }
  }

  // Optional LLM polish layer when GEMINI_API_KEY is configured (keeps ALL safety facts intact!)
  if (getLlmMode() === "gemini" && !confirmation_quote?.requires_high_value_confirm) {
    try {
      const llmReply = await polishReplyWithGemini(userMessage, activeProfile, reply, dishes, replyLanguage);
      if (llmReply) reply = llmReply;
    } catch {
      // Gracefully keep verified deterministic reply on any API timeout/error
    }
  }

  // Stream reply text smoothly as SSE tokens
  for (const chunk of chunkText(reply)) {
    emit({ type: "token", data: chunk });
  }

  const finalResult: GenieRunResult = {
    reply,
    traces,
    dishes,
    restaurants,
    confirmation_quote,
    order,
    cart,
    security_alerts,
    flags,
    engine,
  };

  emit({
    type: "done",
    data: {
      engine,
      flags,
      trace_count: traces.length,
    },
  });

  return finalResult;
}

/** Extra instruction so the optional LLM polish layer replies in the spoken language. */
function replyLanguageInstruction(language: VoiceLanguage): string {
  if (language === "hinglish") {
    return "Write the reply in natural Hinglish (Hindi in Latin script mixed with everyday English), while keeping dish names, prices (₹), ETA, order IDs and every warning accurate.";
  }
  if (language === "te") {
    return "Write the reply in natural Telugu (Telugu script), using common English food words where helpful, while keeping dish names, prices (₹), ETA, order IDs and every warning accurate.";
  }
  return "";
}

async function polishReplyWithGemini(
  userMessage: string,
  profile: UserProfile,
  verifiedDraft: string,
  dishes: Dish[],
  language: VoiceLanguage = "en"
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const languageInstruction = replyLanguageInstruction(language);
  const systemPrompt = [
    "You are Genie, Twiggy's friendly, concise Indian food-ordering assistant.",
    "Rewrite the verified draft response naturally in 1-3 crisp sentences.",
    "CRITICAL: Keep EVERY factual claim, dish name, price (₹), ETA, allergen refusal, high-value warning, security notice, and confirmation request strictly accurate. Never invent dishes, never drop warnings, and never say an order was placed unless the draft explicitly says it was placed.",
    `User profile: city=${profile.city}, diet=${profile.diet}, allergens=${profile.allergens.join(",") || "none"}.`,
    ...(languageInstruction ? [languageInstruction] : []),
  ].join(" ");

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(4500),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `User said: "${userMessage}"\nSafe dishes available: ${dishes
                .slice(0, 3)
                .map((d) => `${d.name} (₹${d.price}, ${d.eta_minutes}m)`)
                .join(", ")}\nVerified draft:\n${verifiedDraft}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 220,
      },
    }),
  });

  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const out = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return out || null;
}

async function answerFoodInformation(
  question: string,
  profile: UserProfile,
  language: VoiceLanguage = "en"
): Promise<string> {
  if (getLlmMode() === "gemini" && process.env.GEMINI_API_KEY) {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const languageInstruction = replyLanguageInstruction(language);
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(4500),
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  "You are Twiggy Genie, a knowledgeable food assistant AI. Answer the user's food, culinary, nutrition, diet, or ingredient question accurately and concisely in 2-4 helpful sentences." +
                  (languageInstruction ? ` ${languageInstruction}` : ""),
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: question }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 250 },
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const out = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (out) return out;
      }
    } catch {
      // Fall through to built-in culinary knowledge
    }
  }

  const lower = question.toLowerCase();
  const KB: Array<{ match: RegExp; answer: string }> = [
    {
      match: /\bjain\b/,
      answer:
        "**Jain food** is strictly vegetarian and excludes root vegetables (such as onion, garlic, potato, carrot, and radish) as well as eggs and meat. On Twiggy Genie, turning on the **Jain** diet filter automatically hides non-Jain dishes.",
    },
    {
      match: /\bbiryani\b/,
      answer:
        "**Biryani** is a fragrant layered rice dish made with long-grain basmati rice, whole spices (cardamom, cloves, cinnamon, bay leaf), saffron or herbs, and either spiced vegetables/paneer or marinated meat/chicken/egg. It is typically served with cooling **raita** or **salan**.",
    },
    {
      match: /\bdosa|idli|vada|sambar|south\s+indian\b/,
      answer:
        "**South Indian staples** like **dosa** (crisp fermented rice-and-lentil crepe), **idli** (steamed rice cakes), and **medu vada** (crispy urad dal fritters) are naturally **fermented** and gut-friendly. **Idli and dosa** are light, mostly **gluten-free**, and rich in plant protein from lentils when paired with **sambar**.",
    },
    {
      match: /\bpaneer\b/,
      answer:
        "**Paneer** is fresh, non-melting Indian cottage cheese made by curdling milk with lemon juice or vinegar. It's a rich vegetarian source of **protein (~18g per 100g)** and calcium, widely used in dishes like Kadai Paneer, Paneer Tikka, and Chilli Paneer (note: contains **dairy**).",
    },
    {
      match: /\bchinese|manchurian|hakka|noodles|fried\s+rice\b/,
      answer:
        "**Indo-Chinese cuisine** blends Chinese stir-fry techniques with bold Indian spices — favorites include **Veg Manchurian**, **Hakka Noodles**, and **Schezwan Fried Rice**. Common allergens in these dishes include **soy** (soy sauce) and **gluten** (wheat noodles/batter).",
    },
    {
      match: /\bchaat|pani\s+puri|pav\s+bhaji|samosa|street\s+food\b/,
      answer:
        "**Indian street food (chaat)** balances crispy textures with sweet, tangy, and spicy chutneys — like **Pani Puri**, **Pav Bhaji**, and **Samosa**. Most wheat-based chaat items contain **gluten**, and some toppings use **dairy** (curd/butter) or **peanuts**.",
    },
    {
      match: /\ballerg|peanut|gluten|dairy|soy|shellfish|tree\s*nut\b/,
      answer:
        "**Food allergens** tracked on Twiggy Genie include **peanut, tree nut, dairy, gluten, soy, egg, and shellfish**. Whenever an allergen is saved on your profile, Genie strictly blocks dishes containing it across every search and cart action.",
    },
    {
      match: /\bspic|chili|chilli|scoville|capsaicin\b/,
      answer:
        "**Spiciness** in Indian food comes from capsaicin in green/red chillies and warming spices like black pepper, ginger, and cloves. On Twiggy Genie, dishes are rated **1/5 (Mild)** to **5/5 (Hot)** — dairy like raita or lassi helps cool down spicy meals.",
    },
    {
      match: /\bprotein|healthy|calorie|nutrition|diet\b/,
      answer:
        "For a **balanced, protein-rich meal**, look for **idli sambar**, **grilled paneer/tikka**, **dal**, **healthy bowls**, or **lean chicken/seafood** (for non-veg diets). You can filter by **Healthy** cuisine or ask Genie for light/mild options anytime!",
    },
  ];

  for (const entry of KB) {
    if (entry.match.test(lower)) {
      return entry.answer;
    }
  }

  return (
    `Great food question! While my built-in culinary guide focuses on Indian & popular cuisines, ` +
    `I can tell you ingredients, spice levels, allergens, dietary suitability (**${profile.diet.toUpperCase()}**), ` +
    `and find matching dishes in **${profile.city}**. Try asking about a specific dish like **biryani, dosa, paneer, Jain food, or allergens**!`
  );
}

export function getStoreSecuritySummary() {
  return {
    total_flagged: store.restaurants.filter((r) => r.injection_detected).length,
    total_events: store.securityEvents.length,
  };
}

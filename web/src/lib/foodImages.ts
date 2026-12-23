/**
 * Local WebP dish imagery (46 shared thumbnails from the Twiggy dataset).
 * Every dish record carries its own `image` path, so variants of the same food
 * (Regular / Large / Special / Combo) resolve to the same local file.
 */

/** Local generic food photo used when a dish thumbnail is missing or fails. */
export const FALLBACK_DISH_IMAGE = "/images/veg_thali_coastal.webp";

/** Turn the dataset's relative `images/x.webp` path into a root-absolute URL. */
export function localImagePath(image?: string): string | undefined {
  if (!image) return undefined;
  const clean = image.replace(/^\.?\//, "").replace(/^\/+/, "");
  return clean ? `/${clean}` : undefined;
}

const img = (file: string) => `/images/${file}.webp`;

/** Curated local pools per food family, used for cuisine covers and fallbacks. */
const LOCAL_POOLS = {
  biryani: [img("hyderabadi_chicken_biryani"), img("veg_dum_biryani"), img("egg_biryani"), img("mutton_biryani")],
  dosa: [img("masala_dosa"), img("mysore_masala_dosa"), img("idli_sambar"), img("medu_vada"), img("rava_upma")],
  curry: [img("paneer_butter_masala"), img("dal_makhani"), img("kadai_paneer"), img("butter_chicken"), img("rogan_josh")],
  chinese: [img("veg_hakka_noodles"), img("schezwan_fried_rice"), img("veg_manchurian"), img("kung_pao_chicken"), img("chilli_paneer")],
  street: [img("pav_bhaji"), img("pani_puri"), img("bhel_puri"), img("vada_pav"), img("dabeli"), img("chole_bhature")],
  healthy: [img("quinoa_salad"), img("sprouts_chaat"), img("paneer_tikka_salad"), img("millet_khichdi"), img("grilled_chicken_bowl")],
  dessert: [img("gulab_jamun"), img("rasmalai"), img("fruit_custard"), img("chocolate_brownie"), img("peanut_chikki")],
  seafood: [img("prawn_curry"), img("fish_fry"), img("crab_masala"), img("chettinad_chicken")],
  rice: [img("jeera_rice"), img("lemon_rice"), img("egg_fried_rice")],
  general: [img("veg_thali_coastal"), img("paneer_biryani"), img("aloo_paratha"), img("chicken_kathi_roll")],
} as const;

type PoolName = keyof typeof LOCAL_POOLS;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pick(pool: PoolName, seed: string): string {
  const list = LOCAL_POOLS[pool];
  return list[hash(seed) % list.length];
}

const CUISINE_POOL: Record<string, PoolName> = {
  Biryani: "biryani",
  "South Indian": "dosa",
  "North Indian": "curry",
  Chinese: "chinese",
  "Street Food": "street",
  Healthy: "healthy",
  Desserts: "dessert",
  Seafood: "seafood",
};

export function cuisineImage(cuisine: string, seed = cuisine, _width?: number): string {
  return pick(CUISINE_POOL[cuisine] ?? "general", seed);
}

export function dishImage(
  dish: { id: string; name: string; restaurant_cuisine: string; image?: string },
  _width?: number
): string {
  // The dataset's own mapping always wins.
  const local = localImagePath(dish.image);
  if (local) return local;

  // Fall back to a related local thumbnail by dish name, then cuisine.
  const name = dish.name.toLowerCase();
  let pool: PoolName = CUISINE_POOL[dish.restaurant_cuisine] ?? "general";
  if (/biryani|pulao/.test(name)) pool = "biryani";
  else if (/dosa|idli|vada|uttapam|upma/.test(name)) pool = "dosa";
  else if (/fried rice|noodle|manchurian|soup|chilli|chili|momo/.test(name)) pool = "chinese";
  else if (/salad|sprout|quinoa|khichdi|bowl/.test(name)) pool = "healthy";
  else if (/cake|sweet|dessert|gulab|halwa|kheer|jamun|brownie|ice cream|payasam|chikki|custard/.test(name))
    pool = "dessert";
  else if (/fish|prawn|shrimp|crab|lobster/.test(name)) pool = "seafood";
  else if (/rice/.test(name)) pool = "rice";
  else if (/chaat|puri|bhaji|vada pav|dabeli|bhel|paratha/.test(name)) pool = "street";
  else if (/paneer|chicken|mutton|curry|masala|butter|kebab|tikka/.test(name)) pool = "curry";
  return pick(pool, dish.id + dish.name);
}

export function restaurantImage(
  restaurant: { id: string; name: string; cuisine: string },
  _width = 900
): string {
  return cuisineImage(restaurant.cuisine, restaurant.id + restaurant.name);
}

export const HERO_IMAGE = img("veg_thali_coastal");
export const HERO_IMAGE_ALT = img("hyderabadi_chicken_biryani");
export const RESTAURANT_COVER = img("veg_thali_coastal");

/** Small editorial tags derived from real dish metadata (no invented facts). */
export function dishTags(dish: {
  rating: number;
  spice_level: number;
  prep_minutes: number;
  restaurant_cuisine: string;
  jain_friendly: boolean;
}): string[] {
  const tags: string[] = [];
  if (dish.rating >= 4.7) tags.push("Chef's Special");
  if (dish.spice_level >= 4) tags.push("Fiery Hot");
  if (dish.prep_minutes <= 12) tags.push("Freshly Prepared");
  if (dish.jain_friendly) tags.push("Jain Friendly");
  if (dish.restaurant_cuisine === "Biryani") tags.push("Slow-Cooked");
  if (tags.length === 0) tags.push("Freshly Prepared");
  return tags.slice(0, 2);
}

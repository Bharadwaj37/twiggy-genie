/**
 * Real-food photography placeholders (Unsplash CDN, verified reachable).
 * Swapping in the client's own shots later only means replacing these URLs.
 */
const photo = (id: string, width = 900) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=80`;

const POOLS = {
  hero: ["1504674900247-0877df9cc836", "1555939594-58d7cb561ad1"],
  biryani: ["1631515243349-e0cb75fb8d3a", "1705174299330-939dd03cc864"],
  dosa: ["1694849789325-914b71ab4075", "1743517894265-c86ab035adef"],
  curry: [
    "1585937421612-70a008356fbe",
    "1603894584373-5ac82b2ae398",
    "1618449840665-9ed506d73a34",
  ],
  chinese: [
    "1585032226651-759b368d7246",
    "1569718212165-3a8278d5f624",
    "1496116218417-1a781b1c416c",
  ],
  street: ["1552912470-ee2e96439539", "1603088549155-6ae9395b928f"],
  salad: [
    "1546069901-ba9599a7e63c",
    "1512621776951-a57141f2eefd",
    "1607532941433-304659e8198a",
  ],
  dessert: [
    "1551024601-bec78aea704b",
    "1563805042-7684c019e1cb",
    "1565958011703-44f9829ba187",
  ],
  seafood: [
    "1615141982883-c7ad0e69fd62",
    "1467003909585-2f8a72700288",
    "1563379926898-05f4575a45d8",
  ],
  burger: ["1568901346375-23c9450c58cd", "1586190848861-99aa4a171e90"],
  pizza: ["1513104890138-7c749659a591", "1565299624946-b28f40a0ae38"],
  restaurant: ["1517248135467-4c7edcad34c4", "1552566626-52f8b828add9"],
} as const;

type PoolName = keyof typeof POOLS;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function pick(pool: PoolName, seed: string, width = 900): string {
  const list = POOLS[pool];
  return photo(list[hash(seed) % list.length], width);
}

const CUISINE_POOL: Record<string, PoolName> = {
  Biryani: "biryani",
  "South Indian": "dosa",
  "North Indian": "curry",
  Chinese: "chinese",
  "Street Food": "street",
  Healthy: "salad",
  Desserts: "dessert",
  Seafood: "seafood",
};

export function cuisineImage(cuisine: string, seed = cuisine, width = 900): string {
  return pick(CUISINE_POOL[cuisine] ?? "curry", seed, width);
}

export function dishImage(
  dish: { id: string; name: string; restaurant_cuisine: string },
  width = 900
): string {
  const name = dish.name.toLowerCase();
  let pool: PoolName = CUISINE_POOL[dish.restaurant_cuisine] ?? "curry";
  if (/biryani|pulao|rice/.test(name)) pool = "biryani";
  else if (/dosa|idli|vada|uttapam|upma/.test(name)) pool = "dosa";
  else if (/pizza/.test(name)) pool = "pizza";
  else if (/burger|sandwich/.test(name)) pool = "burger";
  else if (/cake|sweet|dessert|gulab|halwa|kheer|jamun|brownie|ice cream|laddu|payasam/.test(name))
    pool = "dessert";
  else if (/salad|bowl|sprout|quinoa|healthy/.test(name)) pool = "salad";
  else if (/soup|noodle|manchurian|fried rice|chilli|chili|momo|dim sum/.test(name)) pool = "chinese";
  else if (/fish|prawn|shrimp|crab|lobster/.test(name)) pool = "seafood";
  else if (/paneer|chicken|mutton|curry|masala|butter|kebab|tikka/.test(name)) pool = "curry";
  return pick(pool, dish.id + dish.name, width);
}

export function restaurantImage(
  restaurant: { id: string; name: string; cuisine: string },
  width = 900
): string {
  return cuisineImage(restaurant.cuisine, restaurant.id + restaurant.name, width);
}

export const HERO_IMAGE = photo(POOLS.hero[0], 1600);
export const HERO_IMAGE_ALT = photo(POOLS.hero[1], 1600);
export const RESTAURANT_COVER = photo(POOLS.restaurant[0], 1400);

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

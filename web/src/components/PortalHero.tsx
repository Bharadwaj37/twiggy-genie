import { Flame, ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import type { Dish, UserProfile } from "../types";
import { DeliveryChargesInfo } from "./DeliveryChargesInfo";
import { DishCard } from "./DishCard";

const CUISINE_CHIPS = [
  { name: "Biryani", emoji: "🍛", style: "from-amber-500/25 to-rose-500/25 border-amber-400/40" },
  { name: "South Indian", emoji: "🥞", style: "from-emerald-500/25 to-teal-500/25 border-emerald-400/40" },
  { name: "North Indian", emoji: "🍲", style: "from-orange-500/25 to-amber-500/25 border-orange-400/40" },
  { name: "Chinese", emoji: "🥡", style: "from-rose-500/25 to-orange-500/25 border-rose-400/40" },
  { name: "Street Food", emoji: "🥟", style: "from-yellow-400/25 to-orange-500/25 border-yellow-400/40" },
  { name: "Healthy", emoji: "🥗", style: "from-lime-500/25 to-emerald-500/25 border-lime-400/40" },
  { name: "Desserts", emoji: "🍮", style: "from-pink-500/25 to-rose-500/25 border-pink-400/40" },
  { name: "Seafood", emoji: "🍤", style: "from-sky-500/25 to-cyan-500/25 border-sky-400/40" },
];

export function PortalHero({
  profile,
  signedIn,
  featuredDishes,
  cartQtyByDish,
  onSelectPrompt,
  onAddDish,
  addingDishId,
  starterPrompts,
}: {
  profile: UserProfile | null;
  signedIn: boolean;
  featuredDishes: Dish[];
  cartQtyByDish?: Record<string, number>;
  onSelectPrompt: (text: string) => void;
  onAddDish: (dish: Dish) => void;
  addingDishId: string | null;
  starterPrompts: Array<{
    label: string;
    badge: string;
    tone: string;
    text: string;
  }>;
}) {
  return (
    <div className="py-3 sm:py-5 space-y-6 animate-pop">
      {/* 3D Culinary Portal Banner */}
      <div className="portal-3d-stage relative overflow-hidden rounded-3xl border border-[#4D2412] bg-gradient-to-br from-[#23120B] via-[#4A1C0B] to-[#8C2B07] p-6 sm:p-8 text-white shadow-[0_24px_60px_rgba(140,43,7,0.28)]">
        {/* Warm sunlit culinary glow orbs */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#FF7A2F]/35 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-52 w-52 rounded-full bg-amber-400/25 blur-3xl" />
        <div className="pointer-events-none absolute right-1/3 bottom-0 h-32 w-48 rounded-full bg-rose-500/20 blur-3xl" />

        <div className="relative flex flex-col items-center text-center sm:items-start sm:text-left gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11.5px] font-semibold text-amber-200 backdrop-blur-md">
              <Flame className="h-3.5 w-3.5 text-[#FF6A1A]" />
              <span>Freshly Cooked · Allergy-Safe</span>
            </div>

            <h1 className="mt-4 text-[30px] sm:text-[38px] font-extrabold tracking-tight leading-[1.1]">
              What are you craving
              {signedIn && profile ? (
                <>
                  ,{" "}
                  <span className="bg-gradient-to-r from-[#FF9A4D] via-[#FF5200] to-amber-300 bg-clip-text text-transparent">
                    {profile.name}
                  </span>
                </>
              ) : (
                ""
              )}
              ?
            </h1>

            <p className="mt-2.5 text-[14.5px] leading-relaxed text-stone-300">
              Explore <strong className="text-white">120 kitchens &amp; 3,000 dishes</strong>{" "}
              across 6 cities. Genie filters every dish for your diet and allergens,
              computes live kitchen-to-door ETAs, and confirms before ordering.
            </p>

            {/* Active safety pills (shown for signed-in accounts) */}
            {signedIn && profile && (
              <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11.5px] font-bold text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {profile.diet.toUpperCase()}
                </span>
                {profile.allergens.map((a) => (
                  <span
                    key={a}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11.5px] font-bold text-rose-200"
                  >
                    No {a.replace("_", " ")}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11.5px] font-semibold text-stone-200">
                  {profile.city}
                </span>
                {profile.budget && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 text-[11.5px] font-semibold text-amber-200">
                    Budget ₹{profile.budget}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Cuisine quick-explorer bar */}
        <div className="relative mt-6 flex items-center gap-2 overflow-x-auto pb-1">
          {CUISINE_CHIPS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => onSelectPrompt(`show me ${c.name} dishes`)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-gradient-to-r ${c.style} px-3.5 py-1.5 text-[12px] font-bold text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:brightness-125 cursor-pointer`}
            >
              <span className="text-[14px]">{c.emoji}</span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      <DeliveryChargesInfo className="shadow-xs" />

      {/* Starter prompt cards with 3D lift */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#57534E]">
            <Sparkles className="h-3.5 w-3.5 text-[#FF5200]" />
            Quick Cravings
          </h2>
          <span className="text-[11.5px] text-[#8B7F72]">Click any to ask Genie</span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {starterPrompts.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectPrompt(p.text)}
              className="card-3d group flex flex-col items-start rounded-2xl border border-[#E7E2D9] bg-white p-3.5 text-left transition-all hover:border-[#FF5200]/55 cursor-pointer"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${p.tone}`}
              >
                {p.badge}
              </span>
              <span className="mt-2 text-[13.5px] font-bold text-[#141413] group-hover:text-[#FF5200] transition-colors">
                {p.label}
              </span>
              <span className="mt-0.5 line-clamp-2 text-[11.5px] text-[#78716C]">
                “{p.text}”
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Featured Safe Dishes in User's City right on Main Portal */}
      {featuredDishes.length > 0 && (
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#57534E]">
              <UtensilsCrossed className="h-3.5 w-3.5 text-[#FF5200]" />
              Top Rated Safe Picks in {profile?.city ?? "Bengaluru"}
            </h2>
            <span className="text-[11.5px] text-[#0D8A52] font-semibold">
              Filtered for {profile?.diet.toUpperCase() ?? "VEG"}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featuredDishes.slice(0, 3).map((d, idx) => (
              <DishCard
                key={d.id}
                dish={d}
                index={idx}
                inCartQty={cartQtyByDish?.[d.id] ?? 0}
                onAdd={onAddDish}
                adding={addingDishId === d.id}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

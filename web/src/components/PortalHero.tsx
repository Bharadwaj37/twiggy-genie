import { Flame, ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import type { Dish, UserProfile } from "../types";
import { DishCard } from "./DishCard";

const CUISINE_CHIPS = [
  { name: "Biryani", emoji: "🍛", hot: true },
  { name: "South Indian", emoji: "🥞", hot: false },
  { name: "North Indian", emoji: "🍲", hot: true },
  { name: "Chinese", emoji: "🥡", hot: true },
  { name: "Street Food", emoji: "🥟", hot: true },
  { name: "Healthy", emoji: "🥗", hot: false },
  { name: "Desserts", emoji: "🍮", hot: false },
  { name: "Seafood", emoji: "🍤", hot: false },
];

export function PortalHero({
  profile,
  featuredDishes,
  onSelectPrompt,
  onAddDish,
  addingDishId,
  starterPrompts,
}: {
  profile: UserProfile | null;
  featuredDishes: Dish[];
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
      <div className="portal-3d-stage relative overflow-hidden rounded-3xl border border-[#2C2523] bg-gradient-to-br from-[#1B1615] via-[#261A16] to-[#3B1810] p-6 sm:p-8 text-white shadow-[0_24px_60px_rgba(20,16,14,0.28)]">
        {/* Ambient 3D glow orbs */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#FF5200]/25 blur-3xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl" />

        <div className="relative flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left sm:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11.5px] font-semibold text-amber-200 backdrop-blur-md">
              <Flame className="h-3.5 w-3.5 text-[#FF6A1A]" />
              <span>Freshly Cooked · Allergy-Safe</span>
            </div>

            <h1 className="mt-3.5 text-[28px] sm:text-[36px] font-extrabold tracking-tight leading-[1.12]">
              What are you craving
              {profile ? (
                <>
                  ,{" "}
                  <span className="bg-gradient-to-r from-[#FF8A3D] via-[#FF5200] to-amber-300 bg-clip-text text-transparent">
                    {profile.name.split(" ")[0]}
                  </span>
                </>
              ) : (
                ""
              )}
              ?
            </h1>

            <p className="mt-2.5 text-[14px] leading-relaxed text-stone-300">
              Explore <strong className="text-white">120 kitchens &amp; 3,000 dishes</strong>{" "}
              across 6 cities. Genie filters every dish for your diet and allergens,
              computes live kitchen-to-door ETAs, and confirms before ordering.
            </p>

            {/* Active safety pills */}
            {profile && (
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
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white transition-all hover:-translate-y-0.5 hover:border-[#FF8A3D] hover:bg-[#FF5200]/25 cursor-pointer"
            >
              <span>{c.emoji}</span>
              <span>{c.name}</span>
              {c.hot && <Flame className="h-3 w-3 text-[#FF8A3D]" />}
            </button>
          ))}
        </div>
      </div>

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

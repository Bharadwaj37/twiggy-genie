import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Clock,
  Flame,
  Leaf,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UtensilsCrossed,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { City, Diet, Dish, UserProfile } from "../types";
import {
  FALLBACK_DISH_IMAGE,
  HERO_IMAGE,
  cuisineImage,
  dishImage,
  dishTags,
} from "../lib/foodImages";
import { DeliveryChargesInfo } from "./DeliveryChargesInfo";
import { DishCard } from "./DishCard";
import { FoodImage } from "./FoodImage";
import { useBackToClose } from "../lib/useBackToClose";

const CUISINES = [
  "Biryani",
  "South Indian",
  "North Indian",
  "Chinese",
  "Street Food",
  "Healthy",
  "Desserts",
  "Seafood",
];

const QUICK_FILTERS = [
  { label: "Pure Veg", prompt: "show me vegetarian dishes", icon: Leaf },
  { label: "Under ₹300", prompt: "show me dishes under ₹300", icon: Wallet },
  { label: "In 30 min", prompt: "show me dishes that arrive in 30 minutes", icon: Flame },
  { label: "Jain", prompt: "show me jain food", icon: ShieldCheck },
];

const CITIES: City[] = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

const DIET_OPTIONS: Array<{ value: Diet; label: string }> = [
  { value: "veg", label: "Veg" },
  { value: "nonveg", label: "Non-veg" },
  { value: "egg", label: "Egg" },
  { value: "jain", label: "Jain" },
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
  onUpdateQty,
  onCityChange,
  onDietChange,
}: {
  profile: UserProfile | null;
  signedIn: boolean;
  featuredDishes: Dish[];
  cartQtyByDish?: Record<string, number>;
  onSelectPrompt: (text: string) => void;
  onAddDish: (dish: Dish, quantity?: number) => void;
  addingDishId: string | null;
  starterPrompts: Array<{
    label: string;
    badge: string;
    tone: string;
    text: string;
  }>;
  onUpdateQty?: (dishId: string, qty: number) => void;
  onCityChange?: (city: City) => void;
  onDietChange?: (diet: Diet) => void;
}) {
  const [search, setSearch] = useState("");
  const [detailDish, setDetailDish] = useState<Dish | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const city = profile?.city ?? "Bengaluru";
  const heroDishes = useMemo(() => featuredDishes.slice(0, 3), [featuredDishes]);

  useEffect(() => {
    if (!detailDish) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailDish(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailDish]);

  useBackToClose(Boolean(detailDish), () => setDetailDish(null));

  const submitSearch = () => {
    const text = search.trim();
    if (!text) return;
    onSelectPrompt(text);
    setSearch("");
  };

  return (
    <div className="animate-pop space-y-8 pb-6">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden rounded-[32px] border border-line shadow-[0_30px_70px_-30px_rgba(28,22,16,0.5)]">
        <FoodImage
          src={HERO_IMAGE}
          alt="A warm spread of freshly cooked Indian food"
          priority
          className="absolute inset-0 w-full"
          imgClassName="scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#160d08]/92 via-[#160d08]/48 to-[#160d08]/10" />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,rgba(255,90,31,0.32),transparent_55%)]" />

        <div className="relative flex min-h-[340px] flex-col justify-end gap-5 p-5 sm:min-h-[380px] sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <label className="glass-dark inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold text-white">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-saffron" />
              <span className="text-white/65">Delivering to</span>
              <select
                value={city}
                onChange={(e) => onCityChange?.(e.target.value as City)}
                aria-label="Change delivery city"
                className="cursor-pointer bg-transparent font-bold text-white outline-none [&>option]:text-[#1b1713]"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <span className="glass-dark inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold text-white/85">
              <Flame className="h-3.5 w-3.5 text-turmeric" />
              120 kitchens · 3,000 dishes
            </span>
          </div>

          <div className="max-w-2xl">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.28em] text-turmeric">
              Warm food, honest prices
            </p>
            <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.03] text-white sm:text-[46px]">
              What are you craving
              {signedIn && profile ? (
                <>
                  ,{" "}
                  <span className="italic text-[#FFD9A8]">{profile.name}</span>
                </>
              ) : null}
              ?
            </h1>
            <p className="mt-2.5 max-w-xl text-[13px] leading-relaxed text-white/75 sm:text-[14px]">
              Every dish is filtered for your diet and allergens, with live
              kitchen-to-door ETAs. Browse, ask Genie, or build a cart from any
              number of kitchens.
            </p>
          </div>

          {/* Search */}
          <div className="flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 p-1.5 backdrop-blur-xl sm:max-w-xl">
            <span className="pl-2 text-white/60">
              <Search className="h-4 w-4" />
            </span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitSearch();
                }
              }}
              placeholder="Search biryani, dosa, paneer… or a craving"
              aria-label="Search dishes or ask Genie"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-[13.5px] font-medium text-white placeholder:text-white/55 outline-none"
            />
            <button
              type="button"
              onClick={submitSearch}
              disabled={!search.trim()}
              aria-label="Search"
              className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron text-white shadow-sm disabled:opacity-40 cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_FILTERS.map(({ label, prompt, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => onSelectPrompt(prompt)}
                className="press glass-dark inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold text-white/90 transition-colors hover:text-white cursor-pointer"
              >
                <Icon className="h-3 w-3 text-turmeric" />
                {label}
              </button>
            ))}
          </div>

          {/* Eating preference works for guests too (in-memory guest profile). */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-white/55">
              <Leaf className="h-3 w-3" />
              Eating preference
            </span>
            {DIET_OPTIONS.map((option) => {
              const active = (profile?.diet ?? "veg") === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onDietChange?.(option.value)}
                  className={`press rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-[#1b1713] shadow-sm"
                      : "glass-dark text-white/80 hover:text-white"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- Cuisine chips */}
      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-[22px] font-semibold text-ink">
            Browse by kitchen
          </h2>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
            Tap to explore
          </span>
        </div>
        <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
          {CUISINES.map((cuisine) => (
            <button
              key={cuisine}
              type="button"
              onClick={() => onSelectPrompt(`show me ${cuisine} dishes`)}
              className="press group flex w-[82px] shrink-0 snap-start flex-col items-center gap-2 cursor-pointer"
            >
              <span className="relative">
                <FoodImage
                  src={cuisineImage(cuisine, cuisine, 240)}
                  alt={cuisine}
                  emoji="🍛"
                  className="h-[66px] w-[66px] rounded-full border-[3px] border-surface shadow-[0_8px_20px_-8px_rgba(28,22,16,0.4)]"
                  imgClassName="transition-transform duration-500 group-hover:scale-110"
                />
                <span className="absolute inset-0 rounded-full ring-1 ring-inset ring-black/5" />
              </span>
              <span className="w-full truncate text-center text-[10.5px] font-bold leading-tight text-ink-soft group-hover:text-ink">
                {cuisine}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------- Craving carousel */}
      {heroDishes.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-[22px] font-semibold text-ink">
                Craving right now
              </h2>
              <p className="text-[11.5px] text-ink-soft">
                Editorial picks from open kitchens near you
              </p>
            </div>
            <span className="hidden items-center gap-1 rounded-full bg-basil/10 px-2.5 py-1 text-[10.5px] font-bold text-basil sm:inline-flex">
              <Sparkles className="h-3 w-3" />
              Safe for {profile?.diet.toUpperCase() ?? "VEG"}
            </span>
          </div>
          <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
            {heroDishes.map((dish) => (
              <button
                key={dish.id}
                type="button"
                onClick={() => {
                  setDetailDish(dish);
                  setDetailQty(1);
                }}
                className="group relative w-[230px] shrink-0 snap-start overflow-hidden rounded-[22px] border border-line bg-surface text-left shadow-card transition-all hover:-translate-y-1 hover:border-saffron/40 cursor-pointer sm:w-[260px]"
              >
                <FoodImage
                  src={dishImage(dish, 600)}
                  alt={dish.name}
                  emoji="🍛"
                  fallbackSrc={FALLBACK_DISH_IMAGE}
                  className="h-[132px] w-full"
                  imgClassName="transition-transform duration-700 group-hover:scale-105"
                >
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/45 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-white backdrop-blur">
                    {dish.restaurant_cuisine}
                  </span>
                </FoodImage>
                <div className="p-3">
                  <h3 className="truncate font-display text-[16px] font-semibold text-ink">
                    {dish.name}
                  </h3>
                  <p className="truncate text-[10.5px] text-ink-soft">
                    {dish.restaurant_name}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[13px] font-extrabold text-ink price">
                      ₹{dish.price}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-basil">
                      {dish.rating.toFixed(1)} ★ · {dish.prep_minutes}m
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <DeliveryChargesInfo className="shadow-card" />

      {/* ------------------------------------------------------ Quick prompts */}
      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-[22px] font-semibold text-ink">
            <Sparkles className="h-4 w-4 text-saffron" />
            Quick cravings
          </h2>
          <span className="text-[11px] font-semibold text-ink-faint">
            Click any to ask Genie
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {starterPrompts.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectPrompt(p.text)}
              className="press group flex flex-col items-start rounded-[20px] border border-line bg-surface/80 p-3.5 text-left shadow-[0_1px_0_rgba(255,255,255,0.4)_inset] transition-all hover:-translate-y-0.5 hover:border-saffron/40 hover:shadow-card cursor-pointer"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide ${p.tone}`}
              >
                {p.badge}
              </span>
              <span className="mt-2 font-display text-[15px] font-semibold text-ink transition-colors group-hover:text-saffron">
                {p.label}
              </span>
              <span className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-soft">
                “{p.text}”
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------- Bento feed */}
      {featuredDishes.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-[22px] font-semibold text-ink">
                <UtensilsCrossed className="h-4 w-4 text-saffron" />
                Top safe picks
              </h2>
              <p className="text-[11.5px] text-ink-soft">
                Highest-rated dishes in {city}, filtered for your profile
              </p>
            </div>
            <span className="hidden rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] font-bold text-basil sm:inline-flex">
              {profile?.diet.toUpperCase() ?? "VEG"} safe
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {featuredDishes.slice(0, 2).map((d, idx) => (
              <DishCard
                key={d.id}
                dish={d}
                index={idx}
                inCartQty={cartQtyByDish?.[d.id] ?? 0}
                onAdd={onAddDish}
                adding={addingDishId === d.id}
                onUpdateQty={onUpdateQty}
              />
            ))}

            {/* Editorial tile keeps the feed from feeling like a plain grid */}
            {featuredDishes[2] && (
              <div className="relative hidden overflow-hidden rounded-[24px] border border-line shadow-card xl:block">
                <FoodImage
                  src={HERO_IMAGE}
                  alt="Warm editorial food moment"
                  className="absolute inset-0 h-full w-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#160d08]/95 via-[#160d08]/45 to-transparent" />
                <div className="relative flex h-full min-h-[300px] flex-col justify-end p-5 text-white">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-turmeric">
                    The Twiggy standard
                  </p>
                  <h3 className="mt-1.5 font-display text-[24px] font-semibold leading-tight">
                    Slow-cooked flavour.
                    <br />
                    Fast, careful delivery.
                  </h3>
                  <p className="mt-2 text-[11.5px] leading-relaxed text-white/70">
                    Diet and allergen checks on every dish, per-restaurant
                    delivery pricing, and a human confirmation before any order.
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectPrompt("what makes Twiggy different?")}
                    className="press mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11.5px] font-extrabold text-[#1b1713] cursor-pointer"
                  >
                    Ask Genie <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {featuredDishes.slice(2).map((d, idx) => (
              <DishCard
                key={d.id}
                dish={d}
                index={idx + 2}
                inCartQty={cartQtyByDish?.[d.id] ?? 0}
                onAdd={onAddDish}
                adding={addingDishId === d.id}
                onUpdateQty={onUpdateQty}
              />
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------ Dish quick-view bottom sheet */}
      {detailDish &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#160d08]/55 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => setDetailDish(null)}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${detailDish.name} details`}
            className="animate-sheet w-full max-w-lg overflow-hidden rounded-t-[28px] border border-line bg-surface shadow-2xl sm:rounded-[28px]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line-strong sm:hidden" />
            <div className="relative p-4 pb-0">
              <FoodImage
                src={dishImage(detailDish, 900)}
                alt={detailDish.name}
                emoji="🍲"
                fallbackSrc={FALLBACK_DISH_IMAGE}
                priority
                className="h-[190px] w-full rounded-[20px]"
                imgClassName="transition-transform duration-700"
              />
              <button
                type="button"
                onClick={() => setDetailDish(null)}
                aria-label="Close dish details"
                className="glass press absolute right-6 top-6 flex h-8 w-8 items-center justify-center rounded-full text-ink shadow-sm cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              <span className="absolute bottom-3 left-6 rounded-full bg-black/45 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-white backdrop-blur">
                {detailDish.restaurant_cuisine}
              </span>
            </div>

            <div className="space-y-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-ink-faint">
                    {detailDish.restaurant_name}
                  </p>
                  <h3 className="mt-0.5 font-display text-[23px] font-semibold leading-tight text-ink">
                    {detailDish.name}
                  </h3>
                </div>
                <span className="shrink-0 font-display text-[24px] font-semibold text-ink tnum">
                  ₹{detailDish.price}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-ink-soft">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3 w-3 fill-turmeric text-turmeric" />
                  {detailDish.rating.toFixed(1)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-basil" />
                  {detailDish.eta_minutes ?? detailDish.prep_minutes} mins
                </span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="h-3 w-3 text-saffron" />
                  Spice {detailDish.spice_level}/5
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  Serves 1–2
                </span>
              </div>

              <div className="flex flex-wrap gap-1">
                {dishTags(detailDish).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-ink-soft"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="rounded-[16px] border border-line bg-surface-2/60 p-3 text-[11.5px] text-ink-soft">
                <p className="font-bold text-ink">Customisation</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span>Spice level</span>
                  <b className="text-ink">{detailDish.spice_level}/5 · set by kitchen</b>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span>Portion</span>
                  <b className="text-ink">Serves 1–2</b>
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-ink-faint">
                  Add-ons and portion options aren&apos;t offered by this kitchen
                  yet, so nothing here changes the price.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <div className="flex items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={detailQty <= 1}
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className="press flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2 disabled:opacity-30 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[18px] text-center text-[13px] font-extrabold text-ink tnum">
                    {detailQty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setDetailQty((q) => q + 1)}
                    className="press flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  disabled={addingDishId === detailDish.id || !detailDish.restaurant_is_open}
                  onClick={() => {
                    onAddDish(detailDish, detailQty);
                    setDetailDish(null);
                  }}
                  className="press flex flex-1 items-center justify-between gap-2 rounded-full bg-saffron px-4 py-3 text-[12.5px] font-extrabold text-white shadow-[0_12px_26px_-12px_rgba(255,90,31,0.95)] transition-colors hover:bg-saffron-deep disabled:opacity-40 cursor-pointer"
                >
                  <span>
                    {addingDishId === detailDish.id ? "Adding…" : `Add ${detailQty}`}
                  </span>
                  <span className="tnum">₹{detailDish.price * detailQty}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}

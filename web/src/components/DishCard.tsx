import { Clock, Flame, Leaf, Minus, Plus, Star, Users } from "lucide-react";
import type { Dish } from "../types";
import { FALLBACK_DISH_IMAGE, dishImage, dishTags } from "../lib/foodImages";
import { FoodImage } from "./FoodImage";

function formatEta(minutes: number): string {
  if (minutes >= 120) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h${m > 0 ? ` ${m}m` : ""}`;
  }
  return `${minutes} mins`;
}

export function DishCard({
  dish,
  index,
  inCartQty = 0,
  onAdd,
  adding,
  onUpdateQty,
}: {
  dish: Dish;
  index?: number;
  inCartQty?: number;
  onAdd: (dish: Dish) => void;
  adding?: boolean;
  /** Optional: enables the inline − 1 + counter once a dish is in the cart. */
  onUpdateQty?: (dishId: string, qty: number) => void;
}) {
  const eta = dish.eta_minutes ?? dish.prep_minutes;
  const tags = dishTags(dish);
  const vegLabel =
    dish.veg_type === "veg" ? "Veg" : dish.veg_type === "egg" ? "Egg" : "Non-veg";
  const vegTone =
    dish.veg_type === "veg"
      ? "border-basil/60 text-basil"
      : dish.veg_type === "egg"
      ? "border-amber-500/70 text-amber-600"
      : "border-red-500/70 text-red-500";
  const vegDot =
    dish.veg_type === "veg"
      ? "bg-basil"
      : dish.veg_type === "egg"
      ? "bg-amber-500"
      : "bg-red-500";

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-saffron/35">
      {/* Photography */}
      <div className="relative">
        <FoodImage
          src={dishImage(dish)}
          alt={dish.name}
          emoji="🍲"
          fallbackSrc={FALLBACK_DISH_IMAGE}
          className="aspect-[4/3] w-full"
          imgClassName="transition-transform duration-[900ms] ease-out group-hover:scale-[1.05]"
        />

        {/* top overlay */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span className="glass inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold text-ink shadow-sm">
            <Star className="h-3 w-3 fill-turmeric text-turmeric" />
            {dish.rating.toFixed(1)}
          </span>
          <span className="glass inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold text-ink shadow-sm">
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border bg-white/90 ${vegTone}`}
              title={vegLabel}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${vegDot}`} />
            </span>
            {vegLabel}
            {dish.jain_friendly && <Leaf className="h-3 w-3 text-basil" />}
          </span>
        </div>

        {/* bottom overlay */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <span className="glass rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-ink">
            {index !== undefined ? `#${index + 1} · ` : ""}
            {dish.restaurant_cuisine}
          </span>
          {dish.rating >= 4.7 && (
            <span className="rounded-full bg-turmeric px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-[#3a2400] shadow-sm">
              Chef&apos;s Pick
            </span>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col p-4">
        <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.16em] text-ink-faint">
          {dish.restaurant_name}
        </p>
        <h3 className="mt-1 line-clamp-2 font-display text-[19px] font-semibold leading-[1.2] text-ink">
          {dish.name}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-ink-soft">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-basil" />
            {formatEta(eta)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Flame
              className={`h-3 w-3 ${
                dish.spice_level >= 3 ? "fill-saffron text-saffron" : "text-turmeric"
              }`}
            />
            {dish.spice_level}/5
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3 w-3 text-ink-faint" />
            Serves 1–2
          </span>
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-ink-soft"
            >
              {tag}
            </span>
          ))}
        </div>

        {dish.is_interstate && (
          <p className="mt-2 rounded-xl border border-turmeric/40 bg-turmeric/10 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ink-soft">
            <span className="font-bold text-ink">
              Interstate · +₹{dish.interstate_delivery_fee}
            </span>{" "}
            {dish.interstate_warning ??
              "Taste and hotness will be reduced in transit."}
          </p>
        )}

        {dish.allergens.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {dish.allergens.map((a) => (
              <span
                key={a}
                className="rounded-md border border-rose-300/50 bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {a.replace("_", " ")}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-3.5">
          <div className="min-w-0">
            <p className="font-display text-[22px] font-semibold leading-none text-ink price">
              ₹{dish.price}
            </p>
            <p className="mt-1 text-[10px] font-medium text-ink-faint">
              {dish.prep_minutes} min prep · incl. taxes at checkout
            </p>
          </div>

          {inCartQty > 0 && onUpdateQty ? (
            <div className="animate-spring flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-1.5 py-1 text-canvas shadow-sm">
              <button
                type="button"
                aria-label={`Remove one ${dish.name}`}
                onClick={() => onUpdateQty(dish.id, inCartQty - 1)}
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-white/15 cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="min-w-[14px] text-center text-[12px] font-extrabold tnum">
                {inCartQty}
              </span>
              <button
                type="button"
                aria-label={`Add one more ${dish.name}`}
                onClick={() => onUpdateQty(dish.id, inCartQty + 1)}
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-white/15 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={adding || !dish.restaurant_is_open}
              onClick={() => onAdd(dish)}
              className="press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-saffron px-4 py-2 text-[11.5px] font-extrabold uppercase tracking-wide text-white shadow-[0_8px_18px_-8px_rgba(255,90,31,0.9)] transition-colors hover:bg-saffron-deep disabled:opacity-40 cursor-pointer"
            >
              <Plus className={`h-3.5 w-3.5 ${adding ? "animate-spin" : ""}`} />
              {adding ? "Adding" : "Add"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function DishCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[24px] border border-line bg-surface">
      <div className="skeleton aspect-[4/3] w-full rounded-none" />
      <div className="space-y-2.5 p-4">
        <div className="skeleton h-2.5 w-24" />
        <div className="skeleton h-5 w-3/4" />
        <div className="skeleton h-3 w-1/2" />
        <div className="flex items-center justify-between pt-3">
          <div className="skeleton h-6 w-16" />
          <div className="skeleton h-8 w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}

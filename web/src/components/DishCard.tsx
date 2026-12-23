import { Clock, Flame, Leaf, Plus, Star } from "lucide-react";
import type { Dish } from "../types";

const CUISINE_VISUALS: Record<
  string,
  { banner: string; pill: string; emoji: string }
> = {
  "South Indian": {
    banner: "from-emerald-500 via-teal-500 to-cyan-500",
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
    emoji: "🥞",
  },
  "North Indian": {
    banner: "from-orange-500 via-amber-500 to-yellow-500",
    pill: "bg-orange-50 text-orange-800 border-orange-200",
    emoji: "🍲",
  },
  Biryani: {
    banner: "from-amber-500 via-orange-600 to-rose-600",
    pill: "bg-amber-50 text-amber-900 border-amber-200",
    emoji: "🍛",
  },
  Chinese: {
    banner: "from-rose-500 via-red-500 to-orange-500",
    pill: "bg-rose-50 text-rose-800 border-rose-200",
    emoji: "🥡",
  },
  "Street Food": {
    banner: "from-yellow-400 via-amber-500 to-orange-500",
    pill: "bg-yellow-50 text-amber-900 border-amber-200",
    emoji: "🥟",
  },
  Healthy: {
    banner: "from-lime-500 via-emerald-500 to-teal-500",
    pill: "bg-lime-50 text-emerald-800 border-lime-200",
    emoji: "🥗",
  },
  Desserts: {
    banner: "from-pink-500 via-rose-500 to-amber-400",
    pill: "bg-pink-50 text-rose-800 border-pink-200",
    emoji: "🍮",
  },
  Seafood: {
    banner: "from-sky-500 via-cyan-500 to-teal-500",
    pill: "bg-sky-50 text-sky-800 border-sky-200",
    emoji: "🍤",
  },
};

export function DishCard({
  dish,
  index,
  inCartQty = 0,
  onAdd,
  adding,
}: {
  dish: Dish;
  index?: number;
  inCartQty?: number;
  onAdd: (dish: Dish) => void;
  adding?: boolean;
}) {
  const vegColor =
    dish.veg_type === "veg"
      ? "border-[#0D8A52] text-[#0D8A52]"
      : dish.veg_type === "egg"
      ? "border-amber-600 text-amber-600"
      : "border-red-600 text-red-600";

  const vegDot =
    dish.veg_type === "veg"
      ? "bg-[#0D8A52]"
      : dish.veg_type === "egg"
      ? "bg-amber-600"
      : "bg-red-600";

  const visual = CUISINE_VISUALS[dish.restaurant_cuisine] ?? {
    banner: "from-[#FF7A2F] via-[#FF5200] to-amber-500",
    pill: "bg-orange-50 text-orange-800 border-orange-200",
    emoji: "🍽️",
  };

  return (
    <div className="card-3d group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#EDE3D6] bg-white hover:border-[#FF5200]/65">
      {/* Colorful culinary top strip */}
      <div
        className={`flex items-center justify-between bg-gradient-to-r ${visual.banner} px-3.5 py-2 text-white`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[15px] leading-none">{visual.emoji}</span>
          <span className="truncate text-[11px] font-bold tracking-wide uppercase text-white/95">
            {dish.restaurant_cuisine}
          </span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-extrabold text-[#141413] shadow-xs">
          <Star className="h-3 w-3 fill-[#FF5200] text-[#FF5200]" />
          {dish.rating.toFixed(1)}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {index !== undefined && (
                <span className="rounded-md bg-[#FFF3E8] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#C23B00]">
                  #{index + 1}
                </span>
              )}
              <span
                className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border bg-white ${vegColor}`}
                title={dish.veg_type}
              >
                <span className={`h-2 w-2 rounded-full ${vegDot}`} />
              </span>
              {dish.jain_friendly && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  <Leaf className="h-2.5 w-2.5" />
                  Jain
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] text-[#A8A29E]">{dish.id}</span>
          </div>

          <h4 className="mt-2 text-[14.5px] font-extrabold leading-snug text-[#141413] group-hover:text-[#D93800] transition-colors">
            {dish.name}
          </h4>
          <p className="mt-0.5 text-[12px] font-medium text-[#78716C]">
            {dish.restaurant_name}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                dish.is_interstate
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-emerald-50 border-emerald-200/70 text-emerald-800"
              }`}
            >
              <Clock
                className={`h-3 w-3 ${dish.is_interstate ? "text-amber-600" : "text-emerald-600"}`}
              />
              {(dish.eta_minutes ?? dish.prep_minutes) >= 120
                ? `${Math.floor((dish.eta_minutes ?? dish.prep_minutes) / 60)}h ${(dish.eta_minutes ?? dish.prep_minutes) % 60}m`
                : `${dish.eta_minutes ?? dish.prep_minutes} min`}
            </span>
            {dish.is_interstate && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 font-bold text-amber-900"
                title={dish.interstate_warning}
              >
                Interstate · +₹{dish.interstate_delivery_fee}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-semibold ${
                dish.spice_level >= 3
                  ? "bg-orange-50 border-orange-200 text-[#C23B00]"
                  : "bg-amber-50 border-amber-200/70 text-amber-800"
              }`}
              title={`Spice level ${dish.spice_level}/5`}
            >
              {Array.from({
                length: Math.min(3, Math.max(1, Math.ceil(dish.spice_level / 2))),
              }).map((_, i) => (
                <Flame
                  key={i}
                  className={`h-3 w-3 ${
                    dish.spice_level >= 3
                      ? "fill-[#FF5200] text-[#FF5200]"
                      : "fill-amber-400 text-amber-500"
                  }`}
                />
              ))}
              <span className="ml-0.5 text-[11px]">{dish.spice_level}/5</span>
            </span>
          </div>

          {dish.is_interstate && (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] leading-relaxed text-amber-900">
              {dish.interstate_warning ??
                "Ships from another state — taste and hotness will be reduced in transit."}
            </p>
          )}

          {dish.allergens.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {dish.allergens.map((a) => (
                <span
                  key={a}
                  className="rounded-md bg-rose-50 border border-rose-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700"
                >
                  {a.replace("_", " ")}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3.5 flex items-center justify-between border-t border-[#F3ECE2] pt-2.5">
          <div>
            <span className="text-[16px] font-extrabold text-[#141413]">
              ₹{dish.price}
            </span>
            <span className="ml-1 text-[10.5px] text-[#A8A29E]">
              · {dish.prep_minutes}m prep
            </span>
          </div>
          <button
            type="button"
            disabled={adding || !dish.restaurant_is_open}
            onClick={() => onAdd(dish)}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#FF6A1A] to-[#E04300] px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition-all hover:from-[#141413] hover:to-[#292524] disabled:opacity-45 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {adding ? "Adding" : inCartQty > 0 ? `Add (${inCartQty})` : "Add"}
          </button>
        </div>
      </div>
    </div>
  );
}

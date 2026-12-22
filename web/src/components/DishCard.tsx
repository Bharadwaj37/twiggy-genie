import { Clock, Flame, Leaf, Plus, Star } from "lucide-react";
import type { Dish } from "../types";

export function DishCard({
  dish,
  index,
  onAdd,
  adding,
}: {
  dish: Dish;
  index?: number;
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

  const cuisineAccent: Record<string, string> = {
    "South Indian": "from-emerald-400/80 to-teal-500/80",
    "North Indian": "from-orange-400/85 to-amber-500/85",
    Biryani: "from-amber-500/85 to-red-500/80",
    Chinese: "from-rose-400/80 to-orange-500/80",
    "Street Food": "from-yellow-400/85 to-orange-500/80",
    Healthy: "from-lime-500/80 to-emerald-500/80",
    Desserts: "from-pink-400/80 to-violet-500/80",
    Seafood: "from-sky-400/80 to-cyan-500/80",
  };
  const topBar = cuisineAccent[dish.restaurant_cuisine] ?? "from-[#FF7A2F] to-[#FF5200]";

  return (
    <div className="card-3d group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E7E2D9] bg-white p-3.5 pt-4 hover:border-[#FF5200]/55">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${topBar}`} />
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {index !== undefined && (
              <span className="rounded-md bg-[#F5F2EC] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                #{index + 1}
              </span>
            )}
            <span
              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${vegColor}`}
              title={dish.veg_type}
            >
              <span className={`h-2 w-2 rounded-full ${vegDot}`} />
            </span>
            {dish.jain_friendly && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                <Leaf className="h-2.5 w-2.5" />
                Jain
              </span>
            )}
            <span className="font-mono text-[10.5px] text-[#A8A29E]">{dish.id}</span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#FFF5EE] px-1.5 py-0.5 text-[11px] font-bold text-[#C23B00]">
            <Star className="h-3 w-3 fill-[#FF5200] text-[#FF5200]" />
            {dish.rating.toFixed(1)}
          </span>
        </div>

        <h4 className="mt-2 text-[14.5px] font-bold leading-snug text-[#141413]">
          {dish.name}
        </h4>
        <p className="mt-0.5 text-[12px] text-[#78716C]">
          {dish.restaurant_name} · {dish.restaurant_cuisine}
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[#57534E]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F2EC] px-2 py-0.5">
            <Clock className="h-3 w-3 text-[#78716C]" />
            {dish.eta_minutes ?? dish.prep_minutes} min
          </span>
          <span
            className="inline-flex items-center gap-0.5 rounded-full bg-[#F5F2EC] px-2 py-0.5"
            title={`Spice level ${dish.spice_level}/5`}
          >
            {Array.from({ length: Math.min(3, Math.max(1, Math.ceil(dish.spice_level / 2))) }).map(
              (_, i) => (
                <Flame
                  key={i}
                  className={`h-3 w-3 ${
                    dish.spice_level >= 3
                      ? "fill-[#FF5200] text-[#FF5200]"
                      : "fill-amber-400 text-amber-500"
                  }`}
                />
              )
            )}
            <span className="ml-0.5 text-[11px]">{dish.spice_level}/5</span>
          </span>
        </div>

        {dish.allergens.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {dish.allergens.map((a) => (
              <span
                key={a}
                className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600"
              >
                {a.replace("_", " ")}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-[#F0ECE6] pt-2.5">
        <div>
          <span className="text-[15.5px] font-extrabold text-[#141413]">
            ₹{dish.price}
          </span>
          <span className="ml-1 text-[10.5px] text-[#A8A29E]">
            {dish.prep_minutes}m prep
          </span>
        </div>
        <button
          type="button"
          disabled={adding || !dish.restaurant_is_open}
          onClick={() => onAdd(dish)}
          className="inline-flex items-center gap-1 rounded-xl bg-[#141413] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#FF5200] disabled:opacity-45 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          {adding ? "Adding" : "Add"}
        </button>
      </div>
    </div>
  );
}

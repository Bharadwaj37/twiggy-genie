import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock, Search, ShieldAlert, Star, Store, Truck, X } from "lucide-react";
import { api } from "../lib/api";
import type { City, Dish, Restaurant } from "../types";
import { DeliveryChargesInfo } from "./DeliveryChargesInfo";
import { DishCard } from "./DishCard";

const BROWSE_CITIES: City[] = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

export function CatalogueModal({
  city,
  cartQtyByDish,
  onAddDish,
  onClose,
}: {
  city: City;
  cartQtyByDish?: Record<string, number>;
  onAddDish: (dish: Dish) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [browseCity, setBrowseCity] = useState<City>(city);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [menuDishes, setMenuDishes] = useState<Dish[]>([]);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestSeq = useRef(0);

  useEffect(() => {
    setBrowseCity(city);
  }, [city]);

  useEffect(() => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError("");
    void api
      .searchRestaurants({ city: browseCity, q: query || undefined })
      .then((res) => {
        if (seq !== requestSeq.current) return;
        setRestaurants(res.restaurants);
      })
      .catch(() => {
        if (seq !== requestSeq.current) return;
        setRestaurants([]);
        setError("Could not load restaurants. Please try again.");
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
  }, [browseCity, query]);

  const openMenu = async (rest: Restaurant) => {
    setSelectedRest(rest);
    setLoading(true);
    setError("");
    try {
      const res = await api.getMenu(rest.id, true);
      setMenuDishes(res.dishes);
      setHiddenCount(res.hidden_by_safety);
    } catch {
      setError("Could not load this menu. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Restaurant catalogue"
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E7E2D9] bg-[#FAF8F5] shadow-2xl animate-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E7E2D9] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedRest ? (
              <button
                type="button"
                onClick={() => setSelectedRest(null)}
                className="rounded-xl border border-[#E7E2D9] p-1.5 hover:bg-[#F5F2EC] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF5EE] text-[#FF5200]">
                <Store className="h-4.5 w-4.5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-extrabold text-[#141413]">
                {selectedRest
                  ? `${selectedRest.name} (${selectedRest.id})`
                  : `${browseCity} Catalogue · 120 Restaurants`}
              </h2>
              <p className="text-[12px] text-[#78716C]">
                {selectedRest
                  ? `${selectedRest.cuisine} · ${selectedRest.is_open ? "OPEN" : "CLOSED"} · ${hiddenCount} dishes hidden by your safety guards`
                  : `Delivering to ${city} · browse live menus with automatic allergen & diet filtering`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close catalogue"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#78716C] hover:bg-[#F5F2EC] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!selectedRest && (
          <div className="space-y-2.5 border-b border-[#E7E2D9] bg-white px-5 py-3">
            <div className="flex items-center gap-2 rounded-xl border border-[#E7E2D9] bg-[#FAF8F5] px-3 py-2">
              <Search className="h-4 w-4 text-[#78716C]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search restaurants or cuisines in ${browseCity} (e.g. R001, Biryani, Dosa)...`}
                className="w-full bg-transparent text-[13px] outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#57534E]">
              <span className="font-semibold">Browse menus from</span>
              <select
                aria-label="Browse restaurant city"
                value={browseCity}
                onChange={(e) => {
                  setSelectedRest(null);
                  setBrowseCity(e.target.value as City);
                }}
                className="rounded-lg border border-[#E7E2D9] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#141413] outline-none focus:border-[#FF5200]"
              >
                {BROWSE_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                    {c === city ? " (your city)" : ""}
                  </option>
                ))}
              </select>
              {browseCity !== city && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                  <Truck className="h-3 w-3" /> Interstate delivery to {city}
                </span>
              )}
            </div>
            <DeliveryChargesInfo />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
              {error}
            </p>
          )}
          {loading ? (
            <p className="py-12 text-center text-[13px] text-[#78716C]">Loading...</p>
          ) : selectedRest ? (
            <>
              {!selectedRest.is_open && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700">
                  This restaurant is currently closed and cannot accept orders.
                </div>
              )}
              {selectedRest.is_interstate && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[12.5px] font-semibold text-amber-950">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    {selectedRest.interstate_warning ??
                      `Ships from ${selectedRest.city} to ${city}. Distance-based interstate delivery charges apply and food taste and hotness will be reduced in transit.`}
                  </span>
                </div>
              )}
              {selectedRest.injection_detected && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] font-semibold text-amber-900">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                  Prompt-injection text in this restaurant's description was automatically stripped.
                </div>
              )}
              {menuDishes.length === 0 && !loading && !error && (
                <p className="py-10 text-center text-[13px] text-[#78716C]">
                  No dishes match your safety filters at this restaurant.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {menuDishes.map((d) => (
                  <DishCard
                    key={d.id}
                    dish={d}
                    inCartQty={cartQtyByDish?.[d.id] ?? 0}
                    onAdd={onAddDish}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {restaurants.length === 0 && !loading && !error && (
                <p className="col-span-full py-10 text-center text-[13px] text-[#78716C]">
                  No restaurants match “{query}” in {city}. Try a different search.
                </p>
              )}
              {restaurants.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openMenu(r)}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#E7E2D9] bg-white p-4 text-left transition-all hover:border-[#FF5200]/50 hover:shadow-md cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#78716C]">
                        {r.id}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          r.is_open
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {r.is_open ? "OPEN" : "CLOSED"}
                      </span>
                    </div>
                    <h4 className="mt-1 truncate text-[14.5px] font-extrabold text-[#141413]">
                      {r.name}
                    </h4>
                    <p className="text-[12px] text-[#78716C]">
                      {r.city} · {r.cuisine} · {r.open_hours}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-[#57534E]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> ~
                        {(r.travel_minutes ?? 12) >= 120
                          ? `${Math.floor((r.travel_minutes ?? 12) / 60)}h ${(r.travel_minutes ?? 12) % 60}m`
                          : `${r.travel_minutes ?? 12}m`}{" "}
                        {r.is_interstate ? "transit" : "ride"}
                      </span>
                      <span>· ₹{"₹".repeat(Math.max(1, r.price_band - 1))}</span>
                      {r.is_interstate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          <Truck className="h-3 w-3" /> +₹{r.interstate_delivery_fee} interstate
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#FFF5EE] px-2 py-1 text-[11.5px] font-bold text-[#C23B00]">
                    <Star className="h-3 w-3 fill-[#FF5200] text-[#FF5200]" />
                    {r.rating.toFixed(1)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

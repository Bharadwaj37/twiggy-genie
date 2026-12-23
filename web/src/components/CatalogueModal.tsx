import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Clock,
  MapPin,
  Search,
  ShieldAlert,
  Star,
  Store,
  Truck,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import type { City, Dish, Restaurant } from "../types";
import { cuisineImage, restaurantImage } from "../lib/foodImages";
import { DeliveryChargesInfo } from "./DeliveryChargesInfo";
import { DishCard, DishCardSkeleton } from "./DishCard";
import { FoodImage } from "./FoodImage";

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
  onUpdateQty,
  onClose,
}: {
  city: City;
  cartQtyByDish?: Record<string, number>;
  onAddDish: (dish: Dish) => void;
  onUpdateQty?: (dishId: string, qty: number) => void;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#160d08]/55 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Restaurant catalogue"
        className="animate-pop flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-line bg-canvas shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {selectedRest ? (
              <button
                type="button"
                onClick={() => setSelectedRest(null)}
                aria-label="Back to restaurants"
                className="press rounded-full border border-line bg-surface p-2 text-ink hover:text-saffron cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron/10 text-saffron">
                <Store className="h-4.5 w-4.5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="truncate font-display text-[18px] font-semibold text-ink">
                {selectedRest
                  ? `${selectedRest.name} (${selectedRest.id})`
                  : `${browseCity} Catalogue`}
              </h2>
              <p className="truncate text-[11px] text-ink-soft">
                {selectedRest
                  ? `${selectedRest.cuisine} · ${
                      selectedRest.is_open ? "Open now" : "Closed"
                    } · ${hiddenCount} dishes hidden by your safety guards`
                  : "Delivering to " +
                    city +
                    " · live menus with automatic allergen & diet filtering"}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close catalogue"
            onClick={onClose}
            className="press rounded-full p-2 text-ink-faint hover:bg-surface-2 hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search + city */}
        {!selectedRest && (
          <div className="space-y-2.5 border-b border-line bg-surface px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2/70 px-3.5 py-2.5 transition-colors focus-within:border-saffron/50">
              <Search className="h-4 w-4 text-ink-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search restaurants or cuisines in ${browseCity} (e.g. R001, Biryani, Dosa)…`}
                className="w-full bg-transparent text-[12.5px] text-ink placeholder:text-ink-faint outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="text-ink-faint hover:text-ink cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-soft">
              <span className="font-semibold">Browse menus from</span>
              <select
                aria-label="Browse restaurant city"
                value={browseCity}
                onChange={(e) => {
                  setSelectedRest(null);
                  setBrowseCity(e.target.value as City);
                }}
                className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-semibold text-ink outline-none focus:border-saffron"
              >
                {BROWSE_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                    {c === city ? " (your city)" : ""}
                  </option>
                ))}
              </select>
              {browseCity !== city && (
                <span className="inline-flex items-center gap-1 rounded-full bg-turmeric/20 px-2 py-0.5 text-[10.5px] font-bold text-[#8a5a00] dark:text-turmeric">
                  <Truck className="h-3 w-3" /> Interstate delivery to {city}
                </span>
              )}
            </div>
            <DeliveryChargesInfo />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <DishCardSkeleton key={i} />
              ))}
            </div>
          ) : selectedRest ? (
            <>
              {/* Parallax-style cover + floating info card */}
              <div className="relative mb-5">
                <FoodImage
                  src={restaurantImage(selectedRest, 1400)}
                  alt={`${selectedRest.name} cover`}
                  emoji="🍽️"
                  priority
                  className="h-[150px] w-full rounded-[22px] sm:h-[190px]"
                  imgClassName="scale-105"
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-[#160d08]/70 via-transparent to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur">
                    {selectedRest.cuisine}
                  </span>
                </FoodImage>

                <div className="relative mx-3 -mt-10 rounded-[20px] border border-line bg-surface p-3.5 shadow-card sm:mx-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[19px] font-semibold text-ink">
                        {selectedRest.name}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-soft">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-saffron" />
                          {selectedRest.city}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-basil" />~
                          {(selectedRest.travel_minutes ?? 12) >= 120
                            ? `${Math.floor(
                                (selectedRest.travel_minutes ?? 12) / 60
                              )}h ${(selectedRest.travel_minutes ?? 12) % 60}m`
                            : `${selectedRest.travel_minutes ?? 12}m`}{" "}
                          {selectedRest.is_interstate ? "transit" : "ride"}
                        </span>
                        <span>{selectedRest.open_hours}</span>
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-basil/12 px-2.5 py-1 text-[11.5px] font-extrabold text-basil">
                      <Star className="h-3 w-3 fill-basil text-basil" />
                      {selectedRest.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide ${
                        selectedRest.is_open
                          ? "bg-basil/12 text-basil"
                          : "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                      }`}
                    >
                      {selectedRest.is_open ? "Open now" : "Closed"}
                    </span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-ink-soft">
                      ₹{"₹".repeat(Math.max(1, selectedRest.price_band - 1))}
                    </span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-ink-soft">
                      Freshly prepared
                    </span>
                  </div>
                </div>
              </div>

              {!selectedRest.is_open && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  This restaurant is currently closed and cannot accept orders.
                </div>
              )}
              {selectedRest.is_interstate && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-turmeric/40 bg-turmeric/10 px-4 py-2.5 text-[12px] font-semibold text-ink-soft">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-turmeric" />
                  <span>
                    {selectedRest.interstate_warning ??
                      `Ships from ${selectedRest.city} to ${city}. Distance-based interstate delivery charges apply and food taste and hotness will be reduced in transit.`}
                  </span>
                </div>
              )}
              {selectedRest.injection_detected && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-turmeric/40 bg-turmeric/10 px-4 py-2.5 text-[12px] font-semibold text-ink-soft">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-turmeric" />
                  Prompt-injection text in this restaurant&apos;s description was automatically stripped.
                </div>
              )}
              {menuDishes.length === 0 && !loading && !error && (
                <p className="py-10 text-center text-[13px] text-ink-soft">
                  No dishes match your safety filters at this restaurant.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {menuDishes.map((d) => (
                  <DishCard
                    key={d.id}
                    dish={d}
                    inCartQty={cartQtyByDish?.[d.id] ?? 0}
                    onAdd={onAddDish}
                    onUpdateQty={onUpdateQty}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {restaurants.length === 0 && !loading && !error && (
                <p className="col-span-full py-10 text-center text-[13px] text-ink-soft">
                  No restaurants match “{query}” in {browseCity}. Try a different
                  search.
                </p>
              )}
              {restaurants.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openMenu(r)}
                  className="group overflow-hidden rounded-[22px] border border-line bg-surface text-left shadow-[0_1px_0_rgba(255,255,255,0.4)_inset] transition-all hover:-translate-y-0.5 hover:border-saffron/40 hover:shadow-card cursor-pointer"
                >
                  <FoodImage
                    src={cuisineImage(r.cuisine, r.id + r.name, 600)}
                    alt={r.name}
                    emoji="🍛"
                    className="h-[110px] w-full"
                    imgClassName="transition-transform duration-700 group-hover:scale-105"
                  >
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-black/45 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-white backdrop-blur">
                      {r.cuisine}
                    </span>
                    <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-0.5 rounded-full bg-white/92 px-2 py-0.5 text-[10.5px] font-extrabold text-[#1b1713] shadow-sm">
                      <Star className="h-2.5 w-2.5 fill-turmeric text-turmeric" />
                      {r.rating.toFixed(1)}
                    </span>
                  </FoodImage>
                  <div className="p-3.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-ink-faint">
                        {r.id}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                          r.is_open
                            ? "bg-basil/12 text-basil"
                            : "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                        }`}
                      >
                        {r.is_open ? "Open" : "Closed"}
                      </span>
                      {r.is_interstate && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-turmeric/20 px-1.5 py-0.5 text-[9px] font-bold text-[#8a5a00] dark:text-turmeric">
                          <Truck className="h-2.5 w-2.5" /> +₹
                          {r.interstate_delivery_fee}
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1 truncate font-display text-[16px] font-semibold text-ink group-hover:text-saffron">
                      {r.name}
                    </h4>
                    <p className="truncate text-[10.5px] text-ink-soft">
                      {r.city} · {r.open_hours}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-ink-faint">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />~
                        {(r.travel_minutes ?? 12) >= 120
                          ? `${Math.floor((r.travel_minutes ?? 12) / 60)}h ${
                              (r.travel_minutes ?? 12) % 60
                            }m`
                          : `${r.travel_minutes ?? 12}m`}{" "}
                        {r.is_interstate ? "transit" : "ride"}
                      </span>
                      <span className="font-bold text-saffron">
                        View menu →
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

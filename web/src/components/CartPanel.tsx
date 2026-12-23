import {
  AlertTriangle,
  ArrowRight,
  Bike,
  CheckCircle2,
  Clock,
  FastForward,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  XCircle,
} from "lucide-react";
import type { CartView, Order, OrderStatus } from "../types";
import { FALLBACK_DISH_IMAGE, dishImage } from "../lib/foodImages";
import { DeliveryChargesInfo } from "./DeliveryChargesInfo";
import { FoodImage } from "./FoodImage";

function formatEta(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes >= 120) {
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return `${hours}h${rem > 0 ? ` ${rem}m` : ""}`;
  }
  return `${minutes}m`;
}

const ORDER_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: "PLACED", label: "Placed" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "DELIVERED", label: "Delivered" },
];

export function CartPanel({
  cart,
  orders,
  activeTab,
  onTabChange,
  onUpdateQty,
  onClearCart,
  onCheckout,
  onAdvanceOrder,
  onToggleSim,
  onCancelOrder,
}: {
  cart: CartView | null;
  orders: Order[];
  activeTab: "cart" | "orders";
  onTabChange: (t: "cart" | "orders") => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onCheckout: () => void;
  onAdvanceOrder: (orderId: string) => void;
  onToggleSim: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
}) {
  const itemCount = cart?.item_count ?? 0;
  const activeOrdersCount = orders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  ).length;

  return (
    <aside className="flex h-full flex-col border-l border-line bg-surface">
      {/* Tabs */}
      <div className="border-b border-line bg-surface-2/60 p-2">
        <div className="flex gap-1 rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => onTabChange("cart")}
            className={`press flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-bold transition-all cursor-pointer ${
              activeTab === "cart"
                ? "bg-ink text-canvas shadow-sm"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            <ShoppingBag
              className={`h-3.5 w-3.5 ${activeTab === "cart" ? "text-saffron" : ""}`}
            />
            Live Cart
            {itemCount > 0 && (
              <span className="rounded-full bg-saffron px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white tnum">
                {itemCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onTabChange("orders")}
            className={`press flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-bold transition-all cursor-pointer ${
              activeTab === "orders"
                ? "bg-ink text-canvas shadow-sm"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            <Bike
              className={`h-3.5 w-3.5 ${activeTab === "orders" ? "text-basil" : ""}`}
            />
            Orders
            {activeOrdersCount > 0 && (
              <span className="animate-pulse rounded-full bg-basil px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white tnum">
                {activeOrdersCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* CART TAB */}
      {activeTab === "cart" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {cart === null ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-saffron border-t-transparent" />
              <p className="text-[12.5px] text-ink-soft">Loading your cart…</p>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="relative flex h-16 w-16 items-center justify-center rounded-[22px] bg-gradient-to-br from-saffron/15 to-turmeric/20 text-saffron">
                <ShoppingBag className="h-7 w-7" />
                <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-turmeric ring-4 ring-surface" />
              </div>
              <h3 className="mt-4 font-display text-[18px] font-semibold text-ink">
                Your cart is empty
              </h3>
              <p className="mt-1.5 max-w-[230px] text-[12px] leading-relaxed text-ink-soft">
                Ask Genie what you&apos;re craving or browse the catalogue. Add as
                many dishes as you like — mix any restaurants in one cart.
              </p>
            </div>
          ) : (
            <>
              {/* Restaurant header */}
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-[16px] font-semibold text-ink">
                    {cart.is_multi_restaurant
                      ? `${cart.restaurants.length} restaurants · ${cart.item_count} item${cart.item_count === 1 ? "" : "s"}`
                      : cart.restaurant_name}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-soft">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-basil" />
                      {formatEta(cart.eta_minutes)}{" "}
                      <span className="text-ink-faint">
                        (prep + {cart.interstate ? "interstate transit" : "ride"})
                      </span>
                    </span>
                  </div>
                  {cart.is_multi_restaurant && (
                    <p className="mt-0.5 truncate text-[10.5px] text-ink-faint">
                      {cart.restaurants.map((g) => g.restaurant_name).join(" · ")}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClearCart}
                  title="Clear cart"
                  className="press rounded-full p-2 text-ink-faint transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* Items list */}
              <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
                {cart.items.map((item) => (
                  <div
                    key={item.dish_id}
                    className="group flex items-center justify-between gap-2.5 rounded-[18px] border border-line bg-surface-2/50 p-2.5 transition-colors hover:border-saffron/30"
                  >
                    <FoodImage
                      src={dishImage(
                        {
                          id: item.dish_id,
                          name: item.name,
                          restaurant_cuisine: "North Indian",
                          image: item.image,
                        },
                        240
                      )}
                      alt={item.name}
                      emoji="🍲"
                      fallbackSrc={FALLBACK_DISH_IMAGE}
                      className="h-14 w-14 shrink-0 rounded-[14px]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-bold text-ink">
                        {item.name}
                      </p>
                      <p className="truncate text-[10.5px] text-ink-soft">
                        {item.restaurant_name}
                      </p>
                      <p className="text-[10.5px] text-ink-faint tnum">
                        ₹{item.price} each ·{" "}
                        <span className="font-mono">{item.dish_id}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <div className="flex items-center rounded-full border border-line bg-surface">
                        <button
                          type="button"
                          aria-label={`Remove one ${item.name}`}
                          onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                          className="press px-2 py-1 text-ink-soft hover:text-saffron cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[18px] text-center text-[11.5px] font-extrabold text-ink tnum">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add one ${item.name}`}
                          onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                          className="press px-2 py-1 text-ink-soft hover:text-saffron cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-[12px] font-extrabold text-ink tnum">
                        ₹{item.line_total}
                      </span>
                    </div>
                  </div>
                ))}

                {/* Interstate delivery warnings */}
                {cart.interstate_warnings.map((warning, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-[16px] border border-turmeric/40 bg-turmeric/10 px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft"
                  >
                    <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-turmeric" />
                    <div>
                      <p className="font-bold text-ink">
                        Interstate delivery · taste &amp; hotness warning
                      </p>
                      <p className="mt-0.5">{warning}</p>
                    </div>
                  </div>
                ))}

                {/* Free delivery nudge (per restaurant) */}
                {cart.pricing.amount_for_free_delivery > 0 ? (
                  <div className="rounded-[16px] border border-saffron/20 bg-saffron/8 px-3 py-2 text-[11px] leading-relaxed text-ink-soft">
                    Add{" "}
                    <strong className="text-saffron">
                      ₹{cart.pricing.amount_for_free_delivery}
                    </strong>{" "}
                    more at a restaurant for{" "}
                    <strong className="text-ink">free local delivery</strong>{" "}
                    (₹500+ per restaurant, not the whole cart).
                  </div>
                ) : cart.pricing.subtotal > 0 && cart.pricing.delivery_fee === 0 ? (
                  <div className="flex items-center gap-1.5 rounded-[16px] border border-basil/25 bg-basil/10 px-3 py-2 text-[11px] font-semibold text-basil">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Free local delivery unlocked (₹500+ at this restaurant)!
                  </div>
                ) : null}

                {/* Safety status */}
                <div className="flex items-center gap-1.5 rounded-[16px] border border-basil/25 bg-basil/8 px-3 py-2 text-[11px] font-medium text-basil">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  All items passed diet &amp; allergen checks
                </div>

                <DeliveryChargesInfo defaultOpen className="bg-surface" />
              </div>

              {/* Footer billing + checkout */}
              <div className="space-y-2 border-t border-line bg-surface-2/50 p-4">
                {cart.delivery_address && (
                  <div className="flex items-center gap-1.5 pb-1 text-[10.5px] text-ink-soft">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-saffron" />
                    <span className="truncate">
                      Deliver to{" "}
                      <strong className="text-ink">{cart.delivery_address.label}</strong>{" "}
                      ({cart.delivery_address.area})
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-[11.5px] text-ink-soft">
                  <span>Subtotal</span>
                  <span className="tnum">₹{cart.pricing.subtotal}</span>
                </div>
                <div className="flex justify-between text-[11.5px] text-ink-soft">
                  <span>Delivery</span>
                  <span
                    className={`tnum ${
                      cart.pricing.delivery_fee === 0
                        ? "font-bold text-basil"
                        : ""
                    }`}
                  >
                    {cart.pricing.delivery_fee === 0
                      ? "FREE"
                      : `₹${cart.pricing.delivery_fee}`}
                  </span>
                </div>

                {cart.restaurants.length > 0 && (
                  <div className="space-y-0.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-[10px] text-ink-soft">
                    {cart.restaurants.map((group) => (
                      <div
                        key={group.restaurant_id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {group.restaurant_name}
                          <span className="text-ink-faint">
                            {" "}
                            · {group.restaurant_city}
                          </span>
                          {group.interstate && (
                            <span className="font-semibold text-saffron">
                              {" "}
                              → {cart.delivery_address?.city ?? "you"}
                            </span>
                          )}
                        </span>
                        <span
                          className={`shrink-0 font-semibold tnum ${
                            group.delivery_fee === 0
                              ? "text-basil"
                              : group.interstate
                              ? "text-saffron"
                              : ""
                          }`}
                        >
                          {group.delivery_fee === 0
                            ? "FREE"
                            : `₹${group.delivery_fee}`}
                        </span>
                      </div>
                    ))}
                    <p className="pt-0.5 text-[9.5px] leading-snug text-ink-faint">
                      Same city: ₹29 per restaurant, FREE at ₹500+. Other state:
                      ₹1.5/km (min ₹99), never waived. Summed per restaurant. GST
                      5% extra.
                    </p>
                  </div>
                )}

                <div className="flex justify-between text-[11.5px] text-ink-soft">
                  <span>GST (5%)</span>
                  <span className="tnum">₹{cart.pricing.gst}</span>
                </div>
                <div className="flex items-end justify-between border-t border-line pt-2 text-ink">
                  <span className="text-[12.5px] font-bold uppercase tracking-wide">
                    Total
                  </span>
                  <span className="font-display text-[22px] font-semibold leading-none tnum">
                    ₹{cart.pricing.total}
                  </span>
                </div>

                {cart.requires_high_value_confirm && (
                  <p className="rounded-xl border border-turmeric/40 bg-turmeric/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-soft">
                    Exceeds ₹2,000 — double confirmation required
                  </p>
                )}
                {cart.interstate && (
                  <p className="flex items-start gap-1.5 rounded-xl border border-turmeric/40 bg-turmeric/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-soft">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-turmeric" />
                    Interstate cart — you&apos;ll confirm &quot;I proceed&quot;
                    before placing the order
                  </p>
                )}

                <button
                  type="button"
                  onClick={onCheckout}
                  className="press mt-1 flex w-full items-center justify-between gap-2 rounded-full bg-saffron px-4 py-3 text-[13px] font-extrabold text-white shadow-[0_12px_26px_-12px_rgba(255,90,31,0.95)] transition-colors hover:bg-saffron-deep cursor-pointer"
                >
                  <span>Prepare Checkout</span>
                  <span className="flex items-center gap-1.5 tnum">
                    ₹{cart.pricing.total}
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ORDERS TAB */}
      {activeTab === "orders" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
          {orders.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-basil/10 text-basil">
                <Bike className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-[18px] font-semibold text-ink">
                No orders yet
              </h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
                Once you confirm an order, watch live simulated delivery updates
                here.
              </p>
            </div>
          ) : (
            orders.map((ord) => {
              const stageIdx = ORDER_STEPS.findIndex((s) => s.key === ord.status);
              const isTerminal =
                ord.status === "DELIVERED" || ord.status === "CANCELLED";
              const canCancel =
                ord.status === "PLACED" || ord.status === "CONFIRMED";

              return (
                <div
                  key={ord.id}
                  className="space-y-3 overflow-hidden rounded-[20px] border border-line bg-surface-2/50 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10.5px] font-bold text-saffron">
                        {ord.id}
                      </span>
                      <h4 className="truncate font-display text-[15px] font-semibold text-ink">
                        {ord.restaurant_name}
                      </h4>
                      <p className="text-[10.5px] text-ink-soft tnum">
                        ₹{ord.pricing.total} ·{" "}
                        {ord.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide ${
                        ord.status === "DELIVERED"
                          ? "bg-basil/15 text-basil"
                          : ord.status === "CANCELLED"
                          ? "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                          : "bg-turmeric/20 text-[#8a5a00] dark:text-turmeric"
                      }`}
                    >
                      {ord.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  {ord.status !== "CANCELLED" && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-5 gap-1">
                        {ORDER_STEPS.map((st, idx) => (
                          <div
                            key={st.key}
                            className={`h-1.5 rounded-full transition-all ${
                              idx <= stageIdx ? "bg-basil" : "bg-line"
                            }`}
                            title={st.label}
                          />
                        ))}
                      </div>
                      <div className="flex justify-between text-[10px] text-ink-soft">
                        <span>{ORDER_STEPS[Math.max(0, stageIdx)]?.label}</span>
                        <span className="tnum">
                          {ord.status === "DELIVERED"
                            ? "Arrived!"
                            : `~${ord.remaining_minutes}m left`}
                        </span>
                      </div>
                    </div>
                  )}

                  {ord.rider_name && ord.status !== "CANCELLED" && (
                    <div className="flex items-center justify-between rounded-[14px] border border-line bg-surface px-3 py-2 text-[11.5px]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-basil/10">
                          <Bike className="h-3.5 w-3.5 text-basil" />
                        </span>
                        <span className="font-bold text-ink">{ord.rider_name}</span>
                      </div>
                      <span
                        className="text-right text-[10px] leading-tight text-ink-faint"
                        title="Simulated rider — demo contact only, no real phone number is shared"
                      >
                        Demo contact
                        <span className="block font-mono">+91 00000 00000</span>
                      </span>
                    </div>
                  )}

                  {ord.timeline.length > 0 && (
                    <p className="text-[11px] leading-relaxed text-ink-soft">
                      {ord.timeline[ord.timeline.length - 1].message}
                    </p>
                  )}

                  {!isTerminal && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onAdvanceOrder(ord.id)}
                        className="press flex flex-1 items-center justify-center gap-1 rounded-full bg-ink px-2.5 py-1.5 text-[11px] font-bold text-canvas transition-colors hover:bg-saffron cursor-pointer"
                      >
                        <FastForward className="h-3.5 w-3.5" />
                        Next Step
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSim(ord.id)}
                        title={
                          ord.auto_simulate
                            ? "Pause auto-simulator"
                            : "Resume auto-simulator"
                        }
                        className="press inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink-soft hover:text-ink cursor-pointer"
                      >
                        {ord.auto_simulate ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => onCancelOrder(ord.id)}
                          title="Cancel order"
                          className="press rounded-full border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </aside>
  );
}

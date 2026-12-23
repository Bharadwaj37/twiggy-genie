import {
  AlertTriangle,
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
import { DeliveryChargesInfo } from "./DeliveryChargesInfo";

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
    <aside className="flex h-full flex-col border-l border-[#E7E2D9] bg-white">
      {/* Tabs */}
      <div className="flex border-b border-[#E7E2D9] p-2 gap-1.5 bg-[#FAF8F5]">
        <button
          type="button"
          onClick={() => onTabChange("cart")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-bold transition-all cursor-pointer ${
            activeTab === "cart"
              ? "bg-white text-[#141413] shadow-sm border border-[#E7E2D9]"
              : "text-[#78716C] hover:text-[#141413]"
          }`}
        >
          <ShoppingBag className="h-4 w-4 text-[#FF5200]" />
          Live Cart
          {itemCount > 0 && (
            <span className="rounded-full bg-[#FF5200] px-1.5 py-0.5 text-[10.5px] font-extrabold text-white leading-none">
              {itemCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onTabChange("orders")}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-bold transition-all cursor-pointer ${
            activeTab === "orders"
              ? "bg-white text-[#141413] shadow-sm border border-[#E7E2D9]"
              : "text-[#78716C] hover:text-[#141413]"
          }`}
        >
          <Bike className="h-4 w-4 text-[#0D8A52]" />
          Orders
          {activeOrdersCount > 0 && (
            <span className="rounded-full bg-[#0D8A52] px-1.5 py-0.5 text-[10.5px] font-extrabold text-white leading-none animate-pulse">
              {activeOrdersCount}
            </span>
          )}
        </button>
      </div>

      {/* CART TAB */}
      {activeTab === "cart" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {cart === null ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#FF5200] border-t-transparent" />
              <p className="text-[12.5px] text-[#78716C]">Loading your cart…</p>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF5EE] text-[#FF5200]">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-[15px] font-bold text-[#141413]">
                Your cart is empty
              </h3>
              <p className="mt-1.5 max-w-[230px] text-[12.5px] leading-relaxed text-[#78716C]">
                Ask Genie what you're craving or browse the catalogue. Add as many
                dishes as you like — mix any restaurants in one cart.
              </p>
            </div>
          ) : (
            <>
              {/* Restaurant header */}
              <div className="flex items-center justify-between border-b border-[#F0ECE6] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-extrabold text-[#141413]">
                    {cart.is_multi_restaurant
                      ? `${cart.restaurants.length} restaurants · ${cart.item_count} item${cart.item_count === 1 ? "" : "s"}`
                      : cart.restaurant_name}
                  </p>
                  <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[#78716C]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatEta(cart.eta_minutes)}{" "}
                      <span className="text-[#A8A29E]">
                        (prep + {cart.interstate ? "interstate transit" : "ride"})
                      </span>
                    </span>
                  </div>
                  {cart.is_multi_restaurant && (
                    <p className="mt-0.5 truncate text-[11px] text-[#78716C]">
                      {cart.restaurants.map((g) => g.restaurant_name).join(" · ")}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClearCart}
                  title="Clear cart"
                  className="rounded-lg p-1.5 text-[#A8A29E] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* Items list */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                {cart.items.map((item) => (
                  <div
                    key={item.dish_id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#F0ECE6] bg-[#FAF8F5] p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#141413]">
                        {item.name}
                      </p>
                      <p className="truncate text-[11px] text-[#78716C]">
                        {item.restaurant_name}
                      </p>
                      <p className="text-[11.5px] text-[#78716C]">
                        ₹{item.price} each ·{" "}
                        <span className="font-mono text-[10.5px]">{item.dish_id}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center rounded-lg border border-[#E7E2D9] bg-white">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                          className="px-1.5 py-1 text-[#57534E] hover:text-[#FF5200] cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[20px] text-center text-[12px] font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                          className="px-1.5 py-1 text-[#57534E] hover:text-[#FF5200] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="w-12 text-right text-[12.5px] font-bold text-[#141413]">
                        ₹{item.line_total}
                      </span>
                    </div>
                  </div>
                ))}

                {/* Interstate delivery warnings */}
                {cart.interstate_warnings.map((warning, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-950"
                  >
                    <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-bold text-amber-900">
                        Interstate delivery · taste &amp; hotness warning
                      </p>
                      <p className="mt-0.5 text-amber-800">{warning}</p>
                    </div>
                  </div>
                ))}

                {/* Free delivery nudge (local restaurants only, per restaurant) */}
                {cart.pricing.amount_for_free_delivery > 0 ? (
                  <div className="rounded-xl bg-[#FFF5EE] px-3 py-2 text-[11.5px] text-[#C23B00]">
                    Add <strong>₹{cart.pricing.amount_for_free_delivery}</strong> more at a
                    restaurant for <strong>free local delivery</strong> (₹500+ per
                    restaurant, not the whole cart).
                  </div>
                ) : cart.pricing.subtotal > 0 && cart.pricing.delivery_fee === 0 ? (
                  <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Free local delivery unlocked (₹500+ at this restaurant)!
                  </div>
                ) : null}

                {/* Safety status */}
                <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200/70 bg-emerald-50/60 px-3 py-2 text-[11.5px] font-medium text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  All items passed diet & allergen checks
                </div>

                {/* Delivery charges explained */}
                <DeliveryChargesInfo defaultOpen className="bg-white/75" />
              </div>

              {/* Footer billing + checkout */}
              <div className="border-t border-[#E7E2D9] bg-[#FAF8F5] p-4 space-y-2">
                {cart.delivery_address && (
                  <div className="flex items-center gap-1.5 text-[11.5px] text-[#57534E] pb-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FF5200]" />
                    <span className="truncate">
                      Deliver to <strong>{cart.delivery_address.label}</strong> ({cart.delivery_address.area})
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[12px] text-[#57534E]">
                  <span>Subtotal</span>
                  <span>₹{cart.pricing.subtotal}</span>
                </div>
                <div className="flex justify-between text-[12px] text-[#57534E]">
                  <span>Delivery</span>
                  <span>
                    {cart.pricing.delivery_fee === 0 ? "FREE" : `₹${cart.pricing.delivery_fee}`}
                  </span>
                </div>
                {cart.restaurants.length > 0 && (
                  <div className="space-y-0.5 rounded-lg border border-[#F0ECE6] bg-white/70 px-2.5 py-1.5 text-[10.5px] text-[#57534E]">
                    {cart.restaurants.map((group) => (
                      <div
                        key={group.restaurant_id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {group.restaurant_name}
                          <span className="text-[#A8A29E]"> · {group.restaurant_city}</span>
                          {group.interstate && (
                            <span className="font-semibold text-amber-700">
                              {" "}
                              → {cart.delivery_address?.city ?? "you"}
                            </span>
                          )}
                        </span>
                        <span
                          className={`shrink-0 font-semibold ${
                            group.delivery_fee === 0
                              ? "text-emerald-700"
                              : group.interstate
                              ? "text-amber-800"
                              : ""
                          }`}
                        >
                          {group.delivery_fee === 0
                            ? "FREE"
                            : `₹${group.delivery_fee}`}
                        </span>
                      </div>
                    ))}
                    <p className="pt-0.5 text-[10px] leading-snug text-[#78716C]">
                      Same city: ₹29 per restaurant, FREE when that restaurant&apos;s
                      items total ₹500+. Other state: ₹1.5/km (min ₹99), never waived.
                      Delivery is summed per restaurant. GST 5% extra.
                    </p>
                  </div>
                )}
                <div className="flex justify-between text-[12px] text-[#57534E]">
                  <span>GST (5%)</span>
                  <span>₹{cart.pricing.gst}</span>
                </div>
                <div className="flex justify-between border-t border-[#E7E2D9] pt-2 text-[15px] font-extrabold text-[#141413]">
                  <span>Total</span>
                  <span>₹{cart.pricing.total}</span>
                </div>

                {cart.requires_high_value_confirm && (
                  <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Exceeds ₹2,000 — double confirmation required
                  </p>
                )}
                {cart.interstate && (
                  <p className="flex items-start gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    Interstate cart — you'll confirm "I proceed" before placing the order
                  </p>
                )}

                <button
                  type="button"
                  onClick={onCheckout}
                  className="mt-1 w-full rounded-xl bg-[#FF5200] px-4 py-2.5 text-[13.5px] font-bold text-white shadow-sm transition-colors hover:bg-[#E04300] cursor-pointer"
                >
                  Prepare Checkout · ₹{cart.pricing.total}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ORDERS TAB */}
      {activeTab === "orders" && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {orders.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#0D8A52]">
                <Bike className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-[15px] font-bold text-[#141413]">
                No orders yet
              </h3>
              <p className="mt-1.5 text-[12.5px] text-[#78716C]">
                Once you confirm an order, watch live simulated delivery updates here.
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
                  className="overflow-hidden rounded-2xl border border-[#E7E2D9] bg-[#FAF8F5] p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-[#FF5200]">
                        {ord.id}
                      </span>
                      <h4 className="text-[14px] font-extrabold text-[#141413]">
                        {ord.restaurant_name}
                      </h4>
                      <p className="text-[11.5px] text-[#78716C]">
                        ₹{ord.pricing.total} · {ord.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        ord.status === "DELIVERED"
                          ? "bg-emerald-100 text-emerald-800"
                          : ord.status === "CANCELLED"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {ord.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  {/* Progress stepper */}
                  {ord.status !== "CANCELLED" && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-5 gap-1">
                        {ORDER_STEPS.map((st, idx) => (
                          <div
                            key={st.key}
                            className={`h-1.5 rounded-full transition-all ${
                              idx <= stageIdx ? "bg-[#0D8A52]" : "bg-[#E7E2D9]"
                            }`}
                            title={st.label}
                          />
                        ))}
                      </div>
                      <div className="flex justify-between text-[10.5px] text-[#78716C]">
                        <span>{ORDER_STEPS[Math.max(0, stageIdx)]?.label}</span>
                        <span>
                          {ord.status === "DELIVERED"
                            ? "Arrived!"
                            : `~${ord.remaining_minutes}m left`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Rider card */}
                  {ord.rider_name && ord.status !== "CANCELLED" && (
                    <div className="flex items-center justify-between rounded-xl bg-white border border-[#E7E2D9] px-3 py-2 text-[12px]">
                      <div className="flex items-center gap-2">
                        <Bike className="h-4 w-4 text-[#0D8A52]" />
                        <span className="font-semibold text-[#141413]">
                          {ord.rider_name}
                        </span>
                      </div>
                      <span
                        className="text-right text-[10.5px] leading-tight text-[#78716C]"
                        title="Simulated rider — demo contact only, no real phone number is shared"
                      >
                        Demo contact
                        <span className="block font-mono">+91 00000 00000</span>
                      </span>
                    </div>
                  )}

                  {/* Latest timeline event */}
                  {ord.timeline.length > 0 && (
                    <p className="text-[11.5px] leading-relaxed text-[#57534E]">
                      {ord.timeline[ord.timeline.length - 1].message}
                    </p>
                  )}

                  {/* Simulator controls */}
                  {!isTerminal && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onAdvanceOrder(ord.id)}
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#141413] px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#FF5200] cursor-pointer"
                      >
                        <FastForward className="h-3.5 w-3.5" />
                        Next Step
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSim(ord.id)}
                        title={ord.auto_simulate ? "Pause auto-simulator" : "Resume auto-simulator"}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E7E2D9] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#57534E] hover:bg-[#F5F2EC] cursor-pointer"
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
                          className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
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

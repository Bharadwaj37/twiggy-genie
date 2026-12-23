import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import type { ConfirmationQuote } from "../types";
import { FALLBACK_DISH_IMAGE, dishImage } from "../lib/foodImages";
import { FoodImage } from "./FoodImage";

export function ConfirmationCard({
  quote,
  status,
  onConfirm,
  onCancel,
  submitting,
}: {
  quote: ConfirmationQuote;
  status: "pending" | "confirmed" | "cancelled";
  onConfirm: (
    quote: ConfirmationQuote,
    highValueConfirmed: boolean,
    interstateConfirmed: boolean
  ) => void;
  onCancel: () => void;
  submitting?: boolean;
}) {
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [interstateChecked, setInterstateChecked] = useState(false);
  const isInterstate = Boolean(quote.requires_interstate_confirm || quote.interstate);
  const multiRestaurant = (quote.restaurant_ids?.length ?? 0) > 1;
  const safetyChecks = quote.safety_checks.filter(
    (check) => !check.startsWith("HIGH VALUE") && !check.startsWith("Budget")
  );

  if (status === "confirmed") {
    return (
      <div className="mt-3 flex items-center gap-2.5 rounded-[20px] border border-basil/25 bg-basil/10 px-4 py-3 text-[13px] font-semibold text-basil">
        <CheckCircle2 className="h-5 w-5 shrink-0" />
        Order confirmed and sent to {quote.restaurant_name}! Track live progress in
        the Order Tracker.
      </div>
    );
  }

  if (status === "cancelled") {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-[20px] border border-line bg-surface-2 px-4 py-2.5 text-[12.5px] text-ink-soft">
        <X className="h-4 w-4" />
        Confirmation cancelled — no order was placed.
      </div>
    );
  }

  const canConfirm =
    (!quote.requires_high_value_confirm || highValueChecked) &&
    (!isInterstate || interstateChecked);

  return (
    <div className="mt-3 overflow-hidden rounded-[24px] border border-line bg-surface shadow-card">
      <div className="flex items-center justify-between gap-2 bg-ink px-4 py-3 text-canvas">
        <div className="flex min-w-0 items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-saffron" />
          <span className="truncate font-display text-[15px] font-semibold">
            Confirm Order ·{" "}
            {multiRestaurant
              ? `${quote.restaurant_ids!.length} restaurants`
              : quote.restaurant_name}
          </span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10.5px] font-medium">
          <Clock className="h-3 w-3 text-saffron" />
          {quote.eta_minutes} min ETA
        </span>
      </div>

      <div className="space-y-3 p-4">
        {/* Items */}
        <div className="divide-y divide-line rounded-[18px] border border-line bg-surface-2/50 px-3">
          {quote.items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center gap-2.5 py-2.5 text-[12.5px]"
            >
              <FoodImage
                src={dishImage(
                  {
                    id: item.dish_id,
                    name: item.name,
                    restaurant_cuisine: "North Indian",
                    image: item.image,
                  },
                  200
                )}
                alt={item.name}
                emoji="🍲"
                fallbackSrc={FALLBACK_DISH_IMAGE}
                className="h-10 w-10 shrink-0 rounded-[11px]"
              />
              <div className="min-w-0 flex-1">
                <span className="font-bold text-ink">
                  {item.quantity}× {item.name}
                </span>
                <span className="ml-1.5 font-mono text-[10px] text-ink-faint">
                  {item.dish_id}
                </span>
                {multiRestaurant && (
                  <span className="ml-1.5 text-[10.5px] text-ink-soft">
                    · {item.restaurant_name}
                  </span>
                )}
              </div>
              <span className="shrink-0 font-bold text-ink tnum">
                ₹{item.line_total}
              </span>
            </div>
          ))}
        </div>

        {/* Pricing */}
        <div className="space-y-1 px-1 text-[12px] text-ink-soft">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="tnum">₹{quote.pricing.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery fee</span>
            <span
              className={`tnum ${
                quote.pricing.delivery_fee === 0 ? "font-bold text-basil" : ""
              }`}
            >
              {quote.pricing.delivery_fee === 0
                ? "FREE"
                : `₹${quote.pricing.delivery_fee}`}
            </span>
          </div>
          {quote.restaurants && quote.restaurants.length > 0 && (
            <div className="space-y-0.5 rounded-xl bg-surface-2 px-2.5 py-1.5 text-[10.5px]">
              {quote.restaurants.map((group) => (
                <div
                  key={group.restaurant_id}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {group.restaurant_name}
                    {group.interstate
                      ? ` (${group.restaurant_city} → ${quote.delivery_address.city}, interstate)`
                      : ""}
                  </span>
                  <span
                    className={`shrink-0 font-semibold tnum ${
                      group.interstate ? "text-saffron" : ""
                    }`}
                  >
                    {group.delivery_fee === 0
                      ? "FREE (₹500+)"
                      : `₹${group.delivery_fee}`}
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="text-[10px] leading-relaxed text-ink-faint">
            Same city: ₹29 per restaurant, FREE when that restaurant&apos;s items
            total ₹500+. Other state: ₹1.5/km (min ₹99), never waived by the ₹500
            rule. Delivery is summed per restaurant; GST 5% on food.
          </p>
          <div className="flex justify-between">
            <span>GST (5%)</span>
            <span className="tnum">₹{quote.pricing.gst}</span>
          </div>
          <div className="flex items-end justify-between border-t border-line pt-2 text-ink">
            <span className="text-[12px] font-bold uppercase tracking-wide">
              Total Payable
            </span>
            <span className="font-display text-[22px] font-semibold leading-none tnum">
              ₹{quote.pricing.total}
            </span>
          </div>
        </div>

        {/* Verified address */}
        <div className="flex items-start gap-2 rounded-[16px] bg-surface-2 px-3 py-2.5 text-[11.5px] text-ink-soft">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron" />
          <div>
            <span className="font-bold text-ink">
              {quote.delivery_address.label} · {quote.delivery_address.area}
            </span>
            <p>
              {quote.delivery_address.line1}, {quote.delivery_address.city}
            </p>
          </div>
        </div>

        {/* Safety checks */}
        {safetyChecks.length > 0 && (
          <div className="space-y-1 rounded-[16px] border border-basil/25 bg-basil/8 px-3 py-2.5">
            {safetyChecks.map((check, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 text-[10.5px] font-medium text-basil"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                {check}
              </div>
            ))}
          </div>
        )}

        {/* Interstate warning + explicit "I proceed" */}
        {isInterstate && (
          <div className="space-y-2.5 rounded-[18px] border border-turmeric/40 bg-turmeric/10 p-3">
            <div className="flex items-start gap-2 text-[12px] text-ink-soft">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-turmeric" />
              <div>
                <p className="font-bold text-ink">
                  Interstate delivery charge &amp; food quality warning
                </p>
                {(quote.interstate_warnings ?? []).map((warning, i) => (
                  <p key={i} className="mt-1 leading-relaxed">
                    {warning}
                  </p>
                ))}
                {(!quote.interstate_warnings ||
                  quote.interstate_warnings.length === 0) && (
                  <p className="mt-1 leading-relaxed">
                    This order ships from another state. A distance-based
                    interstate delivery charge applies, and food taste and
                    hotness will be reduced during transit.
                  </p>
                )}
              </div>
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-[14px] border border-turmeric/40 bg-surface/80 p-2.5 text-[12px] text-ink-soft">
              <input
                type="checkbox"
                checked={interstateChecked}
                onChange={(e) => setInterstateChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-saffron"
              />
              <div>
                <div className="flex items-center gap-1 font-bold text-ink">
                  <AlertTriangle className="h-3.5 w-3.5 text-turmeric" />
                  I proceed
                </div>
                <p className="mt-0.5 leading-relaxed">
                  I understand the interstate delivery charge of ₹
                  {quote.pricing.interstate_delivery_fee ?? 0} and that food taste
                  and hotness will be reduced in transit. I explicitly confirm I
                  proceed with this order.
                </p>
              </div>
            </label>
          </div>
        )}

        {/* High value guard */}
        {quote.requires_high_value_confirm && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-[18px] border border-turmeric/40 bg-turmeric/10 p-3 text-[12px] text-ink-soft">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => setHighValueChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-saffron"
            />
            <div>
              <div className="flex items-center gap-1 font-bold text-ink">
                <AlertTriangle className="h-3.5 w-3.5 text-turmeric" />
                High-Value Order Guard (Above ₹2,000)
              </div>
              <p className="mt-0.5 leading-relaxed">
                I explicitly confirm placing this ₹{quote.pricing.total} order
                {quote.user_budget
                  ? ` (exceeds my ₹${quote.user_budget} target budget)`
                  : ""}
                .
              </p>
            </div>
          </label>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!canConfirm || submitting}
            onClick={() => onConfirm(quote, highValueChecked, interstateChecked)}
            className="press flex-1 rounded-full bg-saffron px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-[0_10px_22px_-10px_rgba(255,90,31,0.95)] transition-colors hover:bg-saffron-deep disabled:opacity-40 cursor-pointer"
          >
            {submitting
              ? "Placing Order..."
              : isInterstate
              ? `I proceed & Place Order · ₹${quote.pricing.total}`
              : `Confirm & Place Order · ₹${quote.pricing.total}`}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="press rounded-full border border-line bg-surface px-4 py-2.5 text-[12px] font-semibold text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink cursor-pointer"
          >
            Cancel
          </button>
        </div>

        <p className="text-center text-[10px] text-ink-faint">
          Your total and delivery address are held while you review
        </p>
      </div>
    </div>
  );
}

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
      <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13.5px] font-semibold text-emerald-800">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        Order confirmed and sent to {quote.restaurant_name}! Track live progress in the Order Tracker.
      </div>
    );
  }

  if (status === "cancelled") {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-2xl border border-stone-200 bg-stone-100 px-4 py-2.5 text-[13px] text-stone-600">
        <X className="h-4 w-4" />
        Confirmation cancelled — no order was placed.
      </div>
    );
  }

  const canConfirm =
    (!quote.requires_high_value_confirm || highValueChecked) &&
    (!isInterstate || interstateChecked);

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#E7E2D9] bg-white shadow-[0_8px_28px_rgba(20,20,19,0.06)]">
      <div className="flex items-center justify-between gap-2 bg-[#141413] px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#FF5200]" />
          <span className="text-[13.5px] font-bold">
            Confirm Order ·{" "}
            {multiRestaurant ? `${quote.restaurant_ids!.length} restaurants` : quote.restaurant_name}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium">
          <Clock className="h-3 w-3 text-[#FF5200]" />
          {quote.eta_minutes} min ETA
        </span>
      </div>

      <div className="p-4 space-y-3">
        {/* Items */}
        <div className="divide-y divide-[#F0ECE6] rounded-xl border border-[#F0ECE6] bg-[#FAF8F5] px-3 py-1">
          {quote.items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center justify-between gap-3 py-2 text-[13px]"
            >
              <div className="min-w-0">
                <span className="font-semibold text-[#141413]">
                  {item.quantity}× {item.name}
                </span>
                <span className="ml-1.5 font-mono text-[10.5px] text-[#A8A29E]">
                  {item.dish_id}
                </span>
                {multiRestaurant && (
                  <span className="ml-1.5 text-[11px] text-[#78716C]">
                    · {item.restaurant_name}
                  </span>
                )}
              </div>
              <span className="shrink-0 font-semibold text-[#292524]">
                ₹{item.line_total}
              </span>
            </div>
          ))}
        </div>

        {/* Pricing */}
        <div className="space-y-1 text-[12.5px] text-[#57534E] px-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>₹{quote.pricing.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery fee</span>
            <span className={quote.pricing.delivery_fee === 0 ? "text-[#0D8A52] font-semibold" : ""}>
              {quote.pricing.delivery_fee === 0 ? "FREE" : `₹${quote.pricing.delivery_fee}`}
            </span>
          </div>
          {quote.restaurants && quote.restaurants.length > 0 && (
            <div className="space-y-0.5 rounded-lg bg-[#FAF8F5] px-2 py-1.5 text-[11px] text-[#57534E]">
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
                  <span className={group.interstate ? "shrink-0 font-semibold text-amber-800" : "shrink-0 font-semibold"}>
                    {group.delivery_fee === 0 ? "FREE (₹500+)" : `₹${group.delivery_fee}`}
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="text-[10.5px] leading-relaxed text-[#78716C]">
            Same city: ₹29 per restaurant, FREE when that restaurant&apos;s items
            total ₹500+. Other state: ₹1.5/km (min ₹99), never waived by the ₹500
            rule. Delivery is summed per restaurant; GST 5% on food.
          </p>
          <div className="flex justify-between">
            <span>GST (5%)</span>
            <span>₹{quote.pricing.gst}</span>
          </div>
          <div className="flex justify-between border-t border-[#E7E2D9] pt-2 text-[15px] font-extrabold text-[#141413]">
            <span>Total Payable</span>
            <span>₹{quote.pricing.total}</span>
          </div>
        </div>

        {/* Verified Address */}
        <div className="flex items-start gap-2 rounded-xl bg-[#F5F2EC] px-3 py-2.5 text-[12px] text-[#44403C]">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF5200]" />
          <div>
            <span className="font-semibold text-[#141413]">
              {quote.delivery_address.label} · {quote.delivery_address.area}
            </span>
            <p className="text-[#78716C]">
              {quote.delivery_address.line1}, {quote.delivery_address.city}
            </p>
          </div>
        </div>

        {/* Safety Checks */}
        {safetyChecks.length > 0 && (
          <div className="space-y-1 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-2.5">
            {safetyChecks.map((check, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 text-[11.5px] font-medium text-emerald-800"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                {check}
              </div>
            ))}
          </div>
        )}

        {/* Interstate delivery warning + explicit "I proceed" confirmation */}
        {isInterstate && (
          <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <div className="flex items-start gap-2 text-[12.5px] text-amber-950">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold text-amber-900">
                  Interstate delivery charge &amp; food quality warning
                </p>
                {(quote.interstate_warnings ?? []).map((warning, i) => (
                  <p key={i} className="mt-1 text-[12px] leading-relaxed text-amber-800">
                    {warning}
                  </p>
                ))}
                {(!quote.interstate_warnings || quote.interstate_warnings.length === 0) && (
                  <p className="mt-1 text-[12px] leading-relaxed text-amber-800">
                    This order ships from another state. A distance-based interstate delivery
                    charge applies, and food taste and hotness will be reduced during transit.
                  </p>
                )}
              </div>
            </div>
            <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-white/70 p-2.5 text-[12.5px] text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={interstateChecked}
                onChange={(e) => setInterstateChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#FF5200]"
              />
              <div>
                <div className="flex items-center gap-1 font-bold text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  I proceed
                </div>
                <p className="mt-0.5 text-[12px] text-amber-800">
                  I understand the interstate delivery charge of ₹
                  {quote.pricing.interstate_delivery_fee ?? 0} and that food taste and
                  hotness will be reduced in transit. I explicitly confirm I proceed with
                  this order.
                </p>
              </div>
            </label>
          </div>
        )}

        {/* High Value > ₹2,000 Guard */}
        {quote.requires_high_value_confirm && (
          <label className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => setHighValueChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#FF5200]"
            />
            <div>
              <div className="flex items-center gap-1 font-bold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5" />
                High-Value Order Guard (Above ₹2,000)
              </div>
              <p className="mt-0.5 text-[12px] text-amber-800">
                I explicitly confirm placing this ₹{quote.pricing.total} order
                {quote.user_budget
                  ? ` (exceeds my ₹${quote.user_budget} target budget)`
                  : ""}
                .
              </p>
            </div>
          </label>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!canConfirm || submitting}
            onClick={() => onConfirm(quote, highValueChecked, interstateChecked)}
            className="flex-1 rounded-xl bg-[#FF5200] px-4 py-2.5 text-[13.5px] font-bold text-white shadow-sm transition-all hover:bg-[#E04300] disabled:opacity-40 cursor-pointer"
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
            className="rounded-xl border border-[#E7E2D9] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#57534E] hover:bg-[#F5F2EC] cursor-pointer"
          >
            Cancel
          </button>
        </div>

        <p className="text-center text-[10.5px] text-[#A8A29E]">
          Your total and delivery address are held while you review
        </p>
      </div>
    </div>
  );
}

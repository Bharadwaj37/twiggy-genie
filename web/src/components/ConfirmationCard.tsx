import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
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
  onConfirm: (quote: ConfirmationQuote, highValueConfirmed: boolean) => void;
  onCancel: () => void;
  submitting?: boolean;
}) {
  const [highValueChecked, setHighValueChecked] = useState(false);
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

  const canConfirm = !quote.requires_high_value_confirm || highValueChecked;

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#E7E2D9] bg-white shadow-[0_8px_28px_rgba(20,20,19,0.06)]">
      <div className="flex items-center justify-between gap-2 bg-[#141413] px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#FF5200]" />
          <span className="text-[13.5px] font-bold">
            Confirm Order · {quote.restaurant_name}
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
            onClick={() => onConfirm(quote, highValueChecked)}
            className="flex-1 rounded-xl bg-[#FF5200] px-4 py-2.5 text-[13.5px] font-bold text-white shadow-sm transition-all hover:bg-[#E04300] disabled:opacity-40 cursor-pointer"
          >
            {submitting
              ? "Placing Order..."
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
          Securely verified · your cart is locked until you confirm
        </p>
      </div>
    </div>
  );
}

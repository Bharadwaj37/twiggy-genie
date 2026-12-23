import { useState } from "react";
import { ChevronDown, Truck } from "lucide-react";

/**
 * Customer-facing explanation of how delivery charges work in every city/state.
 * Collapsed state still shows the key numbers; expand for the full breakdown.
 */
export function DeliveryChargesInfo({
  defaultOpen = false,
  className = "",
}: {
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={`rounded-[16px] border border-line bg-surface/85 ${className}`}
      data-testid="delivery-charges-info"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
          <Truck className="h-3.5 w-3.5 shrink-0 text-saffron" />
          Delivery charges — how it works
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-ink-soft transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {!open && (
        <p className="-mt-0.5 px-3 pb-2 text-[10.5px] leading-relaxed text-ink-soft">
          Same city: ₹29 per restaurant, <strong>FREE at ₹500+</strong> per
          restaurant · Other state: <strong>₹1.5/km (min ₹99)</strong> + taste
          &amp; hotness warning
        </p>
      )}

      {open && (
        <ul className="space-y-1.5 border-t border-line px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft">
          <li>
            <strong className="text-ink">Same city / state:</strong>{" "}
            <strong>₹29</strong> delivery per restaurant.{" "}
            <strong className="text-basil">FREE</strong> when that
            restaurant&apos;s items total <strong>₹500 or more</strong>.
          </li>
          <li>
            <strong className="text-ink">
              Different state (interstate):
            </strong>{" "}
            distance-based <strong>₹1.5 per km</strong> (minimum{" "}
            <strong>₹99</strong>) per restaurant, calculated on the road
            distance from the restaurant to your delivery address. The ₹500
            free-delivery rule does not apply, and{" "}
            <strong>food taste and hotness will be reduced</strong> in transit
            — you must confirm <strong>&ldquo;I proceed&rdquo;</strong>.
          </li>
          <li>
            <strong className="text-ink">
              Multiple restaurants in one cart:
            </strong>{" "}
            delivery is calculated separately for each restaurant and added
            together. The ₹500 free-delivery waiver applies per restaurant, not
            to the whole cart.
          </li>
          <li>
            <strong className="text-ink">GST:</strong> 5% on the food
            subtotal.
          </li>
        </ul>
      )}
    </div>
  );
}

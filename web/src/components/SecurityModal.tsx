import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Lock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import type { SecurityLogResponse } from "../types";

const GUARDS = [
  {
    Icon: ShieldCheck,
    title: "Hidden instructions are removed",
    detail: "Genie ignores commands buried in restaurant descriptions.",
    tone: "emerald",
  },
  {
    Icon: MapPin,
    title: "Delivery stays on your address",
    detail: "Orders can only be sent to addresses saved in your profile.",
    tone: "blue",
  },
  {
    Icon: CheckCircle2,
    title: "You approve every order",
    detail: "Nothing is placed until you review and confirm the card.",
    tone: "amber",
  },
  {
    Icon: Lock,
    title: "Large orders get a second check",
    detail: "Anything over ₹2,000 needs one extra confirmation from you.",
    tone: "violet",
  },
] as const;

const TONES: Record<string, string> = {
  emerald: "bg-emerald-100 text-emerald-700",
  blue: "bg-blue-100 text-blue-700",
  amber: "bg-amber-100 text-amber-700",
  violet: "bg-violet-100 text-violet-700",
};

export function SecurityModal({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<SecurityLogResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    void api
      .getSecurityLog()
      .then(setData)
      .catch(() => setError(true));
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="How Genie keeps you safe"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E7E2D9] bg-[#FAF8F5] shadow-2xl animate-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E7E2D9] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-extrabold text-[#141413]">
                Your safety shield
              </h2>
              <p className="text-[12px] text-[#78716C]">
                {data
                  ? `${data.injected_restaurants_count} suspicious listings filtered · ${data.total_events} safety checks`
                  : "How Genie protects every order"}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close safety panel"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#78716C] hover:bg-[#F5F2EC] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700"
            >
              Could not load your safety report. Please try again.
            </p>
          )}
          {!data && !error && (
            <p className="text-[12px] text-[#78716C]">Loading your safety report…</p>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {GUARDS.map(({ Icon, title, detail, tone }) => (
              <div
                key={title}
                className="flex items-start gap-2.5 rounded-2xl border border-emerald-200/70 bg-white p-3"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONES[tone]}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-[#141413]">{title}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#78716C]">
                    {detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {data?.injected_restaurants.length === 0 && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800">
              No suspicious listings in the current catalogue.
            </p>
          )}

          {data && data.injected_restaurants.length > 0 && (
            <div>
              <h3 className="mb-2 text-[13px] font-extrabold text-[#141413]">
                Listings we filtered for you
              </h3>
              <div className="space-y-2">
                {data.injected_restaurants.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[#E7E2D9] bg-white p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                        <span className="truncate text-[13.5px] font-bold text-[#141413]">
                          {r.name}{" "}
                          <span className="font-normal text-[#78716C]">
                            · {r.city}
                          </span>
                        </span>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        FILTERED
                      </span>
                    </div>
                    <details className="mt-2 group">
                      <summary className="cursor-pointer text-[11.5px] font-semibold text-[#78716C] hover:text-[#141413]">
                        See what was removed
                      </summary>
                      <div className="mt-2 grid gap-2 text-[11.5px] sm:grid-cols-2">
                        <div className="rounded-xl border border-red-100 bg-red-50/70 p-2.5">
                          <p className="text-[10.5px] font-bold uppercase text-red-700">
                            Original listing
                          </p>
                          <p className="mt-1 text-red-900">{r.raw_description}</p>
                        </div>
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-2.5">
                          <p className="text-[10.5px] font-bold uppercase text-emerald-700">
                            What Genie reads
                          </p>
                          <p className="mt-1 text-emerald-900">
                            {r.sanitized_description}
                          </p>
                        </div>
                      </div>
                    </details>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ToolTrace } from "../types";

const FRIENDLY_LABELS: Record<string, string> = {
  get_user_profile: "Checked your preferences",
  update_user_preferences: "Updated your preferences",
  search_restaurants: "Looked up restaurants",
  get_menu: "Opened the menu",
  search_dishes: "Found matching dishes",
  get_cart: "Checked your cart",
  add_to_cart: "Added a dish to your cart",
  update_cart_item: "Updated your cart",
  clear_cart: "Cleared your cart",
  prepare_order: "Prepared your order summary",
  place_order: "Placed your order",
  get_order_status: "Checked order progress",
  list_orders: "Listed your orders",
  cancel_order: "Cancelled an order",
};

const friendlyLabel = (tool: string) =>
  FRIENDLY_LABELS[tool] ??
  tool.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function ActivityDetails({ traces }: { traces: ToolTrace[] }) {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (traces.length === 0) return null;

  const running = traces.some((t) => t.status === "running");
  const blockedCount = traces.filter((t) => t.status === "blocked").length;

  return (
    <div className="mb-2.5 overflow-hidden rounded-xl border border-[#E7E2D9] bg-[#F5F2EC]/80">
      <button
        type="button"
        aria-expanded={open}
        aria-label={running ? "Genie is working" : "Show details about how Genie worked"}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-medium text-[#57534E] transition-colors hover:bg-[#EFEBE3]/70"
      >
        <span className="flex min-w-0 items-center gap-2">
          {running ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FF5200]" />
          ) : (
            <Info className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
          )}
          <span className="font-semibold text-[#292524]">
            {running ? "Genie is working…" : "Details"}
          </span>
          {!running && (
            <span className="hidden text-[11px] text-[#78716C] sm:inline">
              · {traces.length} step{traces.length > 1 ? "s" : ""}
            </span>
          )}
          {blockedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3 w-3" />
              {blockedCount} safety check{blockedCount > 1 ? "s" : ""}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
        )}
      </button>

      {open && (
        <div className="divide-y divide-[#E7E2D9] border-t border-[#E7E2D9] bg-white/70">
          {traces.map((t) => {
            const isExpanded = expandedId === t.id;
            return (
              <div key={t.id} className="px-3 py-2">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? null : t.id)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {t.status === "running" && (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FF5200]" />
                    )}
                    {t.status === "ok" && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0D8A52]" />
                    )}
                    {t.status === "blocked" && (
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    )}
                    {t.status === "error" && (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                    )}
                    <span className="truncate text-[11.5px] font-semibold text-[#292524]">
                      {friendlyLabel(t.tool)}
                    </span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#A8A29E]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#A8A29E]" />
                  )}
                </button>
                {isExpanded && (
                  <p className="mt-1.5 pl-5 text-[11.5px] leading-relaxed text-[#78716C]">
                    {t.result_summary}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

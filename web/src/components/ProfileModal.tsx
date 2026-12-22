import { useState } from "react";
import { LogOut, MailCheck, MapPin, ShieldCheck, User, X } from "lucide-react";
import { api } from "../lib/api";
import type { Allergen, City, Diet, UserProfile } from "../types";

const ALL_DIETS: Array<{ value: Diet; label: string; desc: string }> = [
  { value: "veg", label: "Vegetarian", desc: "Blocks egg & non-veg" },
  { value: "jain", label: "Jain", desc: "Strictly jain_friendly veg only" },
  { value: "egg", label: "Eggetarian", desc: "Veg & egg, blocks meat" },
  { value: "nonveg", label: "Non-Veg", desc: "All protein types allowed" },
];

const ALL_ALLERGENS: Allergen[] = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

const CITIES: City[] = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

export function ProfileModal({
  activeProfile,
  emailVerified,
  provider,
  onSaveProfile,
  onSignOut,
  onClose,
}: {
  activeProfile: UserProfile;
  emailVerified: boolean;
  provider: "password" | "google";
  onSaveProfile: (patch: {
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget: number | null;
    active_address_id: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}) {
  const [diet, setDiet] = useState<Diet>(activeProfile.diet);
  const [allergens, setAllergens] = useState<Allergen[]>(activeProfile.allergens);
  const [city, setCity] = useState<City>(activeProfile.city);
  const [budget, setBudget] = useState<string>(
    activeProfile.budget ? String(activeProfile.budget) : ""
  );
  const [addressId, setAddressId] = useState(activeProfile.active_address_id);
  const [saving, setSaving] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const toggleAllergen = (a: Allergen) => {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveProfile({
        diet,
        allergens,
        city,
        budget: budget.trim() ? Number(budget) : null,
        active_address_id: addressId,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const resendVerification = async () => {
    try {
      const res = await api.resendVerification();
      setVerifyNotice(
        res.dev_verification_link
          ? `Local dev link: ${res.dev_verification_link}`
          : "Verification email sent — please check your inbox."
      );
    } catch (err) {
      setVerifyNotice(err instanceof Error ? err.message : "Could not send email");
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
        aria-label="Your account and safety settings"
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#E7E2D9] bg-[#FAF8F5] shadow-2xl animate-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E7E2D9] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF5EE] text-[#FF5200]">
              <User className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[16px] font-extrabold text-[#141413]">
                Your account &amp; safety settings
              </h2>
              <p className="text-[12px] text-[#78716C]">
                {activeProfile.name} · {activeProfile.email} · {provider === "google" ? "Google" : "Email"} sign-in
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close profile panel"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#78716C] hover:bg-[#F5F2EC] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {provider === "password" && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold ${
                emailVerified
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <MailCheck className="h-4 w-4" />
                {emailVerified ? "Email verified" : "Please verify your email address"}
              </span>
              {!emailVerified && (
                <button
                  type="button"
                  onClick={() => void resendVerification()}
                  className="font-bold text-[#FF5200] hover:underline cursor-pointer"
                >
                  Resend link
                </button>
              )}
              {verifyNotice && (
                <span className="w-full break-all text-[11px] font-normal">{verifyNotice}</span>
              )}
            </div>
          )}

          {/* Diet selector */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
              Dietary Preference
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ALL_DIETS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDiet(d.value)}
                  className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    diet === d.value
                      ? "border-[#0D8A52] bg-emerald-50"
                      : "border-[#E7E2D9] bg-white hover:border-emerald-300"
                  }`}
                >
                  <p className="text-[13px] font-bold text-[#141413]">{d.label}</p>
                  <p className="text-[11px] text-[#78716C]">{d.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Allergen guards */}
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0D8A52]" />
              Hard-Blocked Allergens
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {ALL_ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold capitalize transition-colors cursor-pointer ${
                      active
                        ? "border-red-500 bg-red-50 text-red-700"
                        : "border-[#E7E2D9] bg-white text-[#57534E] hover:border-red-300"
                    }`}
                  >
                    {active ? `No ${a.replace("_", " ")}` : a.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* City & Budget */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value as City)}
                className="mt-1.5 w-full rounded-xl border border-[#E7E2D9] bg-white px-3 py-2 text-[13px] font-semibold outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                Target Budget (₹)
              </label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="e.g. 350"
                className="mt-1.5 w-full rounded-xl border border-[#E7E2D9] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#FF5200]"
              />
            </div>
          </div>

          {/* Saved Address */}
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
              <MapPin className="h-3.5 w-3.5 text-[#FF5200]" />
              Saved Delivery Address
            </label>
            <div className="mt-2 space-y-1.5">
              {activeProfile.addresses
                .filter((a) => a.city === city)
                .map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => setAddressId(addr.id)}
                    className={`w-full rounded-xl border px-3 py-2 text-left text-[12.5px] cursor-pointer ${
                      addressId === addr.id
                        ? "border-[#FF5200] bg-[#FFF5EE]"
                        : "border-[#E7E2D9] bg-white"
                    }`}
                  >
                    <span className="font-bold text-[#141413]">
                      {addr.label} · {addr.area}
                    </span>
                    <p className="text-[11.5px] text-[#78716C]">{addr.line1}</p>
                  </button>
                ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#E7E2D9] bg-white px-5 py-3">
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-bold text-[#78716C] hover:bg-red-50 hover:text-red-700 cursor-pointer"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E7E2D9] px-4 py-2 text-[13px] font-semibold text-[#57534E] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="rounded-xl bg-[#FF5200] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#E04300] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Please wait..." : "Save Guards"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

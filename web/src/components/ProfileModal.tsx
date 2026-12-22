import { useState } from "react";
import { MapPin, ShieldCheck, User, UserPlus, X } from "lucide-react";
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
  users,
  activeProfile,
  onSwitchUser,
  onSaveProfile,
  onCreateAccount,
  onClose,
}: {
  users: UserProfile[];
  activeProfile: UserProfile;
  onSwitchUser: (userId: string) => void;
  onSaveProfile: (patch: {
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget: number | null;
    active_address_id: string;
  }) => Promise<void>;
  onCreateAccount: (payload: {
    name: string;
    email?: string;
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget: number | null;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"settings" | "create">("settings");
  const [diet, setDiet] = useState<Diet>(activeProfile.diet);
  const [allergens, setAllergens] = useState<Allergen[]>(activeProfile.allergens);
  const [city, setCity] = useState<City>(activeProfile.city);
  const [budget, setBudget] = useState<string>(
    activeProfile.budget ? String(activeProfile.budget) : ""
  );
  const [addressId, setAddressId] = useState(activeProfile.active_address_id);
  const [saving, setSaving] = useState(false);

  // New account state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newDiet, setNewDiet] = useState<Diet>("veg");
  const [newAllergens, setNewAllergens] = useState<Allergen[]>([]);
  const [newCity, setNewCity] = useState<City>("Bengaluru");
  const [newBudget, setNewBudget] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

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

  const handleCreate = async () => {
    if (newName.trim().length < 2) {
      setCreateError("Please enter your name (at least 2 characters).");
      return;
    }
    setCreateError(null);
    setSaving(true);
    try {
      await onCreateAccount({
        name: newName.trim(),
        email: newEmail.trim() || undefined,
        diet: newDiet,
        allergens: newAllergens,
        city: newCity,
        budget: newBudget.trim() ? Number(newBudget) : null,
      });
      onClose();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setSaving(false);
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
        aria-label="Profile and dietary safety guards"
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
                Your profile & safety settings
              </h2>
              <p className="text-[12px] text-[#78716C]">
                Applied to every search and order, here and in your assistant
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

        <div className="flex border-b border-[#E7E2D9] bg-[#FAF8F5] px-5 pt-2.5 gap-2">
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 px-2 text-[12.5px] font-bold transition-colors cursor-pointer ${
              tab === "settings"
                ? "border-[#FF5200] text-[#141413]"
                : "border-transparent text-[#78716C] hover:text-[#141413]"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Profile &amp; Guards
          </button>
          <button
            type="button"
            onClick={() => setTab("create")}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 px-2 text-[12.5px] font-bold transition-colors cursor-pointer ${
              tab === "create"
                ? "border-[#FF5200] text-[#141413]"
                : "border-transparent text-[#78716C] hover:text-[#141413]"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5 text-[#FF5200]" />
            Create Account
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === "create" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                    Your Name *
                  </label>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Bharadwaj"
                    className="mt-1.5 w-full rounded-xl border border-[#E7E2D9] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#FF5200]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-xl border border-[#E7E2D9] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#FF5200]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                  Dietary Preference
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {ALL_DIETS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => setNewDiet(d.value)}
                      className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        newDiet === d.value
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

              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D8A52]" />
                  Allergens to Block
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ALL_ALLERGENS.map((a) => {
                    const active = newAllergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() =>
                          setNewAllergens((prev) =>
                            prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
                          )
                        }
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
                    City
                  </label>
                  <select
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value as City)}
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
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    placeholder="e.g. 350"
                    className="mt-1.5 w-full rounded-xl border border-[#E7E2D9] bg-white px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#FF5200]"
                  />
                </div>
              </div>

              {createError && (
                <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[12px] font-semibold text-red-700">
                  {createError}
                </p>
              )}
            </div>
          ) : (
            <>
          {/* Switch user */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#78716C]">
              Switch Account
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {users.map((u) => {
                const selected = u.id === activeProfile.id;
                const handleCreate = async () => {
    if (newName.trim().length < 2) {
      setCreateError("Please enter your name (at least 2 characters).");
      return;
    }
    setCreateError(null);
    setSaving(true);
    try {
      await onCreateAccount({
        name: newName.trim(),
        email: newEmail.trim() || undefined,
        diet: newDiet,
        allergens: newAllergens,
        city: newCity,
        budget: newBudget.trim() ? Number(newBudget) : null,
      });
      onClose();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setSaving(false);
    }
  };

  return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      onSwitchUser(u.id);
                      onClose();
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      selected
                        ? "border-[#FF5200] bg-[#FFF5EE]"
                        : "border-[#E7E2D9] bg-white hover:border-[#FF5200]/40"
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#141413] text-[11px] font-bold text-white">
                      {u.avatar_initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-bold text-[#141413]">
                        {u.name}
                      </p>
                      <p className="truncate text-[10.5px] text-[#78716C]">
                        {u.diet.toUpperCase()} · {u.city}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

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
                const handleCreate = async () => {
    if (newName.trim().length < 2) {
      setCreateError("Please enter your name (at least 2 characters).");
      return;
    }
    setCreateError(null);
    setSaving(true);
    try {
      await onCreateAccount({
        name: newName.trim(),
        email: newEmail.trim() || undefined,
        diet: newDiet,
        allergens: newAllergens,
        city: newCity,
        budget: newBudget.trim() ? Number(newBudget) : null,
      });
      onClose();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setSaving(false);
    }
  };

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
              Saved Delivery Address (Locked Against Prompt Injection)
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
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E7E2D9] bg-white px-5 py-3">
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
            onClick={tab === "create" ? handleCreate : handleSave}
            className="rounded-xl bg-[#FF5200] px-5 py-2 text-[13px] font-bold text-white hover:bg-[#E04300] disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? "Please wait..."
              : tab === "create"
              ? "Create & Sign In"
              : "Save Guards"}
          </button>
        </div>
      </div>
    </div>
  );
}

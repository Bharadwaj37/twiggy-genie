import { useEffect, useState } from "react";
import {
  Bot,
  Flame,
  Leaf,
  LogIn,
  MapPin,
  Moon,
  Store,
  Sun,
  UserCheck,
} from "lucide-react";
import type { City, Diet, UserProfile } from "../types";

const CITIES: City[] = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

function useTheme() {
  const [dark, setDark] = useState(() => {
    if (typeof document === "undefined") return false;
    const stored = localStorage.getItem("twiggy_theme");
    if (stored) return stored === "dark";
    return document.documentElement.classList.contains("dark");
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("twiggy_theme", dark ? "dark" : "light");
  }, [dark]);

  return { dark, toggle: () => setDark((v) => !v) };
}

export function Header({
  profile,
  signedIn,
  onCityChange,
  onDietChange,
  onOpenProfile,
  onOpenAuth,
  onOpenConnect,
  onOpenCatalogue,
}: {
  profile: UserProfile | null;
  signedIn: boolean;
  onCityChange: (city: City) => void;
  onDietChange: (diet: Diet) => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onOpenConnect: () => void;
  onOpenCatalogue: () => void;
}) {
  const { dark, toggle } = useTheme();

  return (
    <header className="app-header sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b px-3 py-2.5 backdrop-blur-xl sm:gap-3 sm:px-5">
      {/* Brand */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#FF7A2F] via-saffron to-[#C93A00] text-white shadow-[0_6px_18px_-6px_rgba(255,90,31,0.8)]">
          <Flame className="h-4.5 w-4.5 fill-white/90" />
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-turmeric ring-2 ring-surface" />
        </div>
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-[17px] font-semibold tracking-tight text-ink">
              Twiggy <span className="italic text-saffron">Genie</span>
            </span>
            <span className="hidden rounded-full bg-saffron/10 px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-[0.14em] text-saffron sm:inline">
              Express
            </span>
          </div>
          <p className="hidden text-[10.5px] text-ink-soft md:block">
            Freshly cooked · delivered with care
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Location */}
        <div className="hidden items-center gap-1 rounded-full border border-line bg-surface/80 px-2.5 py-1.5 text-[12px] shadow-sm sm:flex">
          <MapPin className="h-3.5 w-3.5 text-saffron" />
          <select
            value={profile?.city ?? "Bengaluru"}
            onChange={(e) => onCityChange(e.target.value as City)}
            className="cursor-pointer bg-transparent font-semibold text-ink outline-none"
            aria-label="Select city"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Eating preference (veg / non-veg / egg / jain) */}
        <label className="hidden items-center gap-1 rounded-full border border-line bg-surface/80 px-2.5 py-1.5 text-[11.5px] shadow-sm sm:flex">
          <Leaf className="h-3.5 w-3.5 text-basil" />
          <select
            value={profile?.diet ?? "veg"}
            onChange={(e) => onDietChange(e.target.value as Diet)}
            className="cursor-pointer bg-transparent font-semibold text-ink outline-none"
            aria-label="Eating preference"
          >
            <option value="veg">Veg</option>
            <option value="nonveg">Non-veg</option>
            <option value="egg">Egg</option>
            <option value="jain">Jain</option>
          </select>
        </label>

        {/* Catalogue */}
        <button
          type="button"
          onClick={onOpenCatalogue}
          className="press hidden items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-[12px] font-bold text-ink transition-colors hover:border-saffron/50 hover:text-saffron sm:inline-flex cursor-pointer"
        >
          <Store className="h-3.5 w-3.5 text-saffron" />
          Catalogue
        </button>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggle}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          title={dark ? "Light mode" : "Dark mode"}
          className="press flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface/80 text-ink-soft transition-colors hover:text-saffron cursor-pointer"
        >
          {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        {/* Assistant connection */}
        <button
          type="button"
          onClick={onOpenConnect}
          aria-label="Use Genie in OpenCode, ChatGPT or Claude"
          title="Use Genie in OpenCode, ChatGPT or Claude"
          className="press hidden items-center gap-1.5 rounded-full bg-ink px-2.5 py-1.5 text-[11.5px] font-semibold text-canvas shadow-sm transition-colors hover:bg-saffron sm:inline-flex sm:px-3 cursor-pointer"
        >
          <Bot className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Connect</span>
        </button>

        {/* Account */}
        {signedIn && profile ? (
          <button
            type="button"
            onClick={onOpenProfile}
            className="press inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 py-1 pl-1 pr-1.5 text-[12px] shadow-sm transition-colors hover:border-saffron/50 sm:pr-2.5 cursor-pointer"
            title={`${profile.name} — Account and safety settings`}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#FF8A3D] to-[#D93800] text-[10px] font-extrabold text-white">
              {profile.avatar_initials}
            </span>
            <span className="hidden max-w-[110px] truncate font-bold text-ink md:inline">
              {profile.name}
            </span>
            <span className="hidden items-center gap-1 font-semibold text-ink xl:flex">
              <UserCheck className="h-3 w-3 text-basil" />
              {profile.diet.toUpperCase()}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="press inline-flex items-center gap-1.5 rounded-full bg-saffron px-3 py-1.5 text-[11.5px] font-bold text-white shadow-[0_6px_16px_-6px_rgba(255,90,31,0.9)] transition-colors hover:bg-saffron-deep cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign in</span>
          </button>
        )}
      </div>

      {/* Mobile second row: city + catalogue, so every laptop option exists on phones too */}
      <div className="no-scrollbar order-last flex w-full items-center gap-1.5 overflow-x-auto pt-0.5 sm:hidden">
        <label className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface/80 px-2.5 py-1.5 text-[11.5px] shadow-sm">
          <MapPin className="h-3.5 w-3.5 text-saffron" />
          <select
            value={profile?.city ?? "Bengaluru"}
            onChange={(e) => onCityChange(e.target.value as City)}
            className="max-w-[92px] cursor-pointer truncate bg-transparent font-semibold text-ink outline-none"
            aria-label="Select city"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface/80 px-2.5 py-1.5 text-[11.5px] shadow-sm">
          <Leaf className="h-3.5 w-3.5 text-basil" />
          <select
            value={profile?.diet ?? "veg"}
            onChange={(e) => onDietChange(e.target.value as Diet)}
            className="cursor-pointer bg-transparent font-semibold text-ink outline-none"
            aria-label="Eating preference"
          >
            <option value="veg">Veg</option>
            <option value="nonveg">Non-veg</option>
            <option value="egg">Egg</option>
            <option value="jain">Jain</option>
          </select>
        </label>
        <button
          type="button"
          onClick={onOpenCatalogue}
          className="press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:border-saffron/50 hover:text-saffron cursor-pointer"
        >
          <Store className="h-3.5 w-3.5 text-saffron" />
          Catalogue
        </button>
        <button
          type="button"
          onClick={onOpenConnect}
          className="press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:border-saffron/50 hover:text-saffron cursor-pointer"
        >
          <Bot className="h-3.5 w-3.5 text-saffron" />
          Connect
        </button>
      </div>
    </header>
  );
}

import { Bot, Flame, LogIn, MapPin, Store, UserCheck } from "lucide-react";
import type { City, UserProfile } from "../types";

const CITIES: City[] = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
];

export function Header({
  profile,
  signedIn,
  onCityChange,
  onOpenProfile,
  onOpenAuth,
  onOpenConnect,
  onOpenCatalogue,
}: {
  profile: UserProfile | null;
  signedIn: boolean;
  onCityChange: (city: City) => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onOpenConnect: () => void;
  onOpenCatalogue: () => void;
}) {
  return (
    <header className="app-header sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#EDE4D8] px-4 py-2.5 backdrop-blur-md">
      {/* Brand */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF7A2F] via-[#FF5200] to-[#D93800] text-white shadow-[0_4px_14px_rgba(255,82,0,0.34)]">
          <Flame className="h-4.5 w-4.5 fill-white/90" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[15.5px] font-extrabold tracking-tight text-[#141413]">
              Twiggy <span className="text-[#FF5200]">Genie</span>
            </span>
            <span className="hidden sm:inline-flex items-center rounded-full bg-gradient-to-r from-[#FF5200] to-[#F59E0B] px-2 py-0.5 text-[9.5px] font-extrabold tracking-wide text-white shadow-xs">
              EXPRESS
            </span>
          </div>
          <p className="hidden md:block text-[11px] text-[#78716C] -mt-0.5">
            Freshly cooked food · Delivered fast
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* City switcher */}
        <div className="hidden sm:flex items-center gap-1 rounded-xl border border-[#EDE4D8] bg-white/90 px-2.5 py-1.5 text-[12.5px] shadow-sm">
          <MapPin className="h-3.5 w-3.5 text-[#FF5200]" />
          <select
            value={profile?.city ?? "Bengaluru"}
            onChange={(e) => onCityChange(e.target.value as City)}
            className="bg-transparent font-semibold text-[#141413] outline-none cursor-pointer"
            aria-label="Select city"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Catalogue button */}
        <button
          type="button"
          onClick={onOpenCatalogue}
          className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50 px-3 py-1.5 text-[12.5px] font-bold text-[#B83200] hover:from-amber-100 hover:to-orange-100 transition-colors cursor-pointer"
        >
          <Store className="h-3.5 w-3.5 text-[#FF5200]" />
          Catalogue
        </button>

        {/* Assistant connection */}
        <button
          type="button"
          onClick={onOpenConnect}
          aria-label="Use Genie in OpenCode, ChatGPT or Claude"
          title="Use Genie in OpenCode, ChatGPT or Claude"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#141413] to-[#3A3632] px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm transition-all hover:from-[#FF5200] hover:to-[#E04300] cursor-pointer"
        >
          <Bot className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Connect an assistant</span>
        </button>

        {/* Account / Sign in */}
        {signedIn && profile ? (
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center gap-2 rounded-xl border border-[#EDE4D8] bg-white/90 pl-1.5 pr-2.5 py-1 text-[12px] shadow-sm hover:border-[#FF5200]/50 transition-colors cursor-pointer"
            title={`${profile.name} — Account and safety settings`}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#FF8A3D] to-[#E04300] text-[10.5px] font-extrabold text-white">
              {profile.avatar_initials}
            </span>
            <span className="hidden md:inline max-w-[120px] truncate font-bold text-[#141413]">
              {profile.name}
            </span>
            <span className="hidden xl:flex items-center gap-1 font-semibold text-[#141413]">
              <UserCheck className="h-3 w-3 text-[#0D8A52]" />
              {profile.diet.toUpperCase()}
              {profile.allergens.length > 0 && (
                <span className="text-[10.5px] font-normal text-[#8B7F72]">
                  · no {profile.allergens.slice(0, 2).join(", ")}
                </span>
              )}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF7A2F] to-[#FF5200] px-3 py-1.5 text-[12px] font-bold text-white shadow-[0_4px_12px_rgba(255,82,0,0.28)] transition-all hover:from-[#FF5200] hover:to-[#D93800] cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign in</span>
          </button>
        )}
      </div>
    </header>
  );
}

import { useEffect, useState } from "react";

export function CurtainIntro() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 2100);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[100] flex overflow-hidden"
      aria-hidden="true"
    >
      {/* Left & Right Theatrical Curtains */}
      <div className="curtain-left relative h-full w-1/2 bg-gradient-to-br from-[#130E0D] via-[#261611] to-[#3E160B] border-r border-amber-400/20 shadow-[20px_0_60px_rgba(0,0,0,0.65)]">
        <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#FF5200]/15 to-transparent" />
      </div>
      <div className="curtain-right relative h-full w-1/2 bg-gradient-to-bl from-[#130E0D] via-[#261611] to-[#3E160B] border-l border-amber-400/20 shadow-[-20px_0_60px_rgba(0,0,0,0.65)]">
        <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#FF5200]/15 to-transparent" />
      </div>

      {/* Center 3D Food Aroma & Heat Logo */}
      <div className="curtain-logo absolute inset-0 flex flex-col items-center justify-center">
        <div className="relative flex h-40 w-40 items-center justify-center rounded-[36px] border border-white/25 bg-gradient-to-br from-white/20 via-white/5 to-transparent shadow-[0_28px_70px_rgba(255,82,0,0.5)] backdrop-blur-md">
          <div className="pointer-events-none absolute -inset-3 rounded-[42px] bg-gradient-to-tr from-[#FF5200]/25 via-amber-400/15 to-transparent blur-xl" />
          <svg
            viewBox="0 0 120 120"
            className="relative h-32 w-32 drop-shadow-[0_10px_22px_rgba(255,82,0,0.55)]"
          >
            <defs>
              <linearGradient id="introPlatter" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFB067" />
                <stop offset="50%" stopColor="#FF5200" />
                <stop offset="100%" stopColor="#B83200" />
              </linearGradient>
              <linearGradient id="introSteam" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#FFE5C8" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Rising Aroma / Steam Waves */}
            <path
              d="M38 48 C31 37, 45 26, 38 14"
              fill="none"
              stroke="url(#introSteam)"
              strokeWidth="3.8"
              strokeLinecap="round"
              className="steam-wisp steam-wisp-1"
            />
            <path
              d="M60 44 C53 31, 67 20, 60 8"
              fill="none"
              stroke="url(#introSteam)"
              strokeWidth="4.4"
              strokeLinecap="round"
              className="steam-wisp steam-wisp-2"
            />
            <path
              d="M82 48 C75 37, 89 26, 82 14"
              fill="none"
              stroke="url(#introSteam)"
              strokeWidth="3.8"
              strokeLinecap="round"
              className="steam-wisp steam-wisp-3"
            />

            {/* 3D Cloche / Hot Dish */}
            <path d="M22 72 C22 50, 98 50, 98 72 Z" fill="url(#introPlatter)" />
            <ellipse cx="60" cy="73" rx="42" ry="7.5" fill="#FF7A2F" />
            <path
              d="M16 78 C16 91, 104 91, 104 78 L98 74 C98 83, 22 83, 22 74 Z"
              fill="#FFF2E6"
            />
            <circle cx="60" cy="50" r="5.5" fill="#FFE0B5" />
            {/* Heat Flame Mark */}
            <path
              d="M60 57 C65 62, 67 67, 63.5 70.5 C61.5 72.5, 58.5 72.5, 56.5 70.5 C53 67, 55 62, 60 57 Z"
              fill="#FFF7ED"
              opacity="0.96"
            />
          </svg>
        </div>
        <span className="mt-5 text-[28px] font-extrabold tracking-tight text-white drop-shadow">
          Twiggy <span className="text-[#FF7A2F]">Genie</span>
        </span>
      </div>
    </div>
  );
}

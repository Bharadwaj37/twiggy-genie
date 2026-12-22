import { useEffect, useState } from "react";

export function CurtainIntro() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 1850);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[100] flex overflow-hidden"
      aria-hidden="true"
    >
      {/* Left & Right Curtains */}
      <div className="curtain-left h-full w-1/2 bg-gradient-to-br from-[#161211] via-[#261915] to-[#3A170E] border-r border-white/10 shadow-2xl" />
      <div className="curtain-right h-full w-1/2 bg-gradient-to-bl from-[#161211] via-[#261915] to-[#3A170E] border-l border-white/10 shadow-2xl" />

      {/* Center 3D Aroma & Heat Logo */}
      <div className="curtain-logo absolute inset-0 flex flex-col items-center justify-center">
        <div className="flex h-36 w-36 items-center justify-center rounded-[32px] border border-white/20 bg-gradient-to-br from-white/15 via-white/5 to-transparent shadow-[0_24px_60px_rgba(255,82,0,0.42)] backdrop-blur-md">
          <svg
            viewBox="0 0 120 120"
            className="h-28 w-28 drop-shadow-[0_8px_18px_rgba(255,82,0,0.5)]"
          >
            <defs>
              <linearGradient id="introPlatter" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FF9A4D" />
                <stop offset="55%" stopColor="#FF5200" />
                <stop offset="100%" stopColor="#C23B00" />
              </linearGradient>
              <linearGradient id="introSteam" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#FFE5C8" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>

            <path
              d="M40 48 C34 38, 46 28, 40 16"
              fill="none"
              stroke="url(#introSteam)"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="steam-wisp steam-wisp-1"
            />
            <path
              d="M60 44 C54 32, 66 22, 60 10"
              fill="none"
              stroke="url(#introSteam)"
              strokeWidth="4"
              strokeLinecap="round"
              className="steam-wisp steam-wisp-2"
            />
            <path
              d="M80 48 C74 38, 86 28, 80 16"
              fill="none"
              stroke="url(#introSteam)"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="steam-wisp steam-wisp-3"
            />

            <path d="M24 72 C24 52, 96 52, 96 72 Z" fill="url(#introPlatter)" />
            <ellipse cx="60" cy="73" rx="40" ry="7" fill="#FF7A2F" />
            <path
              d="M18 78 C18 90, 102 90, 102 78 L96 74 C96 82, 24 82, 24 74 Z"
              fill="#FFF2E6"
            />
            <circle cx="60" cy="52" r="5" fill="#FFE0B5" />
            <path
              d="M60 58 C64 63, 66 67, 63 70 C61 72, 59 72, 57 70 C54 67, 56 63, 60 58 Z"
              fill="#FFF7ED"
              opacity="0.95"
            />
          </svg>
        </div>
        <span className="mt-4 text-[24px] font-extrabold tracking-tight text-white">
          Twiggy <span className="text-[#FF6A1A]">Genie</span>
        </span>
      </div>
    </div>
  );
}

import { useState, type ReactNode } from "react";

/**
 * Photo with a warm gradient fallback, so a slow or missing image never leaves
 * a cold gray hole in the layout.
 */
export function FoodImage({
  src,
  alt,
  className = "",
  imgClassName = "",
  emoji = "🍽️",
  priority = false,
  children,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  emoji?: string;
  priority?: boolean;
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  // Callers may position the photo themselves (e.g. absolute hero backdrop);
  // don't force `relative` on top of their utility.
  const positionClass = /\b(?:absolute|fixed|sticky)\b/.test(className) ? "" : "relative";

  return (
    <div
      className={`${positionClass} overflow-hidden bg-[radial-gradient(120%_120%_at_20%_0%,#3a1d10_0%,#7a2e0c_55%,#c2410c_100%)] ${className}`}
    >
      {failed ? (
        <div className="flex h-full w-full items-center justify-center text-4xl opacity-80">
          <span aria-hidden="true">{emoji}</span>
          <span className="sr-only">{alt}</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      )}
      {children}
    </div>
  );
}

/**
 * Centralized environment configuration.
 *
 * Keeping these reads in one place avoids subtly different fallbacks between
 * the health probe, the REST API and the Genie agent.
 */

export type LlmMode = "gemini" | "openai" | "deterministic-safe-agent";

export function getLlmMode(): LlmMode {
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  return "deterministic-safe-agent";
}

export function getLlmModeLabel(): string {
  switch (getLlmMode()) {
    case "gemini":
      return `gemini (${process.env.GEMINI_MODEL || "gemini-2.5-flash"})`;
    case "openai":
      return `openai (${process.env.OPENAI_MODEL || "gpt-4o-mini"})`;
    default:
      return "deterministic-safe-agent";
  }
}

/** Comma-separated allowlist from CORS_ORIGIN. `null` means "use safe defaults". */
export function getAllowedOrigins(): string[] | null {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) return null;
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function getPublicBaseUrl(): string {
  return (
    process.env.PUBLIC_BASE_URL?.replace(/\/+$/, "") ||
    `http://localhost:${process.env.PORT || 3000}`
  );
}

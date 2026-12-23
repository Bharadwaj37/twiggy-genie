import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { api, type AuthConfig, type AuthMeResponse } from "../lib/api";
import type { Allergen, City, Diet } from "../types";

const DIETS: Array<{ value: Diet; label: string; desc: string }> = [
  { value: "veg", label: "Vegetarian", desc: "No meat or egg" },
  { value: "jain", label: "Jain", desc: "No root vegetables" },
  { value: "egg", label: "Eggetarian", desc: "Veg & egg" },
  { value: "nonveg", label: "Non-Veg", desc: "Everything" },
];
const ALLERGENS: Allergen[] = [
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_DOMAIN_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmal.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "outlok.com": "outlook.com",
  "hotmial.com": "hotmail.com",
  "redifmail.com": "rediffmail.com",
};

function validateEmail(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Please enter your email address.";
  if (!EMAIL_RE.test(value)) {
    return "Please enter a valid email address (for example, name@gmail.com). Check for typos, spaces or a missing @.";
  }
  const [local, domain] = value.toLowerCase().split("@");
  const fixed = EMAIL_DOMAIN_TYPOS[domain];
  if (fixed) {
    return `That email address looks misspelled. Did you mean ${local}@${fixed}?`;
  }
  return null;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 4.75c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.46 14.97.5 12 .5A11 11 0 0 0 2.18 7.05l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z" />
    </svg>
  );
}

type View = "signin" | "signup" | "forgot" | "reset" | "verify";

export function AuthScreen({
  authConfig,
  onSignedIn,
  onCancel,
}: {
  authConfig: AuthConfig;
  onSignedIn: (me: AuthMeResponse) => void;
  onCancel?: () => void;
}) {
  const params = new URLSearchParams(window.location.search);
  const resetToken = params.get("reset") ?? "";
  const verifyToken = params.get("verify") ?? "";
  const verifiedFlag = params.get("verified");
  const authError = params.get("auth_error");

  const [view, setView] = useState<View>(
    resetToken
      ? "reset"
      : verifyToken
      ? "verify"
      : "signin"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [city, setCity] = useState<City>("Bengaluru");
  const [budget, setBudget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    authError === "cancelled"
      ? "Google sign-in was cancelled. You can try again anytime."
      : authError
      ? "Google sign-in could not be completed. Please try again."
      : verifiedFlag === "0"
      ? "That verification link has expired or was already used."
      : null
  );
  const [notice, setNotice] = useState<string | null>(
    verifiedFlag === "1" ? "Email verified! You're all set." : null
  );
  const [devLink, setDevLink] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!verifyToken) return;
    let cancelled = false;
    setBusy(true);
    void api
      .verifyEmail(verifyToken)
      .then(() => {
        if (!cancelled) {
          setNotice("Email verified! You're all set.");
          setView("signin");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not verify email.");
          setView("signin");
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [verifyToken]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setDevLink(null);
    setPreviewUrl(null);

    if (view !== "reset" && view !== "verify") {
      const emailError = validateEmail(email);
      if (emailError) {
        setError(emailError);
        return;
      }
    }
    if (view === "signup" && name.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (view === "signin" && !password) {
      setError("Please enter your password.");
      return;
    }
    if ((view === "signup" || view === "reset") && password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setBusy(true);
    try {
      if (view === "signin") {
        const me = await api.login({ email: email.trim(), password });
        onSignedIn(me);
      } else if (view === "signup") {
        const me = await api.register({
          name: name.trim(),
          email: email.trim(),
          password,
          diet,
          allergens,
          city,
          budget: budget.trim() ? Number(budget) : null,
        });
        onSignedIn(me);
        if (me.dev_verification_link) {
          setNotice(
            "Account created! Local dev mode: click the verification link below to verify your email."
          );
          setDevLink(me.dev_verification_link);
        }
      } else if (view === "forgot") {
        const res = await api.forgotPassword(email.trim());
        setNotice(res.message);
        if (res.dev_reset_link) setDevLink(res.dev_reset_link);
        if (res.preview_url) setPreviewUrl(res.preview_url);
      } else if (view === "reset") {
        const res = await api.resetPassword(resetToken, password);
        setNotice(res.message);
        setPassword("");
        setView("signin");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const toggleAllergen = (a: Allergen) =>
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );

  return (
    <div className="auth-page flex min-h-screen w-full">
      {/* Colorful brand side */}
      <div className="auth-hero relative hidden w-[46%] flex-col justify-between overflow-hidden p-10 text-white lg:flex">
        <div className="relative z-10 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface/20 backdrop-blur-sm">
            <Flame className="h-5 w-5 fill-white" />
          </div>
          <span className="text-[20px] font-extrabold tracking-tight">
            Twiggy <span className="text-amber-200">Genie</span>
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/20 px-3 py-1 text-[11.5px] font-bold backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" /> Freshly cooked · Allergy-safe
          </span>
          <h1 className="text-[40px] font-extrabold leading-[1.1] tracking-tight">
            Good food, <br />
            <span className="text-amber-200">made safe for you.</span>
          </h1>
          <p className="text-[15px] leading-relaxed text-white/85">
            Your personal food assistant across 120 kitchens and 3,000 dishes.
            Genie remembers your diet and allergens, checks every dish, and
            always asks before placing an order.
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            {[
              "Personal diet guards",
              "Live kitchen ETAs",
              "Allergen filtering",
              "Confirm before ordering",
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 rounded-2xl bg-surface/15 px-3 py-2.5 text-[12px] font-semibold backdrop-blur-sm"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-200" />
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-[12px] text-white/70">
          <UtensilsCrossed className="h-4 w-4" /> Bengaluru · Mumbai · Delhi ·
          Hyderabad · Chennai · Pune
        </div>
      </div>

      {/* Auth form side */}
      <div className="auth-form-bg flex flex-1 items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-[430px] rounded-3xl border border-line bg-surface/95 p-6 shadow-[0_20px_60px_rgba(255,82,0,0.10)] sm:p-8">
          <div className="mb-5 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF7A2F] to-[#D93800] text-white">
              <Flame className="h-4.5 w-4.5 fill-white" />
            </div>
            <span className="text-[17px] font-extrabold text-ink">
              Twiggy <span className="text-saffron">Genie</span>
            </span>
          </div>

          {view !== "forgot" && view !== "reset" && view !== "verify" && (
            <div className="mb-5 flex gap-1 rounded-2xl bg-surface-2 p-1">
              <button
                type="button"
                onClick={() => {
                  setView("signin");
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-xl py-2 text-[13px] font-bold transition-all cursor-pointer ${
                  view === "signin"
                    ? "bg-surface text-ink shadow-sm"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setView("signup");
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-xl py-2 text-[13px] font-bold transition-all cursor-pointer ${
                  view === "signup"
                    ? "bg-surface text-ink shadow-sm"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                Create account
              </button>
            </div>
          )}

          <div className="mb-5">
            <h2 className="text-[22px] font-extrabold tracking-tight text-ink">
              {view === "signin"
                ? "Welcome back"
                : view === "signup"
                ? "Create your account"
                : view === "forgot"
                ? "Reset your password"
                : view === "reset"
                ? "Choose a new password"
                : "Verifying your email"}
            </h2>
            <p className="mt-1 text-[12.5px] text-ink-soft">
              {view === "signin"
                ? "Sign in to your saved diet, allergens and orders."
                : view === "signup"
                ? "Set your food preferences once — Genie applies them everywhere."
                : view === "forgot"
                ? "Enter your email and we'll send you a one-time reset link."
                : view === "reset"
                ? "Your new password must be at least 8 characters."
                : "Checking your verification link…"}
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12.5px] font-semibold text-red-700"
            >
              {error}
            </p>
          )}
          {notice && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[12.5px] font-semibold text-emerald-800">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
              </span>
              {devLink && (
                <a
                  href={devLink}
                  className="mt-2 inline-block rounded-lg bg-saffron px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-saffron-deep"
                >
                  {view === "forgot" ? "Open reset link" : "Verify my email"}
                </a>
              )}
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 ml-2 inline-block rounded-lg bg-ink px-3 py-1.5 text-[11.5px] font-bold text-canvas hover:opacity-90"
                >
                  Open sent email
                </a>
              )}
            </div>
          )}

          {authConfig.google_enabled && (view === "signin" || view === "signup") && (
            <>
              <a
                href="/api/auth/google"
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-[13px] font-bold text-ink shadow-xs transition-colors hover:bg-surface-2"
              >
                <GoogleMark />
                Continue with Google
              </a>
              <div className="my-4 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                <span className="h-px flex-1 bg-line" /> or with email{" "}
                <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          {(view === "signin" ||
            view === "signup" ||
            view === "forgot" ||
            view === "reset") && (
            <form onSubmit={submit} noValidate className="space-y-3.5">
              {view === "signup" && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                    Full name
                  </label>
                  <input
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Priya Nair"
                    className="mt-1 w-full rounded-xl border border-line px-3 py-2.5 text-[13px] font-semibold bg-surface text-ink placeholder:text-ink-faint outline-none focus:border-saffron"
                  />
                </div>
              )}

              {view !== "reset" && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                    Email address
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-line py-2.5 pl-9 pr-3 text-[13px] font-semibold bg-surface text-ink placeholder:text-ink-faint outline-none focus:border-saffron"
                    />
                  </div>
                </div>
              )}

              {view !== "forgot" && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                    Password
                  </label>
                  <div className="relative mt-1">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                    <input
                      required
                      minLength={view === "signin" ? 1 : 8}
                      type="password"
                      autoComplete={
                        view === "signin" ? "current-password" : "new-password"
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={view === "signin" ? "Your password" : "At least 8 characters"}
                      className="w-full rounded-xl border border-line py-2.5 pl-9 pr-3 text-[13px] font-semibold bg-surface text-ink placeholder:text-ink-faint outline-none focus:border-saffron"
                    />
                  </div>
                  {view === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setView("forgot");
                        setError(null);
                        setNotice(null);
                      }}
                      className="mt-1.5 text-[11.5px] font-semibold text-saffron hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
              )}

              {view === "signup" && (
                <>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                      Dietary preference
                    </label>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {DIETS.map((d) => (
                        <button
                          key={d.value}
                          type="button"
                          onClick={() => setDiet(d.value)}
                          className={`rounded-xl border px-2.5 py-2 text-left cursor-pointer ${
                            diet === d.value
                              ? "border-basil bg-basil/10"
                              : "border-line bg-surface hover:border-basil/40"
                          }`}
                        >
                          <span className="block text-[12px] font-bold text-ink">
                            {d.label}
                          </span>
                          <span className="block text-[10px] text-ink-soft">{d.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                      <ShieldCheck className="h-3.5 w-3.5 text-basil" /> Allergens to block
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {ALLERGENS.map((a) => {
                        const active = allergens.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            onClick={() => toggleAllergen(a)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                              active
                                ? "border-red-500/60 bg-red-500/10 text-red-500"
                                : "border-line bg-surface text-ink-soft"
                            }`}
                          >
                            {active ? `No ${a.replace("_", " ")}` : a.replace("_", " ")}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                        City
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value as City)}
                        className="mt-1 w-full rounded-xl border border-line bg-surface px-2.5 py-2.5 text-[13px] font-semibold text-ink outline-none focus:border-saffron"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">
                        Budget (₹, optional)
                      </label>
                      <input
                        type="number"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        placeholder="e.g. 350"
                        className="mt-1 w-full rounded-xl border border-line px-2.5 py-2.5 text-[13px] font-semibold bg-surface text-ink placeholder:text-ink-faint outline-none focus:border-saffron"
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 w-full rounded-xl bg-gradient-to-r from-[#FF7A2F] to-[#FF5200] py-3 text-[13.5px] font-extrabold text-white shadow-[0_6px_18px_rgba(255,82,0,0.28)] transition-all hover:from-[#FF5200] hover:to-[#D93800] disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? "Please wait…"
                  : view === "signin"
                  ? "Sign in to Genie"
                  : view === "signup"
                  ? "Create account & sign in"
                  : view === "forgot"
                  ? "Send reset link"
                  : "Update password"}
              </button>

              {(view === "forgot" || view === "reset") && (
                <button
                  type="button"
                  onClick={() => {
                    setView("signin");
                    setError(null);
                    setNotice(null);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 py-1 text-[12px] font-semibold text-ink-soft hover:text-ink cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
                </button>
              )}
            </form>
          )}

          {view === "verify" && (
            <p className="text-[13px] text-ink-soft">
              {busy ? "One moment…" : "You can sign in now."}
            </p>
          )}

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="mt-3 w-full rounded-xl border border-line bg-surface-2 py-2.5 text-[12.5px] font-bold text-ink-soft hover:bg-surface-3 cursor-pointer"
            >
              Continue as guest (nothing is saved)
            </button>
          )}

          <p className="mt-5 border-t border-line pt-4 text-center text-[11px] leading-relaxed text-ink-faint">
            Sign-in is optional — guests browse freely with nothing saved.
            Signed-in accounts save your diet, cart and orders securely. Genie
            never places an order without your explicit confirmation.
          </p>
        </div>
      </div>
    </div>
  );
}

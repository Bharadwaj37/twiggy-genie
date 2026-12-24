/**
 * Real account authentication: email + password (scrypt), HTTP-only sessions,
 * one-time email verification / password reset links, and Google OAuth 2.0.
 */
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import nodemailer from "nodemailer";
import { getAuthDb, initializeAuth, type AccountRecord } from "./db.js";
import { generateMcpToken } from "./security.js";
import { store } from "./store.js";
import type { Allergen, City, Diet, UserProfile } from "./types.js";

export const SESSION_COOKIE = "twiggy_session";
export const OAUTH_STATE_COOKIE = "twiggy_oauth_state";
export const GUEST_ID_HEADER = "x-guest-id";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthedRequest extends Request {
  sessionUserId?: string;
  /** Set by the MCP route (Bearer auth) so state is persisted before the response ends. */
  persistUserId?: string;
}

export function requireSessionAuth(): boolean {
  return process.env.AUTH_REQUIRE_SESSION === "true";
}

export function getPublicOrigin(req?: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  if (req) return `${req.protocol}://${req.get("host")}`;
  return "http://localhost:3000";
}

function isSecure(req: Request): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    req.secure ||
    getPublicOrigin().startsWith("https://")
  );
}

export function setSessionCookie(req: Request, res: Response, sessionId: string): void {
  res.cookie(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure(req),
    path: "/",
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure(req),
    path: "/",
  });
}

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise<Buffer>((resolve, reject) =>
    crypto.scrypt(password, salt, 64, (err, key) =>
      err ? reject(err) : resolve(key)
    )
  );
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, salt, hex] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = await new Promise<Buffer>((resolve, reject) =>
    crypto.scrypt(password, salt, expected.length, (err, key) =>
      err ? reject(err) : resolve(key)
    )
  );
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export async function createSession(userId: string): Promise<string> {
  const id = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await getAuthDb().createSession({ id, account_id: userId, expires_at: expiresAt });
  return id;
}

export async function revokeSession(req: Request): Promise<void> {
  const sid = parseCookies(req)[SESSION_COOKIE];
  if (sid) await getAuthDb().deleteSession(sid);
}

/** Async middleware: resolves the signed-in HTTP-only session cookie once per request. */
export async function attachSession(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // On serverless cold starts there is no "listen after hydrate" boot step,
    // so make sure Postgres accounts are loaded before resolving the session.
    await ensureHydrated();
    const sid = parseCookies(req)[SESSION_COOKIE];
    if (sid) {
      const session = await getAuthDb().getSession(sid);
      if (session && store.getUser(session.account_id)) {
        req.sessionUserId = session.account_id;
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function getBearerToken(req: Request): string | undefined {
  const headerToken = req.headers["x-twiggy-token"];
  const auth = req.headers.authorization;
  const raw =
    (typeof headerToken === "string" ? headerToken : undefined) ??
    (typeof auth === "string" ? auth : undefined);
  return raw ? raw.replace(/^Bearer\s+/i, "").trim() : undefined;
}

/** Browser-tab guest id: strictly in-memory, never written to Postgres or disk. */
export function getGuestId(req: Request): string | null {
  const raw =
    typeof req.headers[GUEST_ID_HEADER] === "string"
      ? req.headers[GUEST_ID_HEADER]
      : typeof req.query.guest_id === "string"
      ? req.query.guest_id
      : "";
  return /^guest_[A-Za-z0-9_-]{4,64}$/.test(raw) ? raw : null;
}

/**
 * Returns the user for a request. Session cookie wins, then MCP bearer token,
 * then the ephemeral browser-tab guest profile. `x-user-id` / `user_id` remain
 * available only in non-strict local/test mode for the seeded demo and eval suite.
 */
export function resolveRequestUser(
  req: AuthedRequest,
  fallbackUserId?: string
): UserProfile {
  if (req.sessionUserId) {
    const found = store.getUser(req.sessionUserId);
    if (found) return found;
  }
  const token = getBearerToken(req);
  if (token) {
    const found = store.getUserByToken(token);
    if (found) return found;
  }
  const guestId = getGuestId(req);
  if (guestId) {
    const existing = store.getUser(guestId);
    return (
      existing ??
      store.ensureEphemeralUser({
        id: guestId,
        name: "Guest",
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: null,
      })
    );
  }
  if (!requireSessionAuth()) {
    const candidate =
      fallbackUserId ??
      (typeof req.headers["x-user-id"] === "string"
        ? req.headers["x-user-id"]
        : undefined);
    const found = candidate ? store.getUser(candidate) : undefined;
    if (found) return found;
    return store.getUser("u_aarav")!;
  }
  return store.getUser("u_aarav")!;
}

/** Hydrate persisted accounts into the in-memory commerce store on boot. */
export async function hydrateAccounts(): Promise<void> {
  await initializeAuth();
  const db = getAuthDb();
  for (const account of await db.loadAccounts()) {
    const state = await db.loadState(account.id);
    store.hydrateAccount(account.profile, state);
  }
}

let hydratePromise: Promise<void> | null = null;
export function ensureHydrated(): Promise<void> {
  if (!hydratePromise) hydratePromise = hydrateAccounts();
  return hydratePromise;
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : name.trim().slice(0, 2).toUpperCase();
}

function makeAccountId(name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 14) || "user";
  return `u_${slug}_${crypto.randomBytes(3).toString("hex")}`;
}

function buildProfile(input: {
  id: string;
  name: string;
  email: string;
  diet: Diet;
  allergens: Allergen[];
  city: City;
  budget: number | null;
}): UserProfile {
  const addr = store.getDefaultAddressForCity(input.city);
  return {
    id: input.id,
    name: input.name,
    email: input.email,
    avatar_initials: makeInitials(input.name),
    diet: input.diet,
    allergens: Array.from(new Set(input.allergens)),
    city: input.city,
    budget: input.budget,
    active_address_id: addr.id,
    addresses: [...store.getAllCityAddresses(input.city)],
    mcp_token: generateMcpToken(input.id),
  };
}

export async function registerPasswordAccount(input: {
  name: string;
  email: string;
  password: string;
  diet: Diet;
  allergens: Allergen[];
  city: City;
  budget?: number | null;
}): Promise<AccountRecord> {
  await ensureHydrated();
  const email = input.email.trim().toLowerCase();
  const existing = await getAuthDb().getAccountByEmail(email);
  if (existing) throw new Error("An account with this email already exists. Try signing in.");

  const now = new Date().toISOString();
  const account: AccountRecord = {
    id: makeAccountId(input.name),
    email,
    name: input.name.trim(),
    password_hash: await hashPassword(input.password),
    google_sub: null,
    email_verified: false,
    provider: "password",
    profile: buildProfile({
      id: "",
      name: input.name.trim(),
      email,
      diet: input.diet,
      allergens: input.allergens,
      city: input.city,
      budget: input.budget ?? null,
    }),
    mcp_token: "",
    created_at: now,
    updated_at: now,
  };
  account.profile.id = account.id;
  account.mcp_token = account.profile.mcp_token;
  await getAuthDb().upsertAccount(account);
  store.hydrateAccount(account.profile);
  return account;
}

export async function authenticatePassword(
  email: string,
  password: string
): Promise<AccountRecord | null> {
  await ensureHydrated();
  const account = await getAuthDb().getAccountByEmail(email.trim().toLowerCase());
  if (!account || !(await verifyPassword(password, account.password_hash))) return null;
  if (!store.getUser(account.id)) store.hydrateAccount(account.profile);
  return account;
}

/** Keep DB account profile in sync after PATCH /api/profile or MCP token rotation. */
export async function syncAccountProfile(userId: string): Promise<void> {
  const user = store.getUser(userId);
  if (!user) return;
  const account = await getAuthDb().getAccountById(userId);
  if (!account) return;
  account.profile = { ...user };
  account.name = user.name;
  account.mcp_token = user.mcp_token;
  account.updated_at = new Date().toISOString();
  await getAuthDb().upsertAccount(account);
}

const persistQueue = new Map<string, Promise<void>>();

/**
 * Persist cart + orders for a real account, serialized per user. Returns a
 * promise so serverless handlers can await the write before the response ends
 * (Vercel may freeze the function as soon as the response is sent).
 */
export function persistStateNow(userId: string | undefined): Promise<void> {
  if (!userId) return Promise.resolve();
  const previous = persistQueue.get(userId) ?? Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      try {
        const account = await getAuthDb().getAccountById(userId);
        if (!account) return;
        await getAuthDb().saveState(userId, {
          cart: store.getOrCreateCart(userId),
          orders: store.getOrdersForUser(userId),
        });
      } catch (err) {
        console.warn("Could not persist user state:", err instanceof Error ? err.message : err);
      }
    });
  persistQueue.set(userId, next);
  return next;
}

/** Fire-and-forget variant used by the local/Docker server's finish hook. */
export function persistStateAfterMutation(userId: string | undefined): void {
  void persistStateNow(userId);
}

export function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function issueEmailToken(
  accountId: string,
  kind: "verify_email" | "reset_password",
  ttlMinutes: number
): Promise<string> {
  const raw = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
  await getAuthDb().saveAuthToken(hashToken(raw), accountId, kind, expiresAt);
  return raw;
}

export async function consumeEmailToken(
  raw: string,
  kind: "verify_email" | "reset_password"
): Promise<AccountRecord | null> {
  if (!raw) return null;
  const accountId = await getAuthDb().consumeAuthToken(hashToken(raw), kind);
  if (!accountId) return null;
  return getAuthDb().getAccountById(accountId);
}

export type EmailProvider = "gmail" | "smtp" | "resend";

export interface EmailResult {
  ok: boolean;
  provider: EmailProvider | null;
  error?: string;
  /** Set when the mail was delivered to a local preview mailbox instead of a real inbox. */
  preview_url?: string;
}

/** Which real email transport is configured (Gmail SMTP first, then generic SMTP, then Resend). */
export function getEmailProvider(): EmailProvider | null {
  if (process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()) return "gmail";
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return "smtp";
  }
  if (process.env.RESEND_API_KEY?.trim()) return "resend";
  return null;
}

export function emailDeliveryConfigured(): boolean {
  return getEmailProvider() !== null;
}

function smtpFrom(provider: EmailProvider): string {
  const configured = process.env.EMAIL_FROM?.trim();
  if (configured) return configured;
  if (provider === "gmail") return `Twiggy Genie <${process.env.GMAIL_USER!.trim()}>`;
  if (provider === "smtp") return `Twiggy Genie <${process.env.SMTP_USER!.trim()}>`;
  return "Twiggy Genie <onboarding@resend.dev>";
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function sendEmail(to: string, subject: string, html: string): Promise<EmailResult> {
  const provider = getEmailProvider();
  if (!provider) {
    const error =
      "Email delivery is not configured. Set GMAIL_USER + GMAIL_APP_PASSWORD (Gmail app password) or RESEND_API_KEY on the server.";
    console.warn(`Email not sent to ${to}: ${error}`);
    return { ok: false, provider: null, error };
  }

  if (provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = smtpFrom(provider);
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to, subject, html }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        let detail = body.slice(0, 200);
        try {
          const parsed = JSON.parse(body) as { message?: string };
          if (parsed?.message) detail = parsed.message;
        } catch {
          // keep raw text preview
        }
        const error = `Resend rejected the email (${res.status}): ${detail || "unknown error"}`;
        console.warn(error);
        return { ok: false, provider, error };
      }
      return { ok: true, provider };
    } catch (err) {
      const error = `Resend request failed: ${errorMessage(err)}`;
      console.warn(error);
      return { ok: false, provider, error };
    }
  }

  const transport =
    provider === "gmail"
      ? (() => {
          // Explicit host/port instead of `service: "gmail"`: many hosts block
          // port 465, while 587 with STARTTLS is usually allowed. Override with
          // GMAIL_SMTP_PORT=465 if your environment prefers implicit TLS.
          const port = Number(process.env.GMAIL_SMTP_PORT || 587);
          return nodemailer.createTransport({
            host: "smtp.gmail.com",
            port,
            secure: port === 465,
            requireTLS: port !== 465,
            auth: {
              user: process.env.GMAIL_USER!.trim(),
              pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s+/g, ""),
            },
            connectionTimeout: 15_000,
            greetingTimeout: 15_000,
            socketTimeout: 20_000,
          });
        })()
      : nodemailer.createTransport({
          host: process.env.SMTP_HOST!.trim(),
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === "true" || process.env.SMTP_PORT === "465",
          auth: {
            user: process.env.SMTP_USER!.trim(),
            pass: process.env.SMTP_PASS!,
          },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
        });

  try {
    await transport.sendMail({ from: smtpFrom(provider), to, subject, html });
    return { ok: true, provider };
  } catch (err) {
    const error = `${provider === "gmail" ? "Gmail" : "SMTP"} could not send the email: ${errorMessage(err)}`;
    console.warn(error);
    return { ok: false, provider, error };
  }
}

/**
 * Local development only: delivers the email to an Ethereal test mailbox and
 * returns a URL where it can be read. Nothing is delivered to a real inbox.
 * Enabled with EMAIL_PREVIEW=true and never used in production.
 */
export async function sendPreviewEmail(
  to: string,
  subject: string,
  html: string
): Promise<EmailResult> {
  try {
    const account = await nodemailer.createTestAccount();
    const transport = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    const info = await transport.sendMail({
      from: `Twiggy Genie <${account.user}>`,
      to,
      subject,
      html,
    });
    const previewUrl = nodemailer.getTestMessageUrl(info);
    return {
      ok: true,
      provider: null,
      preview_url: typeof previewUrl === "string" ? previewUrl : undefined,
    };
  } catch (err) {
    return { ok: false, provider: null, error: errorMessage(err) };
  }
}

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

/** Suggests the corrected address for common Gmail/Yahoo/Outlook domain typos. */
export function suggestEmailFix(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const fixed = EMAIL_DOMAIN_TYPOS[domain];
  return fixed ? `${local}@${fixed}` : null;
}

export function verificationLink(token: string, origin: string): string {
  return `${origin}/?verify=${encodeURIComponent(token)}`;
}

export function resetLink(token: string, origin: string): string {
  return `${origin}/?reset=${encodeURIComponent(token)}`;
}

// ---------------------------------------------------------------------------
// Google OAuth 2.0 (Authorization Code Flow)
// ---------------------------------------------------------------------------

export function googleOAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

function oauthStateCookie(res: Response, state: string, req: Request): void {
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure(req),
    path: "/",
    maxAge: 10 * 60 * 1000,
  });
}

export function buildGoogleAuthUrl(req: Request, res: Response): string | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || !googleOAuthEnabled()) return null;
  const state = crypto.randomBytes(24).toString("base64url");
  oauthStateCookie(res, state, req);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${getPublicOrigin(req)}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function verifyOAuthState(req: Request, returnedState: string): boolean {
  const expected = parseCookies(req)[OAUTH_STATE_COOKIE];
  if (!expected || !returnedState) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(returnedState);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function clearOAuthStateCookie(req: Request, res: Response): void {
  res.clearCookie(OAUTH_STATE_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure(req),
    path: "/",
  });
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export async function exchangeGoogleCode(code: string, req: Request): Promise<GoogleIdentity> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Google sign-in is not configured.");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${getPublicOrigin(req)}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const tokenData = (await tokenRes.json()) as {
    id_token?: string;
    error_description?: string;
  };
  if (!tokenRes.ok || !tokenData.id_token) {
    throw new Error(tokenData.error_description || "Could not complete Google sign-in.");
  }

  const infoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`
  );
  const info = (await infoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: string;
    name?: string;
    aud?: string;
    iss?: string;
  };
  if (
    !infoRes.ok ||
    !info.sub ||
    !info.email ||
    info.aud !== clientId ||
    !["accounts.google.com", "https://accounts.google.com"].includes(info.iss ?? "")
  ) {
    throw new Error("Google identity could not be verified.");
  }
  return {
    sub: info.sub,
    email: info.email.toLowerCase(),
    emailVerified: info.email_verified === "true",
    name: (info.name || info.email.split("@")[0]).slice(0, 50),
  };
}

export async function findOrCreateGoogleAccount(
  identity: GoogleIdentity
): Promise<AccountRecord> {
  await ensureHydrated();
  const db = getAuthDb();
  let account = await db.getAccountByGoogleSub(identity.sub);
  if (!account && identity.emailVerified) {
    // Link to an existing email/password account with the same verified email.
    account = await db.getAccountByEmail(identity.email);
    if (account) {
      account.google_sub = identity.sub;
      account.email_verified = true;
      await db.upsertAccount(account);
    }
  }
  if (!account) {
    if (!identity.emailVerified) {
      throw new Error("Please use a Google account with a verified email address.");
    }
    const now = new Date().toISOString();
    account = {
      id: makeAccountId(identity.name),
      email: identity.email,
      name: identity.name,
      password_hash: null,
      google_sub: identity.sub,
      email_verified: true,
      provider: "google",
      profile: buildProfile({
        id: "",
        name: identity.name,
        email: identity.email,
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: null,
      }),
      mcp_token: "",
      created_at: now,
      updated_at: now,
    };
    account.profile.id = account.id;
    account.mcp_token = account.profile.mcp_token;
    await db.upsertAccount(account);
  }
  if (!store.getUser(account.id)) store.hydrateAccount(account.profile);
  return account;
}

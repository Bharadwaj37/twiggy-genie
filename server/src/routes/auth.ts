import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  authenticatePassword,
  clearOAuthStateCookie,
  clearSessionCookie,
  consumeEmailToken,
  createSession,
  exchangeGoogleCode,
  findOrCreateGoogleAccount,
  getPublicOrigin,
  googleOAuthEnabled,
  buildGoogleAuthUrl,
  hashPassword,
  issueEmailToken,
  registerPasswordAccount,
  resetLink,
  revokeSession,
  sendEmail,
  setSessionCookie,
  verificationLink,
  verifyOAuthState,
  type AuthedRequest,
} from "../lib/auth.js";
import { getAuthDb } from "../lib/db.js";
import { store } from "../lib/store.js";
import type { UserProfile } from "../lib/types.js";

const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;
const ALLERGENS = [
  "gluten",
  "dairy",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;
const DIETS = ["veg", "jain", "egg", "nonveg"] as const;

const registerSchema = z.object({
  name: z.string().trim().min(2).max(50),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  diet: z.enum(DIETS).default("veg"),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  city: z.enum(CITIES).default("Bengaluru"),
  budget: z.number().positive().nullable().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(128),
});

const forgotCooldown = new Map<string, number>();

function publicProfile(user: UserProfile) {
  const { mcp_token: _hidden, ...safe } = user;
  return {
    profile: safe,
    active_address: store.getActiveAddress(user),
    mcp_token_preview: `${user.mcp_token.slice(0, 12)}...${user.mcp_token.slice(-4)}`,
  };
}

function emailTemplate(title: string, body: string, link?: string, cta?: string) {
  return `<!doctype html><html><body style="margin:0;padding:32px;background:#FAF8F5;font-family:Segoe UI,Arial,sans-serif;color:#141413">
    <div style="max-width:480px;margin:auto;background:#fff;border:1px solid #EDE4D8;border-radius:20px;padding:28px">
      <h1 style="margin:0 0 8px;font-size:22px;color:#FF5200">Twiggy Genie</h1>
      <h2 style="margin:0 0 12px;font-size:18px">${title}</h2>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#57534E">${body}</p>
      ${
        link
          ? `<a href="${link}" style="display:inline-block;background:#FF5200;color:#fff;text-decoration:none;font-weight:700;border-radius:12px;padding:12px 20px;font-size:14px">${cta ?? "Continue"}</a>`
          : ""
      }
      <p style="margin:22px 0 0;font-size:12px;color:#8B7F72">If you did not request this, you can safely ignore this email.</p>
    </div></body></html>`;
}

function emailFeatureEnabled(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function createAuthRouter(): Router {
  const router = Router();

  router.get("/config", (_req: Request, res: Response) => {
    res.json({
      google_enabled: googleOAuthEnabled(),
      email_enabled: emailFeatureEnabled(),
    });
  });

  router.get("/me", async (req: AuthedRequest, res: Response) => {
    try {
      if (!req.sessionUserId) {
        res.status(401).json({
          error: "Please sign in to continue.",
          auth_config: {
            google_enabled: googleOAuthEnabled(),
            email_enabled: emailFeatureEnabled(),
          },
        });
        return;
      }
      const account = await getAuthDb().getAccountById(req.sessionUserId);
      const user = store.getUser(req.sessionUserId);
      if (!account || !user) {
        clearSessionCookie(req, res);
        res.status(401).json({ error: "Session expired. Please sign in again." });
        return;
      }
      res.json({
        ...publicProfile(user),
        email_verified: account.email_verified,
        provider: account.provider,
        auth_config: {
          google_enabled: googleOAuthEnabled(),
          email_enabled: emailFeatureEnabled(),
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Auth error" });
    }
  });

  router.post("/register", async (req: Request, res: Response) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please enter a valid name, email and a password of at least 8 characters.",
        });
        return;
      }
      const account = await registerPasswordAccount(parsed.data);
      const user = store.getUser(account.id)!;
      const sessionId = await createSession(account.id);
      setSessionCookie(req, res, sessionId);

      let devVerificationLink: string | undefined;
      const token = await issueEmailToken(account.id, "verify_email", 60 * 24);
      const link = verificationLink(token, getPublicOrigin(req));
      const sent = await sendEmail(
        account.email,
        "Verify your Twiggy Genie email",
        emailTemplate(
          "Welcome to Twiggy Genie!",
          "Confirm your email address to keep your account and dietary safety settings secure.",
          link,
          "Verify my email"
        )
      );
      if (!sent && process.env.NODE_ENV !== "production") {
        devVerificationLink = link;
      }

      res.status(201).json({
        ok: true,
        ...publicProfile(user),
        token: user.mcp_token,
        email_verified: false,
        dev_verification_link: devVerificationLink,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Could not create account",
      });
    }
  });

  router.post("/login", async (req: Request, res: Response) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Enter your email and password." });
        return;
      }
      const account = await authenticatePassword(parsed.data.email, parsed.data.password);
      if (!account) {
        res.status(401).json({ error: "Incorrect email or password." });
        return;
      }
      const user = store.getUser(account.id)!;
      const sessionId = await createSession(account.id);
      setSessionCookie(req, res, sessionId);
      res.json({
        ok: true,
        ...publicProfile(user),
        token: user.mcp_token,
        email_verified: account.email_verified,
        provider: account.provider,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Sign in failed" });
    }
  });

  router.post("/logout", async (req: AuthedRequest, res: Response) => {
    await revokeSession(req);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post("/forgot-password", async (req: Request, res: Response) => {
    try {
      const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      const email = parsed.data.email.toLowerCase();
      const lastSent = forgotCooldown.get(email) ?? 0;
      if (Date.now() - lastSent < 60_000) {
        res.json({
          ok: true,
          message: "If an account exists for that email, a reset link is on its way.",
        });
        return;
      }
      forgotCooldown.set(email, Date.now());

      let devResetLink: string | undefined;
      const account = await getAuthDb().getAccountByEmail(email);
      if (account) {
        const token = await issueEmailToken(account.id, "reset_password", 20);
        const link = resetLink(token, getPublicOrigin(req));
        const sent = await sendEmail(
          email,
          "Reset your Twiggy Genie password",
          emailTemplate(
            "Reset your password",
            "Use the button below to choose a new password. This link expires in 20 minutes.",
            link,
            "Choose a new password"
          )
        );
        if (!sent && process.env.NODE_ENV !== "production") devResetLink = link;
      }
      res.json({
        ok: true,
        message: "If an account exists for that email, a reset link is on its way.",
        dev_reset_link: devResetLink,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Could not send email" });
    }
  });

  router.post("/reset-password", async (req: Request, res: Response) => {
    try {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid link or password must be at least 8 characters." });
        return;
      }
      const account = await consumeEmailToken(parsed.data.token, "reset_password");
      if (!account) {
        res.status(400).json({ error: "This reset link has expired or was already used." });
        return;
      }
      account.password_hash = await hashPassword(parsed.data.password);
      account.updated_at = new Date().toISOString();
      await getAuthDb().upsertAccount(account);
      await getAuthDb().deleteAccountSessions(account.id);
      res.json({ ok: true, message: "Password updated. Please sign in." });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Could not reset password" });
    }
  });

  router.post("/verify-email", async (req: Request, res: Response) => {
    try {
      const parsed = z.object({ token: z.string().min(10) }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid verification link." });
        return;
      }
      const account = await consumeEmailToken(parsed.data.token, "verify_email");
      if (!account) {
        res.status(400).json({ error: "This verification link has expired or was already used." });
        return;
      }
      account.email_verified = true;
      account.updated_at = new Date().toISOString();
      await getAuthDb().upsertAccount(account);
      res.json({ ok: true, email_verified: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Could not verify email" });
    }
  });

  router.get("/verify-email", async (req: Request, res: Response) => {
    const token = typeof req.query.token === "string" ? req.query.token : "";
    const account = await consumeEmailToken(token, "verify_email");
    if (account) {
      account.email_verified = true;
      account.updated_at = new Date().toISOString();
      await getAuthDb().upsertAccount(account);
    }
    res.redirect(`${getPublicOrigin(req)}/?verified=${account ? "1" : "0"}`);
  });

  router.post("/resend-verification", async (req: AuthedRequest, res: Response) => {
    if (!req.sessionUserId) {
      res.status(401).json({ error: "Please sign in first." });
      return;
    }
    const account = await getAuthDb().getAccountById(req.sessionUserId);
    if (!account || account.email_verified) {
      res.status(400).json({ error: "Email is already verified or account not found." });
      return;
    }
    const token = await issueEmailToken(account.id, "verify_email", 60 * 24);
    const link = verificationLink(token, getPublicOrigin(req));
    const sent = await sendEmail(
      account.email,
      "Verify your Twiggy Genie email",
      emailTemplate(
        "Verify your email",
        "Confirm your email address to keep your account secure.",
        link,
        "Verify my email"
      )
    );
    res.json({
      ok: true,
      ...(sent || process.env.NODE_ENV === "production" ? {} : { dev_verification_link: link }),
    });
  });

  // Google OAuth 2.0
  router.get("/google", (req: Request, res: Response) => {
    const url = buildGoogleAuthUrl(req, res);
    if (!url) {
      res.redirect(`${getPublicOrigin(req)}/?auth_error=google_not_configured`);
      return;
    }
    res.redirect(url);
  });

  router.get("/google/callback", async (req: Request, res: Response) => {
    const origin = getPublicOrigin(req);
    try {
      const queryError = typeof req.query.error === "string" ? req.query.error : null;
      if (queryError) {
        clearOAuthStateCookie(req, res);
        res.redirect(`${origin}/?auth_error=cancelled`);
        return;
      }
      const code = typeof req.query.code === "string" ? req.query.code : "";
      const state = typeof req.query.state === "string" ? req.query.state : "";
      if (!code || !verifyOAuthState(req, state)) {
        clearOAuthStateCookie(req, res);
        res.redirect(`${origin}/?auth_error=invalid_state`);
        return;
      }
      clearOAuthStateCookie(req, res);
      const identity = await exchangeGoogleCode(code, req);
      const account = await findOrCreateGoogleAccount(identity);
      const sessionId = await createSession(account.id);
      setSessionCookie(req, res, sessionId);
      res.redirect(`${origin}/?signed_in=1`);
    } catch (err) {
      console.warn("Google OAuth callback failed:", err instanceof Error ? err.message : err);
      res.redirect(`${origin}/?auth_error=google_failed`);
    }
  });

  return router;
}

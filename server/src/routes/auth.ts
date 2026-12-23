import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  authenticatePassword,
  clearOAuthStateCookie,
  clearSessionCookie,
  consumeEmailToken,
  createSession,
  emailDeliveryConfigured,
  exchangeGoogleCode,
  findOrCreateGoogleAccount,
  getEmailProvider,
  getPublicOrigin,
  googleOAuthEnabled,
  buildGoogleAuthUrl,
  hashPassword,
  issueEmailToken,
  registerPasswordAccount,
  resetLink,
  revokeSession,
  sendEmail,
  sendPreviewEmail,
  setSessionCookie,
  suggestEmailFix,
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
  return emailDeliveryConfigured();
}

const INVALID_EMAIL_MESSAGE =
  "Please enter a valid email address (for example, name@gmail.com). Check for typos like spaces or a missing @.";

export function createAuthRouter(): Router {
  const router = Router();

  router.get("/config", (_req: Request, res: Response) => {
    res.json({
      google_enabled: googleOAuthEnabled(),
      email_enabled: emailFeatureEnabled(),
      email_provider: getEmailProvider(),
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
        const issues = parsed.error.issues;
        const emailIssue = issues.find((i) => i.path[0] === "email");
        const passwordIssue = issues.find((i) => i.path[0] === "password");
        const nameIssue = issues.find((i) => i.path[0] === "name");
        res.status(400).json({
          error: emailIssue
            ? INVALID_EMAIL_MESSAGE
            : passwordIssue
            ? "Password must be at least 8 characters long."
            : nameIssue
            ? "Please enter your full name (at least 2 characters)."
            : "Please check the details you entered and try again.",
        });
        return;
      }
      const emailFix = suggestEmailFix(parsed.data.email);
      if (emailFix) {
        res.status(400).json({
          error: `That email address looks misspelled. Did you mean ${emailFix}?`,
          suggested_email: emailFix,
          code: "EMAIL_TYPO",
        });
        return;
      }
      const account = await registerPasswordAccount(parsed.data);
      const user = store.getUser(account.id)!;
      const sessionId = await createSession(account.id);
      setSessionCookie(req, res, sessionId);

      const token = await issueEmailToken(account.id, "verify_email", 60 * 24);
      const link = verificationLink(token, getPublicOrigin(req));
      const emailResult = await sendEmail(
        account.email,
        "Verify your Twiggy Genie email",
        emailTemplate(
          "Welcome to Twiggy Genie!",
          "Confirm your email address to keep your account and dietary safety settings secure.",
          link,
          "Verify my email"
        )
      );
      const devVerificationLink =
        !emailResult.ok && process.env.NODE_ENV !== "production" ? link : undefined;

      res.status(201).json({
        ok: true,
        ...publicProfile(user),
        token: user.mcp_token,
        email_verified: false,
        email_sent: emailResult.ok,
        dev_verification_link: devVerificationLink,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create account";
      res.status(message.includes("already exists") ? 409 : 400).json({ error: message });
    }
  });

  router.post("/login", async (req: Request, res: Response) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        const emailOk = z.string().trim().email().safeParse(req.body?.email).success;
        res.status(400).json({
          error: emailOk ? "Please enter your password." : INVALID_EMAIL_MESSAGE,
        });
        return;
      }
      const emailFix = suggestEmailFix(parsed.data.email);
      if (emailFix) {
        res.status(400).json({
          error: `That email address looks misspelled. Did you mean ${emailFix}?`,
          suggested_email: emailFix,
          code: "EMAIL_TYPO",
        });
        return;
      }
      const existing = await getAuthDb().getAccountByEmail(parsed.data.email.toLowerCase());
      if (!existing) {
        res.status(404).json({
          error: `No account found for ${parsed.data.email.trim().toLowerCase()}. Check the spelling or create a new account.`,
          code: "EMAIL_NOT_FOUND",
        });
        return;
      }
      const account = await authenticatePassword(parsed.data.email, parsed.data.password);
      if (!account) {
        res.status(401).json({
          error: existing.password_hash
            ? "Incorrect password. Try again or use “Forgot password?”."
            : "This account was created with Google. Continue with Google instead.",
          code: "WRONG_PASSWORD",
        });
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
      const parsed = z
        .object({ email: z.string().trim().min(1).max(160).email() })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: INVALID_EMAIL_MESSAGE, code: "INVALID_EMAIL" });
        return;
      }
      const emailFix = suggestEmailFix(parsed.data.email);
      if (emailFix) {
        res.status(400).json({
          error: `That email address looks misspelled. Did you mean ${emailFix}?`,
          suggested_email: emailFix,
          code: "EMAIL_TYPO",
        });
        return;
      }
      const email = parsed.data.email.toLowerCase();
      const account = await getAuthDb().getAccountByEmail(email);
      if (!account) {
        res.status(404).json({
          error: `No account found for ${email}. Please check the spelling or create a new account.`,
          code: "EMAIL_NOT_FOUND",
        });
        return;
      }

      const provider = getEmailProvider();
      if (!provider && process.env.NODE_ENV === "production") {
        res.status(503).json({
          error:
            "Email delivery is not configured on this server yet, so reset links cannot be sent. Add GMAIL_USER + GMAIL_APP_PASSWORD (Gmail app password) or RESEND_API_KEY in Render → Environment, then try again.",
          code: "EMAIL_NOT_CONFIGURED",
        });
        return;
      }

      const lastSent = forgotCooldown.get(email) ?? 0;
      if (provider && Date.now() - lastSent < 60_000) {
        res.json({
          ok: true,
          message: `A reset link was already sent to ${email} a moment ago. Please check your inbox and spam folder.`,
        });
        return;
      }

      const token = await issueEmailToken(account.id, "reset_password", 20);
      const link = resetLink(token, getPublicOrigin(req));
      const subject = "Reset your Twiggy Genie password";
      const html = emailTemplate(
        "Reset your password",
        "Use the button below to choose a new password. This link expires in 20 minutes.",
        link,
        "Choose a new password"
      );
      const result = await sendEmail(email, subject, html);

      if (result.ok) {
        forgotCooldown.set(email, Date.now());
        res.json({
          ok: true,
          message: `Reset link sent to ${email}. Check your inbox (and spam folder).`,
          email_provider: result.provider,
        });
        return;
      }

      if (process.env.NODE_ENV !== "production") {
        // No real provider: optionally show the actual email in a local preview
        // mailbox so the whole flow can be exercised end-to-end.
        if (process.env.EMAIL_PREVIEW === "true") {
          const preview = await sendPreviewEmail(email, subject, html);
          if (preview.ok) {
            res.json({
              ok: true,
              message: `Reset email sent to ${email} (local preview mailbox — not a real inbox).`,
              preview_url: preview.preview_url,
            });
            return;
          }
        }
        res.json({
          ok: true,
          message:
            "Email delivery is not configured, so here is a local reset link instead:",
          dev_reset_link: link,
        });
        return;
      }

      res.status(502).json({
        error: `Could not send the reset email to ${email}. ${result.error ?? "Please try again in a moment."}`,
        code: "EMAIL_SEND_FAILED",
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
    const result = await sendEmail(
      account.email,
      "Verify your Twiggy Genie email",
      emailTemplate(
        "Verify your email",
        "Confirm your email address to keep your account secure.",
        link,
        "Verify my email"
      )
    );
    if (!result.ok && process.env.NODE_ENV === "production") {
      res.status(502).json({
        error: `Could not send the verification email to ${account.email}. ${result.error ?? "Please try again in a moment."}`,
        code: "EMAIL_SEND_FAILED",
      });
      return;
    }
    res.json({
      ok: true,
      ...(result.ok
        ? { message: `Verification email sent to ${account.email}.` }
        : { dev_verification_link: link }),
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

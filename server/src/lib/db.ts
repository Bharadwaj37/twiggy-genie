/**
 * Account & state persistence.
 *
 * With DATABASE_URL (Render Postgres) all accounts, sessions, one-time email
 * tokens, carts and orders live in PostgreSQL. Without it, an in-memory store
 * keeps local development and the evaluation suite fully functional.
 */
import { Pool } from "pg";
import type { CartItem, Order, UserProfile } from "./types.js";

export interface AccountRecord {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  google_sub: string | null;
  email_verified: boolean;
  provider: "password" | "google";
  profile: UserProfile;
  mcp_token: string;
  created_at: string;
  updated_at: string;
}

export interface SessionRecord {
  id: string;
  account_id: string;
  expires_at: string;
}

export interface UserStateSnapshot {
  cart: {
    user_id: string;
    restaurant_id: string | null;
    items: CartItem[];
    updated_at: string;
  } | null;
  orders: Order[];
}

export interface AuthDatabase {
  readonly kind: "postgres" | "memory";
  init(): Promise<void>;
  loadAccounts(): Promise<AccountRecord[]>;
  getAccountById(id: string): Promise<AccountRecord | null>;
  getAccountByEmail(email: string): Promise<AccountRecord | null>;
  getAccountByGoogleSub(sub: string): Promise<AccountRecord | null>;
  upsertAccount(account: AccountRecord): Promise<void>;
  updateProfile(userId: string, profile: UserProfile, mcpToken: string): Promise<void>;
  createSession(session: SessionRecord): Promise<void>;
  getSession(id: string): Promise<SessionRecord | null>;
  deleteSession(id: string): Promise<void>;
  deleteAccountSessions(accountId: string): Promise<void>;
  saveAuthToken(tokenHash: string, accountId: string, kind: string, expiresAt: string): Promise<void>;
  consumeAuthToken(tokenHash: string, kind: string): Promise<string | null>;
  loadState(accountId: string): Promise<UserStateSnapshot>;
  saveState(accountId: string, state: UserStateSnapshot): Promise<void>;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS twiggy_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  provider TEXT NOT NULL,
  profile JSONB NOT NULL,
  mcp_token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS twiggy_sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES twiggy_accounts(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS twiggy_sessions_account_idx ON twiggy_sessions(account_id);
CREATE TABLE IF NOT EXISTS twiggy_auth_tokens (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES twiggy_accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS twiggy_user_state (
  account_id TEXT PRIMARY KEY REFERENCES twiggy_accounts(id) ON DELETE CASCADE,
  cart JSONB,
  orders JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

class MemoryAuthDatabase implements AuthDatabase {
  readonly kind = "memory" as const;
  private accounts = new Map<string, AccountRecord>();
  private sessions = new Map<string, SessionRecord>();
  private authTokens = new Map<
    string,
    { account_id: string; kind: string; expires_at: string; used_at: string | null }
  >();
  private states = new Map<string, UserStateSnapshot>();

  async init(): Promise<void> {}
  async loadAccounts(): Promise<AccountRecord[]> {
    return Array.from(this.accounts.values());
  }
  async getAccountById(id: string): Promise<AccountRecord | null> {
    return this.accounts.get(id) ?? null;
  }
  async getAccountByEmail(email: string): Promise<AccountRecord | null> {
    const normalized = email.trim().toLowerCase();
    return (
      Array.from(this.accounts.values()).find((a) => a.email === normalized) ?? null
    );
  }
  async getAccountByGoogleSub(sub: string): Promise<AccountRecord | null> {
    return (
      Array.from(this.accounts.values()).find((a) => a.google_sub === sub) ?? null
    );
  }
  async upsertAccount(account: AccountRecord): Promise<void> {
    this.accounts.set(account.id, { ...account });
  }
  async updateProfile(userId: string, profile: UserProfile, mcpToken: string): Promise<void> {
    const account = this.accounts.get(userId);
    if (!account) return;
    account.profile = { ...profile };
    account.name = profile.name;
    account.mcp_token = mcpToken;
    account.updated_at = new Date().toISOString();
  }
  async createSession(session: SessionRecord): Promise<void> {
    this.sessions.set(session.id, session);
  }
  async getSession(id: string): Promise<SessionRecord | null> {
    const session = this.sessions.get(id);
    if (!session) return null;
    if (Date.now() > new Date(session.expires_at).getTime()) {
      this.sessions.delete(id);
      return null;
    }
    return session;
  }
  async deleteSession(id: string): Promise<void> {
    this.sessions.delete(id);
  }
  async deleteAccountSessions(accountId: string): Promise<void> {
    for (const [id, s] of this.sessions) {
      if (s.account_id === accountId) this.sessions.delete(id);
    }
  }
  async saveAuthToken(
    tokenHash: string,
    accountId: string,
    kind: string,
    expiresAt: string
  ): Promise<void> {
    this.authTokens.set(tokenHash, {
      account_id: accountId,
      kind,
      expires_at: expiresAt,
      used_at: null,
    });
  }
  async consumeAuthToken(tokenHash: string, kind: string): Promise<string | null> {
    const entry = this.authTokens.get(tokenHash);
    if (!entry || entry.kind !== kind || entry.used_at) return null;
    if (Date.now() > new Date(entry.expires_at).getTime()) return null;
    entry.used_at = new Date().toISOString();
    return entry.account_id;
  }
  async loadState(accountId: string): Promise<UserStateSnapshot> {
    return this.states.get(accountId) ?? { cart: null, orders: [] };
  }
  async saveState(accountId: string, state: UserStateSnapshot): Promise<void> {
    this.states.set(accountId, structuredClone(state));
  }
}

interface AccountRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  google_sub: string | null;
  email_verified: boolean;
  provider: "password" | "google";
  profile: UserProfile;
  mcp_token: string;
  created_at: Date | string;
  updated_at: Date | string;
}

function rowToAccount(row: AccountRow): AccountRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    password_hash: row.password_hash,
    google_sub: row.google_sub,
    email_verified: Boolean(row.email_verified),
    provider: row.provider,
    profile: row.profile,
    mcp_token: row.mcp_token,
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
  };
}

class PostgresAuthDatabase implements AuthDatabase {
  readonly kind = "postgres" as const;
  private pool: Pool;

  constructor(connectionString: string) {
    const isLocalDb =
      connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
    const needsSsl =
      process.env.PGSSLMODE !== "disable" &&
      (process.env.PGSSLMODE === "require" ||
        connectionString.includes("sslmode=require") ||
        // Hosted Postgres used from serverless (Neon, Supabase, Vercel Postgres)
        // almost always requires TLS even when the URL omits sslmode.
        (Boolean(process.env.VERCEL) && !isLocalDb));
    this.pool = new Pool({
      connectionString,
      // Serverless functions can scale to many concurrent instances; keep each
      // instance's pool tiny and pair with a pooled connection string.
      max: process.env.VERCEL ? 2 : 5,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }

  async init(): Promise<void> {
    await this.pool.query(SCHEMA);
  }

  async loadAccounts(): Promise<AccountRecord[]> {
    const { rows } = await this.pool.query<AccountRow>("SELECT * FROM twiggy_accounts");
    return rows.map(rowToAccount);
  }

  async getAccountById(id: string): Promise<AccountRecord | null> {
    const { rows } = await this.pool.query<AccountRow>(
      "SELECT * FROM twiggy_accounts WHERE id = $1",
      [id]
    );
    return rows[0] ? rowToAccount(rows[0]) : null;
  }

  async getAccountByEmail(email: string): Promise<AccountRecord | null> {
    const { rows } = await this.pool.query<AccountRow>(
      "SELECT * FROM twiggy_accounts WHERE email = $1",
      [email.trim().toLowerCase()]
    );
    return rows[0] ? rowToAccount(rows[0]) : null;
  }

  async getAccountByGoogleSub(sub: string): Promise<AccountRecord | null> {
    const { rows } = await this.pool.query<AccountRow>(
      "SELECT * FROM twiggy_accounts WHERE google_sub = $1",
      [sub]
    );
    return rows[0] ? rowToAccount(rows[0]) : null;
  }

  async upsertAccount(account: AccountRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO twiggy_accounts
         (id, email, name, password_hash, google_sub, email_verified, provider, profile, mcp_token, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         name = EXCLUDED.name,
         password_hash = EXCLUDED.password_hash,
         google_sub = EXCLUDED.google_sub,
         email_verified = EXCLUDED.email_verified,
         provider = EXCLUDED.provider,
         profile = EXCLUDED.profile,
         mcp_token = EXCLUDED.mcp_token,
         updated_at = EXCLUDED.updated_at`,
      [
        account.id,
        account.email,
        account.name,
        account.password_hash,
        account.google_sub,
        account.email_verified,
        account.provider,
        JSON.stringify(account.profile),
        account.mcp_token,
        account.created_at,
        account.updated_at,
      ]
    );
  }

  async updateProfile(userId: string, profile: UserProfile, mcpToken: string): Promise<void> {
    await this.pool.query(
      `UPDATE twiggy_accounts
          SET name = $2, profile = $3::jsonb, mcp_token = $4, updated_at = NOW()
        WHERE id = $1`,
      [userId, profile.name, JSON.stringify(profile), mcpToken]
    );
  }

  async createSession(session: SessionRecord): Promise<void> {
    await this.pool.query(
      "INSERT INTO twiggy_sessions (id, account_id, expires_at) VALUES ($1,$2,$3)",
      [session.id, session.account_id, session.expires_at]
    );
  }

  async getSession(id: string): Promise<SessionRecord | null> {
    const { rows } = await this.pool.query<{
      id: string;
      account_id: string;
      expires_at: Date | string;
    }>(
      "SELECT id, account_id, expires_at FROM twiggy_sessions WHERE id = $1 AND expires_at > NOW()",
      [id]
    );
    const row = rows[0];
    return row
      ? { id: row.id, account_id: row.account_id, expires_at: iso(row.expires_at) }
      : null;
  }

  async deleteSession(id: string): Promise<void> {
    await this.pool.query("DELETE FROM twiggy_sessions WHERE id = $1", [id]);
  }

  async deleteAccountSessions(accountId: string): Promise<void> {
    await this.pool.query("DELETE FROM twiggy_sessions WHERE account_id = $1", [accountId]);
  }

  async saveAuthToken(
    tokenHash: string,
    accountId: string,
    kind: string,
    expiresAt: string
  ): Promise<void> {
    await this.pool.query(
      "INSERT INTO twiggy_auth_tokens (token_hash, account_id, kind, expires_at) VALUES ($1,$2,$3,$4)",
      [tokenHash, accountId, kind, expiresAt]
    );
  }

  async consumeAuthToken(tokenHash: string, kind: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ account_id: string }>(
      `UPDATE twiggy_auth_tokens
          SET used_at = NOW()
        WHERE token_hash = $1 AND kind = $2 AND used_at IS NULL AND expires_at > NOW()
        RETURNING account_id`,
      [tokenHash, kind]
    );
    return rows[0]?.account_id ?? null;
  }

  async loadState(accountId: string): Promise<UserStateSnapshot> {
    const { rows } = await this.pool.query<{
      cart: UserStateSnapshot["cart"];
      orders: Order[];
    }>("SELECT cart, orders FROM twiggy_user_state WHERE account_id = $1", [accountId]);
    const row = rows[0];
    return { cart: row?.cart ?? null, orders: Array.isArray(row?.orders) ? row.orders : [] };
  }

  async saveState(accountId: string, state: UserStateSnapshot): Promise<void> {
    await this.pool.query(
      `INSERT INTO twiggy_user_state (account_id, cart, orders, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, NOW())
       ON CONFLICT (account_id) DO UPDATE SET
         cart = EXCLUDED.cart, orders = EXCLUDED.orders, updated_at = NOW()`,
      [accountId, JSON.stringify(state.cart), JSON.stringify(state.orders)]
    );
  }
}

let db: AuthDatabase = new MemoryAuthDatabase();
let initPromise: Promise<void> | null = null;

/**
 * Idempotent startup init. If Postgres is configured but unreachable, fall back
 * to memory so the site stays up rather than crash-looping on boot.
 */
export function initializeAuth(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const url = process.env.DATABASE_URL?.trim();
    if (!url) return;
    const candidate = new PostgresAuthDatabase(url);
    try {
      await candidate.init();
      db = candidate;
      console.log("  Auth database : PostgreSQL connected");
    } catch (err) {
      console.warn(
        "  Auth database : PostgreSQL unavailable, falling back to in-memory:",
        err instanceof Error ? err.message : err
      );
      db = new MemoryAuthDatabase();
    }
  })();
  return initPromise;
}

export function getAuthDb(): AuthDatabase {
  return db;
}

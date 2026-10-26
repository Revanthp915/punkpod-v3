import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type Database from 'better-sqlite3';
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import { now } from './db.js';

const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SALT_LENGTH = 16;
// N=2^15, r=8, p=1 is a deliberately expensive password derivation while
// keeping a normal login practical on the small API process.
const PASSWORD_SCRYPT_OPTIONS: ScryptOptions = {
  N: 1 << 15,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
};
const SESSION_TOKEN_BYTES = 32;
const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_RESET_TTL_MS = 60 * 60 * 1000;
const DEFAULT_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 320;
const SESSION_COOKIE = 'punkpod_session';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string | null;
  role: string;
  emailVerified: boolean;
}

export interface AuthMailMessage {
  to: string;
  userId: string;
  token: string;
  expiresAt: string;
  kind: 'password-reset' | 'email-verification';
}

export interface AuthMailer {
  sendPasswordReset?: (message: AuthMailMessage) => Promise<void> | void;
  sendEmailVerification?: (message: AuthMailMessage) => Promise<void> | void;
  send?: (message: AuthMailMessage) => Promise<void> | void;
}

export interface AuthRateLimitOptions {
  /** Number of requests allowed in the window for each client key. */
  max?: number;
  /** Window length in milliseconds. */
  windowMs?: number;
}

export interface AuthOptions {
  /** Compatibility authentication for local development/tests only. */
  allowDemoAuth?: boolean;
  /** Production mode disables demo authentication and enables Secure cookies. */
  production?: boolean;
  /** Expected browser origin. PUBLIC_ORIGIN is used when omitted. */
  publicOrigin?: string;
  /** Session cookie lifetime. Defaults to seven days. */
  sessionTtlMs?: number;
  /** SameSite policy for the session cookie. */
  sameSite?: 'strict' | 'lax';
  /** Override the cookie name when several apps share a host. */
  cookieName?: string;
  /** Auth endpoint rate limit. */
  authRateLimit?: AuthRateLimitOptions;
  /** API-wide bounded-memory rate limit. */
  globalRateLimit?: AuthRateLimitOptions;
  /** Injectable delivery adapter for reset and verification messages. */
  mailer?: AuthMailer;
}

export interface AuthSessionContext {
  tokenHash: string;
  userId: string;
  csrfTokenHash: string;
  expiresAt: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser: AuthenticatedUser | null;
    authSession: AuthSessionContext | null;
  }
}

/**
 * Return the user established by registerAuth's onRequest hook. Route
 * handlers should use this helper rather than trusting a request header/body.
 */
export function authenticatedUser(request: FastifyRequest): AuthenticatedUser | null {
  return request.authUser ?? null;
}

type Body = Record<string, unknown>;

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
const bodyOf = (request: FastifyRequest): Body => (
  request.body && typeof request.body === 'object' && !Buffer.isBuffer(request.body)
    ? request.body as Body
    : {}
);

function headerValue(request: FastifyRequest, name: string): string {
  const value = request.headers[name];
  return Array.isArray(value) ? String(value[0] ?? '') : typeof value === 'string' ? value : '';
}

function normalizeEmail(value: unknown): string {
  return text(value).toLowerCase();
}

function validEmail(email: string): boolean {
  return email.length > 2 && email.length <= MAX_EMAIL_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 8 && password.length <= MAX_PASSWORD_LENGTH;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function token(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString('base64url');
}

function timingSafeStringEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey as Buffer);
    });
  });
}

async function makePasswordHash(password: string): Promise<{ hash: string; salt: string }> {
  const salt = randomBytes(PASSWORD_SALT_LENGTH);
  const derived = await derivePassword(password, salt);
  return { hash: derived.toString('base64'), salt: salt.toString('base64') };
}

async function verifyPassword(password: string, storedHash: unknown, storedSalt: unknown): Promise<boolean> {
  const salt = typeof storedSalt === 'string' ? Buffer.from(storedSalt, 'base64') : Buffer.alloc(PASSWORD_SALT_LENGTH);
  const expected = typeof storedHash === 'string' ? Buffer.from(storedHash, 'base64') : Buffer.alloc(PASSWORD_KEY_LENGTH);
  const derived = await derivePassword(password, salt.length === PASSWORD_SALT_LENGTH ? salt : Buffer.alloc(PASSWORD_SALT_LENGTH));
  // A missing account still runs the same expensive derivation and compare.
  const comparable = expected.length === derived.length ? expected : Buffer.alloc(derived.length);
  const equal = timingSafeEqual(derived, comparable);
  return typeof storedHash === 'string'
    && typeof storedSalt === 'string'
    && salt.length === PASSWORD_SALT_LENGTH
    && expected.length === derived.length
    && equal;
}

function normalizeOrigin(value: string): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function requestOrigin(request: FastifyRequest): string | null {
  const forwarded = headerValue(request, 'x-forwarded-proto').split(',')[0]?.trim();
  const protocol = forwarded || request.protocol || 'http';
  const host = headerValue(request, 'x-forwarded-host').split(',')[0]?.trim() || headerValue(request, 'host');
  return host ? normalizeOrigin(`${protocol}://${host}`) : null;
}

function originAllowed(request: FastifyRequest, configuredOrigin: string | null): boolean {
  const origin = normalizeOrigin(headerValue(request, 'origin'));
  if (!origin) return false;
  const local = requestOrigin(request);
  return origin === configuredOrigin || origin === local;
}

function pathOf(request: FastifyRequest): string {
  return request.url.split('?', 1)[0] ?? request.url;
}

function isPublicPath(path: string): boolean {
  if (path === '/health' || path === '/api/v1/health' || path === '/api/v1/catalogue' || path === '/api/v1/taxonomy' || (path.startsWith('/api/v1/taxonomy/') && path !== '/api/v1/taxonomy/requests')) return true;
  if (!path.startsWith('/api/v1/auth/')) return false;
  return new Set([
    '/api/v1/auth/register',
    '/api/v1/auth/login',
    '/api/v1/auth/reset/request',
    '/api/v1/auth/reset/verify',
    '/api/v1/auth/password-reset/request',
    '/api/v1/auth/password-reset/verify',
    '/api/v1/auth/request-reset',
    '/api/v1/auth/verify',
    '/api/v1/auth/verify-email',
  ]).has(path);
}

function methodNeedsCsrf(method: string): boolean {
  return !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
}

function clientKey(request: FastifyRequest): string {
  // Fastify's request.ip is already the framework's selected peer address.
  return request.ip || headerValue(request, 'x-forwarded-for').split(',')[0]?.trim() || 'unknown';
}

class MemoryRateLimiter {
  private readonly entries = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly maxEntries = 10_000) {}

  allow(key: string, max: number, windowMs: number): boolean {
    const nowMs = Date.now();
    const current = this.entries.get(key);
    if (!current || current.resetAt <= nowMs) {
      if (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value;
        if (typeof oldest === 'string') this.entries.delete(oldest);
      }
      this.entries.set(key, { count: 1, resetAt: nowMs + windowMs });
      return true;
    }
    if (current.count >= max) return false;
    current.count += 1;
    return true;
  }
}

function positiveLimit(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) && (value as number) > 0 ? Math.floor(value as number) : fallback;
}

function positiveWindow(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) && (value as number) >= 1_000 ? Math.floor(value as number) : fallback;
}

function positiveDuration(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) && (value as number) > 0 ? Math.floor(value as number) : fallback;
}

function ensureColumn(db: Database.Database, table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some(item => item.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function ensureAuthSchema(db: Database.Database): void {
  // These guards keep the module usable with a database created before the
  // migration was introduced. Migration 006 creates the same objects for new
  // databases; compatibility columns are deliberately checked here because
  // SQLite has no portable ALTER TABLE ... ADD COLUMN IF NOT EXISTS.
  ensureColumn(db, 'users', 'password_hash', 'TEXT');
  ensureColumn(db, 'users', 'password_salt', 'TEXT');
  ensureColumn(db, 'users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'users', 'role', "TEXT NOT NULL DEFAULT 'member'");
  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS auth_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('password-reset','email-verification')),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_kind ON auth_tokens(user_id, kind, expires_at);
  `);
}

function userFromRow(row: Record<string, unknown> | undefined): AuthenticatedUser | null {
  if (!row || typeof row.id !== 'string') return null;
  return {
    id: row.id,
    name: typeof row.name === 'string' && row.name ? row.name : 'PunkPod member',
    email: typeof row.email === 'string' ? row.email : null,
    role: typeof row.role === 'string' && row.role ? row.role : 'member',
    emailVerified: Number(row.emailVerified ?? row.email_verified ?? 0) === 1,
  };
}

function findUserById(db: Database.Database, userId: string): AuthenticatedUser | null {
  return userFromRow(db.prepare(`
    SELECT id,name,email,role,email_verified AS emailVerified
    FROM users WHERE id=?
  `).get(userId) as Record<string, unknown> | undefined);
}

function findUserByEmail(db: Database.Database, email: string): (AuthenticatedUser & { passwordHash: string | null; passwordSalt: string | null }) | null {
  const row = db.prepare(`
    SELECT id,name,email,role,email_verified AS emailVerified,
           password_hash AS passwordHash,password_salt AS passwordSalt
    FROM users WHERE lower(email)=?
  `).get(email) as Record<string, unknown> | undefined;
  const user = userFromRow(row);
  if (!user) return null;
  return {
    ...user,
    passwordHash: typeof row?.passwordHash === 'string' ? row.passwordHash : null,
    passwordSalt: typeof row?.passwordSalt === 'string' ? row.passwordSalt : null,
  };
}

function sessionCookieValue(request: FastifyRequest, cookieName: string): string | null {
  const cookieHeader = headerValue(request, 'cookie');
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (name === cookieName) return part.slice(separator + 1).trim() || null;
  }
  return null;
}

function setSessionCookie(reply: FastifyReply, cookieName: string, value: string, ttlMs: number, secure: boolean, sameSite: 'strict' | 'lax'): void {
  const maxAge = Math.max(1, Math.floor(ttlMs / 1_000));
  const attributes = [
    `${cookieName}=${value}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`,
    `SameSite=${sameSite === 'strict' ? 'Strict' : 'Lax'}`,
  ];
  if (secure) attributes.push('Secure');
  reply.header('set-cookie', attributes.join('; '));
}

function clearSessionCookie(reply: FastifyReply, cookieName: string, secure: boolean, sameSite: 'strict' | 'lax'): void {
  const attributes = [
    `${cookieName}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    `SameSite=${sameSite === 'strict' ? 'Strict' : 'Lax'}`,
  ];
  if (secure) attributes.push('Secure');
  reply.header('set-cookie', attributes.join('; '));
}

function loadSession(db: Database.Database, rawToken: string): { context: AuthSessionContext; user: AuthenticatedUser } | null {
  if (!rawToken || rawToken.length > 256) return null;
  const row = db.prepare(`
    SELECT s.token_hash AS tokenHash,s.user_id AS userId,
           s.csrf_token_hash AS csrfTokenHash,s.expires_at AS expiresAt,
           u.id,u.name,u.email,u.role,u.email_verified AS emailVerified
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL
  `).get(hashToken(rawToken)) as Record<string, unknown> | undefined;
  if (!row || typeof row.expiresAt !== 'string' || Date.parse(row.expiresAt) <= Date.now()) {
    if (row?.tokenHash && typeof row.tokenHash === 'string') db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(row.tokenHash);
    return null;
  }
  const user = userFromRow(row);
  if (!user || typeof row.tokenHash !== 'string' || typeof row.userId !== 'string' || typeof row.csrfTokenHash !== 'string') return null;
  return {
    context: {
      tokenHash: row.tokenHash,
      userId: row.userId,
      csrfTokenHash: row.csrfTokenHash,
      expiresAt: row.expiresAt,
    },
    user,
  };
}

function createSession(db: Database.Database, userId: string, ttlMs: number): { rawToken: string; csrfToken: string; context: AuthSessionContext } {
  const rawToken = token();
  const csrfToken = token();
  const createdAt = now();
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const context: AuthSessionContext = {
    tokenHash: hashToken(rawToken),
    userId,
    csrfTokenHash: hashToken(csrfToken),
    expiresAt,
  };
  db.prepare(`
    INSERT INTO auth_sessions(token_hash,user_id,csrf_token_hash,created_at,expires_at)
    VALUES (?,?,?,?,?)
  `).run(context.tokenHash, userId, context.csrfTokenHash, createdAt, expiresAt);
  return { rawToken, csrfToken, context };
}

function rotateCsrfToken(db: Database.Database, session: AuthSessionContext): string {
  const csrfToken = token();
  const csrfHash = hashToken(csrfToken);
  const result = db.prepare(`UPDATE auth_sessions SET csrf_token_hash=? WHERE token_hash=? AND revoked_at IS NULL`).run(csrfHash, session.tokenHash);
  if (!result.changes) throw new Error('session is no longer active');
  session.csrfTokenHash = csrfHash;
  return csrfToken;
}

function sessionResponse(user: AuthenticatedUser, csrfToken: string): { user: AuthenticatedUser; csrfToken: string } {
  return { user, csrfToken };
}

function sendGenericResetResponse(reply: FastifyReply): void {
  reply.header('cache-control', 'no-store');
  reply.code(200).send({ ok: true });
}

async function sendMail(mailer: AuthMailer | undefined, message: AuthMailMessage): Promise<void> {
  try {
    if (message.kind === 'password-reset' && mailer?.sendPasswordReset) {
      await mailer.sendPasswordReset(message);
    } else if (message.kind === 'email-verification' && mailer?.sendEmailVerification) {
      await mailer.sendEmailVerification(message);
    } else if (mailer?.send) {
      await mailer.send(message);
    }
  } catch {
    // Delivery failures must not expose account existence or token material.
    // A later request can retry delivery.
  }
}

function demoUser(db: Database.Database, userId: string): AuthenticatedUser | null {
  if (!/^[A-Za-z0-9._:-]{1,160}$/.test(userId)) return null;
  return findUserById(db, userId) ?? {
    id: userId,
    name: 'Demo user',
    email: null,
    role: 'member',
    emailVerified: false,
  };
}

function explicitDemoRequest(request: FastifyRequest): boolean {
  return ['1', 'true', 'yes'].includes(headerValue(request, 'x-demo-auth').toLowerCase());
}

function currentAuthUser(request: FastifyRequest, reply: FastifyReply): AuthenticatedUser | null {
  const user = request.authUser;
  if (!user) {
    reply.code(401).send({ error: 'authentication required' });
    return null;
  }
  return user;
}

function tokenFromBody(request: FastifyRequest): string {
  return text(bodyOf(request).token);
}

export function registerAuth(app: FastifyInstance, db: Database.Database, options: AuthOptions = {}): FastifyInstance {
  ensureAuthSchema(db);
  const production = options.production ?? process.env.NODE_ENV === 'production';
  const allowDemoAuth = Boolean(options.allowDemoAuth && !production);
  const cookieName = options.cookieName || SESSION_COOKIE;
  const sameSite = options.sameSite === 'strict' ? 'strict' : 'lax';
  const secureCookies = options.production ?? process.env.NODE_ENV === 'production';
  const sessionTtlMs = positiveDuration(options.sessionTtlMs, DEFAULT_SESSION_TTL_MS);
  const publicOrigin = normalizeOrigin(options.publicOrigin || process.env.PUBLIC_ORIGIN || '');
  const authLimit = positiveLimit(options.authRateLimit?.max, 30);
  const authWindow = positiveWindow(options.authRateLimit?.windowMs, 60_000);
  const globalLimit = positiveLimit(options.globalRateLimit?.max, 300);
  const globalWindow = positiveWindow(options.globalRateLimit?.windowMs, 60_000);
  const globalLimiter = new MemoryRateLimiter();
  const authLimiter = new MemoryRateLimiter();

  if (!app.hasRequestDecorator('authUser')) app.decorateRequest('authUser', null);
  if (!app.hasRequestDecorator('authSession')) app.decorateRequest('authSession', null);

  app.addHook('onRequest', async (request, reply) => {
    const path = pathOf(request);
    if (request.method.toUpperCase() === 'OPTIONS') return;
    if (path.startsWith('/api/v1/')) {
      if (!globalLimiter.allow(`global:${clientKey(request)}`, globalLimit, globalWindow)) {
        reply.header('retry-after', String(Math.ceil(globalWindow / 1_000)));
        reply.code(429).send({ error: 'too many requests' });
        return;
      }
      if (path.startsWith('/api/v1/auth/')) {
        if (!authLimiter.allow(`auth:${clientKey(request)}`, authLimit, authWindow)) {
          reply.header('retry-after', String(Math.ceil(authWindow / 1_000)));
          reply.code(429).send({ error: 'too many requests' });
          return;
        }
      }
    }

    request.authUser = null;
    request.authSession = null;
    if (isPublicPath(path)) return;
    if (!path.startsWith('/api/v1/')) return;

    const rawToken = sessionCookieValue(request, cookieName);
    const loaded = rawToken ? loadSession(db, rawToken) : null;
    if (loaded) {
      request.authUser = loaded.user;
      request.authSession = loaded.context;
      if (methodNeedsCsrf(request.method)) {
        if (!originAllowed(request, publicOrigin)) {
          reply.code(403).send({ error: 'invalid request origin' });
          return;
        }
        const csrf = headerValue(request, 'x-csrf-token');
        if (!csrf || !timingSafeStringEqual(hashToken(csrf), loaded.context.csrfTokenHash)) {
          reply.code(403).send({ error: 'invalid csrf token' });
          return;
        }
      }
      return;
    }

    if (allowDemoAuth && explicitDemoRequest(request)) {
      const demo = demoUser(db, headerValue(request, 'x-user-id'));
      if (demo) {
        request.authUser = demo;
        return;
      }
    }

    reply.code(401).send({ error: 'authentication required' });
  });

  const issueSession = (reply: FastifyReply, user: AuthenticatedUser, status = 200): void => {
    const created = createSession(db, user.id, sessionTtlMs);
    setSessionCookie(reply, cookieName, created.rawToken, sessionTtlMs, secureCookies, sameSite);
    reply.header('cache-control', 'no-store');
    reply.code(status).send(sessionResponse(user, created.csrfToken));
  };

  app.post('/api/v1/auth/register', async (request, reply) => {
    const body = bodyOf(request);
    const email = normalizeEmail(body.email);
    const name = text(body.name);
    const password = body.password;
    if (!validEmail(email) || !name || name.length > MAX_NAME_LENGTH || !validPassword(password)) {
      return reply.code(400).send({ error: 'name, a valid email, and a password of at least 8 characters are required' });
    }
    const existing = findUserByEmail(db, email);
    if (existing) return reply.code(409).send({ error: 'email is already registered' });
    const credentials = await makePasswordHash(password);
    const userId = randomUUID();
    const createdAt = now();
    try {
      db.prepare(`
        INSERT INTO users(id,name,email,password_hash,password_salt,email_verified,created_at)
        VALUES (?,?,?,?,?,0,?)
      `).run(userId, name, email, credentials.hash, credentials.salt, createdAt);
    } catch {
      return reply.code(409).send({ error: 'email is already registered' });
    }
    const verificationToken = token();
    const verificationExpiry = new Date(Date.now() + DEFAULT_VERIFICATION_TTL_MS).toISOString();
    db.prepare(`
      INSERT INTO auth_tokens(token_hash,user_id,kind,created_at,expires_at)
      VALUES (?,?,?, ?,?)
    `).run(hashToken(verificationToken), userId, 'email-verification', createdAt, verificationExpiry);
    const user = findUserById(db, userId) as AuthenticatedUser;
    await sendMail(options.mailer, {
      to: email,
      userId,
      token: verificationToken,
      expiresAt: verificationExpiry,
      kind: 'email-verification',
    });
    issueSession(reply, user, 201);
  });

  app.post('/api/v1/auth/login', async (request, reply) => {
    const body = bodyOf(request);
    const email = normalizeEmail(body.email);
    const password = typeof body.password === 'string' && body.password.length <= MAX_PASSWORD_LENGTH ? body.password : '';
    const user = findUserByEmail(db, email);
    const valid = await verifyPassword(password, user?.passwordHash, user?.passwordSalt);
    if (!user || !valid) return reply.code(401).send({ error: 'invalid email or password' });
    issueSession(reply, user);
  });

  const meHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = currentAuthUser(request, reply);
    if (!user) return;
    const session = request.authSession;
    if (!session) return reply.code(401).send({ error: 'authentication required' });
    try {
      const csrfToken = rotateCsrfToken(db, session);
      reply.header('cache-control', 'no-store');
      return reply.send(sessionResponse(user, csrfToken));
    } catch {
      return reply.code(401).send({ error: 'authentication required' });
    }
  };
  app.get('/api/v1/auth/me', meHandler);
  app.get('/api/v1/auth/current-user', meHandler);

  app.post('/api/v1/auth/logout', async (request, reply) => {
    const user = currentAuthUser(request, reply);
    if (!user) return;
    const session = request.authSession;
    if (session) db.prepare('UPDATE auth_sessions SET revoked_at=? WHERE token_hash=?').run(now(), session.tokenHash);
    clearSessionCookie(reply, cookieName, secureCookies, sameSite);
    return reply.send({ ok: true });
  });

  app.post('/api/v1/auth/logout-all', async (request, reply) => {
    const user = currentAuthUser(request, reply);
    if (!user) return;
    db.prepare('UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(now(), user.id);
    clearSessionCookie(reply, cookieName, secureCookies, sameSite);
    return reply.send({ ok: true });
  });

  const changePassword = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = currentAuthUser(request, reply);
    if (!user) return;
    const body = bodyOf(request);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = body.newPassword;
    if (!validPassword(newPassword)) return reply.code(400).send({ error: 'new password must be at least 8 characters' });
    const stored = findUserByEmail(db, user.email || '');
    if (!stored || !(await verifyPassword(currentPassword, stored.passwordHash, stored.passwordSalt))) {
      return reply.code(400).send({ error: 'current password is incorrect' });
    }
    const credentials = await makePasswordHash(newPassword);
    db.prepare('UPDATE users SET password_hash=?,password_salt=? WHERE id=?').run(credentials.hash, credentials.salt, user.id);
    db.prepare('UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(now(), user.id);
    clearSessionCookie(reply, cookieName, secureCookies, sameSite);
    return reply.send({ ok: true });
  };
  app.post('/api/v1/auth/password', changePassword);
  app.post('/api/v1/auth/password/change', changePassword);

  const requestReset = async (request: FastifyRequest, reply: FastifyReply) => {
    const email = normalizeEmail(bodyOf(request).email);
    const user = validEmail(email) ? findUserByEmail(db, email) : null;
    if (user?.email) {
      const resetToken = token();
      const expiresAt = new Date(Date.now() + DEFAULT_RESET_TTL_MS).toISOString();
      db.prepare(`DELETE FROM auth_tokens WHERE user_id=? AND kind='password-reset' AND used_at IS NULL`).run(user.id);
      db.prepare(`
        INSERT INTO auth_tokens(token_hash,user_id,kind,created_at,expires_at)
        VALUES (?,?,?, ?,?)
      `).run(hashToken(resetToken), user.id, 'password-reset', now(), expiresAt);
      await sendMail(options.mailer, {
        to: user.email,
        userId: user.id,
        token: resetToken,
        expiresAt,
        kind: 'password-reset',
      });
    }
    sendGenericResetResponse(reply);
  };
  app.post('/api/v1/auth/reset/request', requestReset);
  app.post('/api/v1/auth/password-reset/request', requestReset);
  app.post('/api/v1/auth/request-reset', requestReset);

  const verifyReset = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = bodyOf(request);
    const resetToken = tokenFromBody(request);
    const newPassword = body.newPassword;
    if (!resetToken || !validPassword(newPassword)) return reply.code(400).send({ error: 'a valid reset token and new password are required' });
    const row = db.prepare(`
      SELECT token_hash AS tokenHash,user_id AS userId
      FROM auth_tokens
      WHERE token_hash=? AND kind='password-reset' AND used_at IS NULL AND expires_at>?
    `).get(hashToken(resetToken), now()) as { tokenHash: string; userId: string } | undefined;
    if (!row) return reply.code(400).send({ error: 'reset token is invalid or expired' });
    const credentials = await makePasswordHash(newPassword);
    const usedAt = now();
    const claimed = db.prepare(`UPDATE auth_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL`).run(usedAt, row.tokenHash);
    if (!claimed.changes) return reply.code(400).send({ error: 'reset token is invalid or expired' });
    db.prepare('UPDATE users SET password_hash=?,password_salt=? WHERE id=?').run(credentials.hash, credentials.salt, row.userId);
    db.prepare('UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(usedAt, row.userId);
    return reply.send({ ok: true });
  };
  app.post('/api/v1/auth/reset/verify', verifyReset);
  app.post('/api/v1/auth/password-reset/verify', verifyReset);

  const verifyEmail = async (request: FastifyRequest, reply: FastifyReply) => {
    const verificationToken = tokenFromBody(request);
    if (!verificationToken) return reply.code(400).send({ error: 'verification token is required' });
    const row = db.prepare(`
      SELECT token_hash AS tokenHash,user_id AS userId
      FROM auth_tokens
      WHERE token_hash=? AND kind='email-verification' AND used_at IS NULL AND expires_at>?
    `).get(hashToken(verificationToken), now()) as { tokenHash: string; userId: string } | undefined;
    if (!row) return reply.code(400).send({ error: 'verification token is invalid or expired' });
    const verifiedAt = now();
    const claimed = db.prepare('UPDATE auth_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL').run(verifiedAt, row.tokenHash);
    if (!claimed.changes) return reply.code(400).send({ error: 'verification token is invalid or expired' });
    db.prepare('UPDATE users SET email_verified=1 WHERE id=?').run(row.userId);
    return reply.send({ ok: true });
  };
  app.post('/api/v1/auth/verify', verifyEmail);
  app.post('/api/v1/auth/verify-email', verifyEmail);

  app.post('/api/v1/auth/verify/request', async (request, reply) => {
    const user = currentAuthUser(request, reply);
    if (!user) return;
    if (!user.email || user.emailVerified) return reply.send({ ok: true });
    const verificationToken = token();
    const expiresAt = new Date(Date.now() + DEFAULT_VERIFICATION_TTL_MS).toISOString();
    db.prepare(`DELETE FROM auth_tokens WHERE user_id=? AND kind='email-verification' AND used_at IS NULL`).run(user.id);
    db.prepare(`
      INSERT INTO auth_tokens(token_hash,user_id,kind,created_at,expires_at)
      VALUES (?,?,?, ?,?)
    `).run(hashToken(verificationToken), user.id, 'email-verification', now(), expiresAt);
    await sendMail(options.mailer, {
      to: user.email,
      userId: user.id,
      token: verificationToken,
      expiresAt,
      kind: 'email-verification',
    });
    return reply.send({ ok: true });
  });

  return app;
}

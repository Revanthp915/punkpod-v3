import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify, { type FastifyInstance } from 'fastify';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { createDatabase } from '../src/db.js';
import {
  authenticatedUser,
  registerAuth,
  type AuthMailMessage,
  type AuthOptions,
} from '../src/auth.js';

interface Harness {
  app: FastifyInstance;
  db: Database.Database;
  directory: string;
}

function harness(options: AuthOptions = {}): Harness {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-auth-'));
  const db = createDatabase(join(directory, 'auth.sqlite'));
  const app = Fastify({ logger: false });
  registerAuth(app, db, { publicOrigin: 'http://localhost', ...options });
  app.get('/api/v1/private', async request => ({ user: authenticatedUser(request) }));
  app.post('/api/v1/private/mutate', async request => ({ user: authenticatedUser(request) }));
  return { app, db, directory };
}

async function closeHarness(value: Harness): Promise<void> {
  await value.app.close();
  value.db.close();
  rmSync(value.directory, { recursive: true, force: true });
}

function cookie(response: { headers: Record<string, unknown> }): string {
  const value = response.headers['set-cookie'];
  const header = Array.isArray(value) ? String(value[0]) : String(value ?? '');
  return header.split(';', 1)[0] ?? '';
}

test('register/login establish a cookie session and ignore arbitrary user headers', async () => {
  const value = harness();
  try {
    const registration = await value.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { name: 'Ada', email: 'ada@example.test', password: 'correct horse battery staple' },
    });
    assert.equal(registration.statusCode, 201);
    assert.equal(registration.json().user.email, 'ada@example.test');
    assert.equal(registration.json().user.emailVerified, false);
    assert.equal(typeof registration.json().csrfToken, 'string');
    assert.equal(registration.json().token, undefined);
    const session = cookie(registration);
    assert.match(String(registration.headers['set-cookie']), /HttpOnly/);
    assert.match(String(registration.headers['set-cookie']), /SameSite=Lax/);

    const noHeaderAuth = await value.app.inject({ method: 'GET', url: '/api/v1/private', headers: { 'x-user-id': 'forged' } });
    assert.equal(noHeaderAuth.statusCode, 401);
    const me = await value.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: session } });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().user.id, registration.json().user.id);
    assert.notEqual(me.json().csrfToken, registration.json().csrfToken);

    const privateResponse = await value.app.inject({ method: 'GET', url: '/api/v1/private', headers: { cookie: session } });
    assert.equal(privateResponse.statusCode, 200);
    assert.equal(privateResponse.json().user.email, 'ada@example.test');

    const login = await value.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'ADA@example.test', password: 'correct horse battery staple' },
    });
    assert.equal(login.statusCode, 200);
    assert.match(String(login.headers['set-cookie']), /HttpOnly/);
  } finally {
    await closeHarness(value);
  }
});

test('state changes require the session csrf token and an allowed origin', async () => {
  const value = harness();
  try {
    const registration = await value.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { name: 'Grace', email: 'grace@example.test', password: 'correct horse battery staple' },
    });
    const session = cookie(registration);
    const csrf = registration.json().csrfToken as string;
    const missingCsrf = await value.app.inject({ method: 'POST', url: '/api/v1/private/mutate', headers: { cookie: session, origin: 'http://localhost' } });
    assert.equal(missingCsrf.statusCode, 403);
    const wrongOrigin = await value.app.inject({ method: 'POST', url: '/api/v1/private/mutate', headers: { cookie: session, origin: 'https://evil.example', 'x-csrf-token': csrf } });
    assert.equal(wrongOrigin.statusCode, 403);
    const valid = await value.app.inject({ method: 'POST', url: '/api/v1/private/mutate', headers: { cookie: session, origin: 'http://localhost', 'x-csrf-token': csrf } });
    assert.equal(valid.statusCode, 200);
  } finally {
    await closeHarness(value);
  }
});

test('demo authentication requires both an option and an explicit flag, and is disabled in production', async () => {
  const development = harness({ allowDemoAuth: true });
  try {
    const withoutFlag = await development.app.inject({ method: 'GET', url: '/api/v1/private', headers: { 'x-user-id': 'demo-a' } });
    assert.equal(withoutFlag.statusCode, 401);
    const withFlag = await development.app.inject({ method: 'GET', url: '/api/v1/private', headers: { 'x-user-id': 'demo-a', 'x-demo-auth': 'true' } });
    assert.equal(withFlag.statusCode, 200);
    assert.equal(withFlag.json().user.id, 'demo-a');
  } finally {
    await closeHarness(development);
  }

  const production = harness({ allowDemoAuth: true, production: true });
  try {
    const response = await production.app.inject({ method: 'GET', url: '/api/v1/private', headers: { 'x-user-id': 'demo-a', 'x-demo-auth': 'true' } });
    assert.equal(response.statusCode, 401);
  } finally {
    await closeHarness(production);
  }
});

test('logout-all and password changes invalidate existing sessions', async () => {
  const value = harness();
  try {
    const registration = await value.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Lin', email: 'lin@example.test', password: 'old password 123' } });
    const firstCookie = cookie(registration);
    const firstCsrf = registration.json().csrfToken as string;
    const second = await value.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'lin@example.test', password: 'old password 123' } });
    const secondCookie = cookie(second);
    const all = await value.app.inject({ method: 'POST', url: '/api/v1/auth/logout-all', headers: { cookie: firstCookie, origin: 'http://localhost', 'x-csrf-token': firstCsrf } });
    assert.equal(all.statusCode, 200);
    assert.equal((await value.app.inject({ method: 'GET', url: '/api/v1/private', headers: { cookie: secondCookie } })).statusCode, 401);

    const login = await value.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'lin@example.test', password: 'old password 123' } });
    const loginCookie = cookie(login);
    const changed = await value.app.inject({
      method: 'POST',
      url: '/api/v1/auth/password/change',
      headers: { cookie: loginCookie, origin: 'http://localhost', 'x-csrf-token': login.json().csrfToken },
      payload: { currentPassword: 'old password 123', newPassword: 'new password 456' },
    });
    assert.equal(changed.statusCode, 200);
    assert.equal((await value.app.inject({ method: 'GET', url: '/api/v1/private', headers: { cookie: loginCookie } })).statusCode, 401);
    assert.equal((await value.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'lin@example.test', password: 'old password 123' } })).statusCode, 401);
    assert.equal((await value.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'lin@example.test', password: 'new password 456' } })).statusCode, 200);
  } finally {
    await closeHarness(value);
  }
});

test('password reset responses are generic and reset tokens are single use', async () => {
  const messages: AuthMailMessage[] = [];
  const value = harness({ mailer: { send: message => { messages.push(message); } } });
  try {
    await value.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Toni', email: 'toni@example.test', password: 'old password 123' } });
    messages.length = 0;
    const unknown = await value.app.inject({ method: 'POST', url: '/api/v1/auth/reset/request', payload: { email: 'missing@example.test' } });
    const known = await value.app.inject({ method: 'POST', url: '/api/v1/auth/reset/request', payload: { email: 'toni@example.test' } });
    assert.deepEqual(unknown.json(), known.json());
    assert.equal(messages.length, 1);
    assert.equal(known.json().token, undefined);
    const reset = await value.app.inject({ method: 'POST', url: '/api/v1/auth/reset/verify', payload: { token: messages[0].token, newPassword: 'reset password 789' } });
    assert.equal(reset.statusCode, 200);
    const reused = await value.app.inject({ method: 'POST', url: '/api/v1/auth/reset/verify', payload: { token: messages[0].token, newPassword: 'another password' } });
    assert.equal(reused.statusCode, 400);
    assert.equal((await value.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'toni@example.test', password: 'reset password 789' } })).statusCode, 200);
  } finally {
    await closeHarness(value);
  }
});

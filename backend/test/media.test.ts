import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify, { type FastifyInstance } from 'fastify';
import { deflateSync } from 'node:zlib';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { createDatabase } from '../src/db.js';
import { authenticatedUser, registerAuth } from '../src/auth.js';
import { registerMedia } from '../src/media.js';

interface Harness {
  app: FastifyInstance;
  db: Database.Database;
  directory: string;
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const kind = Buffer.from(type, 'ascii');
  const result = Buffer.alloc(12 + data.length);
  result.writeUInt32BE(data.length, 0);
  kind.copy(result, 4);
  data.copy(result, 8);
  result.writeUInt32BE(crc32(Buffer.concat([kind, data])), 8 + data.length);
  return result;
}

function onePixelPng(red = 30, green = 90, blue = 180): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  const scanline = Buffer.from([0, red, green, blue, 255]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanline)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function harness(): Harness {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-media-'));
  const db = createDatabase(join(directory, 'media.sqlite'));
  const app = Fastify({ logger: false });
  registerAuth(app, db, { publicOrigin: 'http://localhost' });
  registerMedia(app, db, authenticatedUser, { directory: join(directory, 'private-media') });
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

async function register(value: Harness, email: string): Promise<{ cookie: string; csrf: string }> {
  const response = await value.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: email.split('@')[0], email, password: 'correct horse battery staple' } });
  assert.equal(response.statusCode, 201);
  return { cookie: cookie(response), csrf: response.json().csrfToken as string };
}

test('profile photo upload validates raster PNGs, strips metadata, and returns private bytes', async () => {
  const value = harness();
  try {
    const owner = await register(value, 'owner@example.test');
    const upload = await value.app.inject({
      method: 'PUT',
      url: '/api/v1/profile/photo',
      headers: { cookie: owner.cookie, origin: 'http://localhost', 'x-csrf-token': owner.csrf, 'content-type': 'image/png' },
      payload: onePixelPng(),
    });
    assert.equal(upload.statusCode, 200);
    assert.equal(upload.json().contentType, 'image/png');
    assert.equal(upload.json().width, 1);
    assert.equal(upload.json().height, 1);
    assert.equal(upload.json().photoUrl, '/api/v1/profile/photo');
    const mediaId = upload.json().id as string;
    assert.match(mediaId, /^[0-9a-f-]{36}$/i);

    const download = await value.app.inject({ method: 'GET', url: '/api/v1/profile/photo', headers: { cookie: owner.cookie } });
    assert.equal(download.statusCode, 200);
    assert.equal(download.headers['content-type'], 'image/png');
    assert.deepEqual(download.rawPayload.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    assert.equal(download.rawPayload.includes(Buffer.from('tEXt')), false);
  } finally {
    await closeHarness(value);
  }
});

test('invalid, mismatched, and oversized media are rejected', async () => {
  const value = harness();
  try {
    const owner = await register(value, 'invalid@example.test');
    const invalid = await value.app.inject({
      method: 'PUT',
      url: '/api/v1/profile/photo',
      headers: { cookie: owner.cookie, origin: 'http://localhost', 'x-csrf-token': owner.csrf, 'content-type': 'image/png' },
      payload: Buffer.from('not a png'),
    });
    assert.equal(invalid.statusCode, 400);
    const mismatched = await value.app.inject({
      method: 'PUT',
      url: '/api/v1/profile/photo',
      headers: { cookie: owner.cookie, origin: 'http://localhost', 'x-csrf-token': owner.csrf, 'content-type': 'image/jpeg' },
      payload: Buffer.from('not a jpeg'),
    });
    assert.ok([400, 415].includes(mismatched.statusCode));
    const oversized = await value.app.inject({
      method: 'PUT',
      url: '/api/v1/profile/photo',
      headers: { cookie: owner.cookie, origin: 'http://localhost', 'x-csrf-token': owner.csrf, 'content-type': 'image/png' },
      payload: Buffer.concat([onePixelPng(), Buffer.alloc(2 * 1024 * 1024)]),
    });
    assert.equal(oversized.statusCode, 413);
  } finally {
    await closeHarness(value);
  }
});

test('profile media is owner isolated and delete removes the reference', async () => {
  const value = harness();
  try {
    const owner = await register(value, 'one@example.test');
    const other = await register(value, 'two@example.test');
    const upload = await value.app.inject({
      method: 'PUT',
      url: '/api/v1/profile/photo',
      headers: { cookie: owner.cookie, origin: 'http://localhost', 'x-csrf-token': owner.csrf, 'content-type': 'image/png' },
      payload: onePixelPng(200, 20, 50),
    });
    const mediaId = upload.json().id as string;
    const forbidden = await value.app.inject({ method: 'GET', url: `/api/v1/media/${mediaId}`, headers: { cookie: other.cookie } });
    assert.equal(forbidden.statusCode, 404);
    const deleted = await value.app.inject({ method: 'DELETE', url: '/api/v1/profile/photo', headers: { cookie: owner.cookie, origin: 'http://localhost', 'x-csrf-token': owner.csrf } });
    assert.equal(deleted.statusCode, 200);
    assert.deepEqual(deleted.json(), { ok: true });
    assert.equal((await value.app.inject({ method: 'GET', url: '/api/v1/profile/photo', headers: { cookie: owner.cookie } })).statusCode, 404);
    assert.equal((value.db.prepare('SELECT id FROM media WHERE id=?').get(mediaId) as unknown), undefined);
  } finally {
    await closeHarness(value);
  }
});

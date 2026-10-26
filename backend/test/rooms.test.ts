import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase } from '../src/db.js';
import { registerRooms } from '../src/rooms.js';

type User = { id: string; name?: string; role?: string };

function seedPod(db: ReturnType<typeof createDatabase>, podId: string, users: User[], podType = 'study') {
  const timestamp = new Date().toISOString();
  for (const user of users) db.prepare('INSERT INTO users(id,name,role,created_at) VALUES (?,?,?,?)').run(user.id, user.name || user.id, user.role || 'member', timestamp);
  db.prepare('INSERT INTO pods(id,mode,language,learning_path,pod_type,capacity,invitation_code,created_at) VALUES (?,?,?,?,?,?,?,?)').run(podId, 'Random pod', 'English', 'Computer Science & AI', podType, podType === 'one_to_one' ? 2 : 6, `${podId}-invite`, timestamp);
  for (const user of users) db.prepare('INSERT INTO pod_members(pod_id,user_id,joined_at) VALUES (?,?,?)').run(podId, user.id, timestamp);
}

function makeApp(db: ReturnType<typeof createDatabase>) {
  const app = Fastify({ logger: false });
  registerRooms(app, db, (request) => String((request as { headers?: Record<string, unknown> }).headers?.['x-user-id'] || ''));
  return app;
}

async function withDatabase(run: (db: ReturnType<typeof createDatabase>, app: ReturnType<typeof makeApp>) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-rooms-'));
  const db = createDatabase(join(directory, 'rooms.sqlite'));
  const app = makeApp(db);
  try {
    await run(db, app);
  } finally {
    await app.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const headers = (userId: string) => ({ 'x-user-id': userId });

test('RTC join, presence, signalling, stale recipients, membership and capacity are bounded', async () => {
  await withDatabase(async (db, app) => {
    const users = Array.from({ length: 7 }, (_, index) => ({ id: `rtc-${index + 1}` }));
    seedPod(db, 'study-room', users);
    const outsider = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/join', headers: headers('outsider'), payload: {} });
    assert.equal(outsider.statusCode, 403);

    const first = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/join', headers: headers('rtc-1'), payload: { connectionId: 'first' } });
    const second = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/join', headers: headers('rtc-2'), payload: { connectionId: 'second' } });
    assert.equal(first.statusCode, 201);
    assert.equal(second.statusCode, 201);
    const firstSession = first.json();
    const secondSession = second.json();
    assert.equal(secondSession.participants[0].sessionId, firstSession.sessionId);

    const presence = await app.inject({ method: 'GET', url: `/api/v1/pods/study-room/rtc/events?sessionId=${firstSession.sessionId}&token=${firstSession.token}&after=0`, headers: headers('rtc-1') });
    assert.equal(presence.statusCode, 200);
    assert.equal(presence.json().events[0].type, 'participant.joined');
    const signal = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/signal', headers: headers('rtc-1'), payload: { sessionId: firstSession.sessionId, token: firstSession.token, toSessionId: secondSession.sessionId, type: 'offer', payload: { type: 'offer', sdp: 'v=0\r\n' } } });
    assert.equal(signal.statusCode, 201);
    const endOfCandidates = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/signal', headers: headers('rtc-1'), payload: { sessionId: firstSession.sessionId, token: firstSession.token, toSessionId: secondSession.sessionId, type: 'ice-candidate', payload: null } });
    assert.equal(endOfCandidates.statusCode, 201);
    const received = await app.inject({ method: 'GET', url: `/api/v1/pods/study-room/rtc/events?sessionId=${secondSession.sessionId}&token=${secondSession.token}&after=0`, headers: headers('rtc-2') });
    assert.equal(received.statusCode, 200);
    assert.equal(received.json().events.some((event: { signalType?: string }) => event.signalType === 'offer'), true);

    const left = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/leave', headers: headers('rtc-2'), payload: { sessionId: secondSession.sessionId, token: secondSession.token } });
    assert.equal(left.statusCode, 200);
    const stale = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/signal', headers: headers('rtc-1'), payload: { sessionId: firstSession.sessionId, token: firstSession.token, toSessionId: secondSession.sessionId, type: 'answer', payload: { type: 'answer', sdp: 'v=0\r\n' } } });
    assert.equal(stale.statusCode, 404);

    for (let index = 3; index <= 6; index += 1) {
      const joined = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/join', headers: headers(`rtc-${index}`), payload: { connectionId: `connection-${index}` } });
      assert.equal(joined.statusCode, 201);
    }
    const rejoined = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/join', headers: headers('rtc-2'), payload: { connectionId: 'second' } });
    assert.equal(rejoined.statusCode, 201);
    const seventh = await app.inject({ method: 'POST', url: '/api/v1/pods/study-room/rtc/join', headers: headers('rtc-7'), payload: { connectionId: 'seventh' } });
    assert.equal(seventh.statusCode, 409);
  });
});

test('RTC heartbeat TTL removes stale presence and one-to-one capacity is two', async () => {
  const previousTtl = process.env.RTC_PRESENCE_TTL_MS;
  process.env.RTC_PRESENCE_TTL_MS = '40';
  try {
    await withDatabase(async (db, app) => {
      seedPod(db, 'one-room', [{ id: 'one-1' }, { id: 'one-2' }, { id: 'one-3' }], 'one_to_one');
      const first = await app.inject({ method: 'POST', url: '/pods/one-room/rtc/join', headers: headers('one-1'), payload: {} });
      const second = await app.inject({ method: 'POST', url: '/pods/one-room/rtc/join', headers: headers('one-2'), payload: {} });
      assert.equal(first.statusCode, 201);
      assert.equal(second.statusCode, 201);
      const tooMany = await app.inject({ method: 'POST', url: '/pods/one-room/rtc/join', headers: headers('one-3'), payload: {} });
      assert.equal(tooMany.statusCode, 409);
      await new Promise(resolve => setTimeout(resolve, 100));
      const expired = await app.inject({ method: 'POST', url: '/pods/one-room/rtc/heartbeat', headers: headers('one-1'), payload: { sessionId: first.json().sessionId, token: first.json().token } });
      assert.equal(expired.statusCode, 401);
    });
  } finally {
    if (previousTtl === undefined) delete process.env.RTC_PRESENCE_TTL_MS;
    else process.env.RTC_PRESENCE_TTL_MS = previousTtl;
  }
});

test('reports are membership-scoped, deduplicated, private to reporters, and decisions validate atomically', async () => {
  await withDatabase(async (db, app) => {
    seedPod(db, 'moderation-room', [{ id: 'reporter' }, { id: 'target' }, { id: 'admin', role: 'admin' }]);
    const outsider = await app.inject({ method: 'POST', url: '/api/v1/reports', headers: headers('outsider'), payload: { podId: 'moderation-room', reportedUserId: 'target', reason: 'spam' } });
    assert.equal(outsider.statusCode, 403);
    const report = await app.inject({ method: 'POST', url: '/api/v1/reports', headers: { ...headers('reporter'), 'idempotency-key': 'report-once' }, payload: { podId: 'moderation-room', reportedUserId: 'target', reason: 'spam', details: 'Repeated unsolicited links' } });
    assert.equal(report.statusCode, 201);
    const duplicate = await app.inject({ method: 'POST', url: '/api/v1/reports', headers: { ...headers('reporter'), 'idempotency-key': 'report-once' }, payload: { podId: 'moderation-room', reportedUserId: 'target', reason: 'spam', details: 'Repeated unsolicited links' } });
    assert.equal(duplicate.statusCode, 200);
    assert.equal(duplicate.json().id, report.json().id);
    const noKeyFirst = await app.inject({ method: 'POST', url: '/api/v1/reports', headers: headers('reporter'), payload: { podId: 'moderation-room', reportedUserId: 'target', reason: 'harassment', details: 'Repeated unwanted contact' } });
    const noKeyDuplicate = await app.inject({ method: 'POST', url: '/api/v1/reports', headers: headers('reporter'), payload: { podId: 'moderation-room', reportedUserId: 'target', reason: 'harassment', details: 'Repeated unwanted contact' } });
    assert.equal(noKeyFirst.statusCode, 201);
    assert.equal(noKeyDuplicate.statusCode, 200);
    assert.equal(noKeyDuplicate.json().id, noKeyFirst.json().id);
    const mine = await app.inject({ method: 'GET', url: '/api/v1/reports/mine', headers: headers('reporter') });
    assert.equal(mine.statusCode, 200);
    assert.equal('reportedUserId' in mine.json()[0], false);

    const unauthorized = await app.inject({ method: 'GET', url: '/api/v1/admin/reports', headers: headers('reporter') });
    assert.equal(unauthorized.statusCode, 403);
    const invalid = await app.inject({ method: 'PATCH', url: `/api/v1/admin/reports/${report.json().id}`, headers: headers('admin'), payload: { decision: 'restricted', durationDays: 0 } });
    assert.equal(invalid.statusCode, 400);
    assert.equal((db.prepare('SELECT status FROM reports WHERE id=?').get(report.json().id) as { status: string }).status, 'open');
    assert.equal((db.prepare('SELECT COUNT(*) as count FROM moderation_actions').get() as { count: number }).count, 0);
    const decided = await app.inject({ method: 'PATCH', url: `/api/v1/admin/reports/${report.json().id}`, headers: headers('admin'), payload: { decision: 'restricted', durationDays: 2, note: 'Keep the room safe' } });
    assert.equal(decided.statusCode, 200);
    const blocked = await app.inject({ method: 'POST', url: '/api/v1/pods/moderation-room/rtc/join', headers: headers('target'), payload: {} });
    assert.equal(blocked.statusCode, 403);
  });
});

test('account appeals are owned by the suspended user and reviewer-only', async () => {
  await withDatabase(async (db, app) => {
    seedPod(db, 'appeal-room', [{ id: 'appeal-admin', role: 'admin' }, { id: 'suspended' }, { id: 'other' }]);
    const created = await app.inject({ method: 'POST', url: '/api/v1/admin/users/suspended/suspension', headers: headers('appeal-admin'), payload: { scope: 'account', durationDays: 2, reason: 'Evidence review' } });
    assert.equal(created.statusCode, 201);
    const suspensionId = created.json().id;
    const appeal = await app.inject({ method: 'POST', url: '/api/v1/appeals', headers: headers('suspended'), payload: { suspensionId, reason: 'I would like this reviewed' } });
    assert.equal(appeal.statusCode, 201);
    const otherMine = await app.inject({ method: 'GET', url: '/api/v1/appeals/mine', headers: headers('other') });
    assert.deepEqual(otherMine.json(), []);
    const otherSubmit = await app.inject({ method: 'POST', url: '/api/v1/appeals', headers: headers('other'), payload: { suspensionId, reason: 'not mine' } });
    assert.equal(otherSubmit.statusCode, 404);
    const adminAppeals = await app.inject({ method: 'GET', url: '/api/v1/admin/appeals', headers: headers('appeal-admin') });
    assert.equal(adminAppeals.statusCode, 200);
    assert.equal(adminAppeals.json()[0].userId, 'suspended');
    const approved = await app.inject({ method: 'PATCH', url: `/api/v1/admin/appeals/${appeal.json().id}`, headers: headers('appeal-admin'), payload: { decision: 'approved', note: 'Reviewed' } });
    assert.equal(approved.statusCode, 200);
    assert.equal((db.prepare('SELECT revoked_at as revokedAt FROM account_suspensions WHERE id=?').get(suspensionId) as { revokedAt: string | null }).revokedAt !== null, true);
  });
});

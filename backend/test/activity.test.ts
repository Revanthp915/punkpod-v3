import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import type Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDatabase } from '../src/db.js';
import { registerActivity } from '../src/activity.js';
import { periodBounds } from '../src/statistics.js';

async function withActivity(run: (app: ReturnType<typeof Fastify>, db: Database.Database) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-activity-'));
  const db = createDatabase(join(directory, 'activity.sqlite'));
  const app = Fastify({ logger: false });
  registerActivity(app, db, request => String(request.headers['x-user-id'] || 'demo-user'));
  try {
    await run(app, db);
  } finally {
    await app.close();
    if (db.open) db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const headers = (userId: string) => ({ 'x-user-id': userId });

const activityPeriodFixtures = [
  {
    period: 'today',
    startDate: '2026-10-20',
    endDate: '2026-10-21',
    startAt: '2026-10-19T18:30:00Z',
    endAt: '2026-10-20T18:30:00Z',
    completedEndedAt: '2026-10-19T18:55:00Z',
    incompleteStartedAt: '2026-10-20T10:00:00Z',
    incompleteEndedAt: '2026-10-20T10:10:00Z',
    outsideEndedAt: '2026-10-20T18:31:00Z',
  },
  {
    period: 'week',
    startDate: '2026-10-19',
    endDate: '2026-10-26',
    startAt: '2026-10-18T18:30:00Z',
    endAt: '2026-10-25T18:30:00Z',
    completedEndedAt: '2026-10-18T18:55:00Z',
    incompleteStartedAt: '2026-10-21T10:00:00Z',
    incompleteEndedAt: '2026-10-21T10:10:00Z',
    outsideEndedAt: '2026-10-25T18:31:00Z',
  },
  {
    period: 'month',
    startDate: '2026-10-01',
    endDate: '2026-11-01',
    startAt: '2026-09-30T18:30:00Z',
    endAt: '2026-10-31T18:30:00Z',
    completedEndedAt: '2026-09-30T18:55:00Z',
    incompleteStartedAt: '2026-10-15T10:00:00Z',
    incompleteEndedAt: '2026-10-15T10:10:00Z',
    outsideEndedAt: '2026-10-31T18:31:00Z',
  },
] as const;

test('canonical tasks are owned, idempotent, period-filterable, and emit one genuine completion event', async () => {
  await withActivity(async app => {
    const created = await app.inject({ method: 'POST', url: '/api/v1/tasks', headers: headers('alice'), payload: { title: 'Electrostatics', period: 'This Week', clientEventId: 'task-create-1' } });
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().period, 'week');
    assert.equal(created.json().completed, 0);
    assert.match(created.json().dateBucket, /^\d{4}-\d{2}-\d{2}$/);

    const retry = await app.inject({ method: 'POST', url: '/api/v1/tasks', headers: headers('alice'), payload: { title: 'Electrostatics', period: 'weekly', clientEventId: 'task-create-1' } });
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.json().id, created.json().id);
    const conflict = await app.inject({ method: 'POST', url: '/api/v1/tasks', headers: headers('alice'), payload: { title: 'Different', period: 'week', clientEventId: 'task-create-1' } });
    assert.equal(conflict.statusCode, 409);

    const forbidden = await app.inject({ method: 'PATCH', url: `/api/v1/tasks/${created.json().id}`, headers: headers('bob'), payload: { completed: true } });
    assert.equal(forbidden.statusCode, 404);
    const complete = await app.inject({ method: 'PATCH', url: `/api/v1/tasks/${created.json().id}`, headers: headers('alice'), payload: { completed: true } });
    assert.equal(complete.statusCode, 200);
    assert.equal(complete.json().completed, 1);
    assert.equal(typeof complete.json().completedAt, 'string');
    const repeat = await app.inject({ method: 'PATCH', url: `/api/v1/tasks/${created.json().id}`, headers: headers('alice'), payload: { completed: true } });
    assert.equal(repeat.statusCode, 200);
    assert.equal(repeat.json().completedAt, complete.json().completedAt);

    const awards = await app.inject({ method: 'GET', url: '/api/v1/achievements', headers: headers('alice') });
    assert.equal(awards.statusCode, 200);
    assert.deepEqual(awards.json().map((award: { key: string }) => award.key), ['first-task']);
    const week = await app.inject({ method: 'GET', url: '/api/v1/tasks?period=weekly', headers: headers('alice') });
    assert.equal(week.json().length, 1);
    const other = await app.inject({ method: 'GET', url: '/api/v1/tasks', headers: headers('bob') });
    assert.deepEqual(other.json(), []);
  });
});

test('canonical sessions preserve exact seconds, enforce ownership and deduplicate client events', async () => {
  await withActivity(async app => {
    const task = await app.inject({ method: 'POST', url: '/api/v1/tasks', headers: headers('alice'), payload: { title: 'Task' } });
    const payload = {
      startedAt: '2026-10-19T10:00:00Z',
      endedAt: '2026-10-19T10:12:10Z',
      activeSeconds: 721.5,
      plannedSeconds: 1500,
      status: 'incomplete',
      mode: 'pomodoro',
      taskId: task.json().id,
      clientEventId: 'session-1',
    };
    const saved = await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload });
    assert.equal(saved.statusCode, 201);
    assert.equal(saved.json().activeSeconds, 721.5);
    assert.equal(saved.json().status, 'incomplete');
    assert.equal(saved.json().mode, 'pomodoro');
    const retry = await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload });
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.json().id, saved.json().id);
    const changed = await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload: { ...payload, activeSeconds: 720 } });
    assert.equal(changed.statusCode, 409);

    const missingId = await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload: { ...payload, clientEventId: undefined } });
    assert.equal(missingId.statusCode, 400);
    const tooLong = await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload: { ...payload, clientEventId: 'session-2', activeSeconds: 1500, status: 'completed' } });
    assert.equal(tooLong.statusCode, 400);
    const wrongTask = await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('bob'), payload: { ...payload, clientEventId: 'session-bob' } });
    assert.equal(wrongTask.statusCode, 400);

    const completed = await app.inject({
      method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'),
      payload: { startedAt: '2026-10-20T04:00:00Z', endedAt: '2026-10-20T04:25:00Z', activeSeconds: 1500, plannedSeconds: 1500, status: 'completed', mode: 'standard', clientEventId: 'session-3' },
    });
    assert.equal(completed.statusCode, 201);
    const awards = await app.inject({ method: 'GET', url: '/api/v1/achievements', headers: headers('alice') });
    assert.deepEqual(awards.json().map((award: { key: string }) => award.key), ['first-focus']);
  });
});

test('IST period boundaries, statistics distributions, preferences, and streaks are canonical', async () => {
  assert.equal(periodBounds('week', '2024-02-29T12:00:00Z').startDate, '2024-02-26');
  assert.equal(periodBounds('month', '2024-02-29T12:00:00Z').endDate, '2024-03-01');
  assert.equal(periodBounds('month', '2026-12-31T12:00:00Z').endDate, '2027-01-01');
  await withActivity(async app => {
    const preference = await app.inject({ method: 'PUT', url: '/api/v1/preferences', headers: headers('alice'), payload: { version: 2, settings: { shortBreak: 7, pomodoroIntervals: 3, explicitFocus: false }, dailyGoalMinutes: 90 } });
    assert.equal(preference.statusCode, 200);
    assert.equal(preference.json().version, 2);
    assert.equal(preference.json().timerSettings.shortBreak, 7);
    assert.equal(preference.json().dailyGoalSeconds, 5400);
    const invalid = await app.inject({ method: 'PUT', url: '/api/v1/preferences', headers: headers('alice'), payload: { version: 1, timerSettings: { lunch: 0 } } });
    assert.equal(invalid.statusCode, 400);

    const task = await app.inject({ method: 'POST', url: '/api/v1/tasks', headers: headers('alice'), payload: { title: 'Stats task', period: 'week', dateBucket: '2026-10-20' } });
    await app.inject({ method: 'PATCH', url: `/api/v1/tasks/${task.json().id}`, headers: headers('alice'), payload: { completed: true } });
    await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload: { startedAt: '2026-10-19T18:30:00Z', endedAt: '2026-10-19T19:00:00Z', activeSeconds: 1800, plannedSeconds: 1800, status: 'completed', mode: 'pomodoro', taskId: task.json().id, clientEventId: 'stats-1' } });
    await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload: { startedAt: '2026-10-19T19:00:00Z', endedAt: '2026-10-19T19:10:00Z', activeSeconds: 600, plannedSeconds: 600, status: 'completed', mode: 'standard', kind: 'break', breakCategory: 'short', clientEventId: 'stats-2' } });
    await app.inject({ method: 'POST', url: '/api/v1/focus-sessions', headers: headers('alice'), payload: { startedAt: '2026-10-18T18:30:00Z', endedAt: '2026-10-18T18:40:00Z', activeSeconds: 600, plannedSeconds: 600, status: 'completed', mode: 'standard', clientEventId: 'stats-3' } });
    const stats = await app.inject({ method: 'GET', url: '/api/v1/focus-stats?period=week&asOf=2026-10-20T12:00:00Z', headers: headers('alice') });
    assert.equal(stats.statusCode, 200);
    assert.equal(stats.json().focusSeconds, 2400);
    assert.equal(stats.json().breakSeconds, 600);
    assert.equal(stats.json().pomodoroSeconds, 1800);
    assert.equal(stats.json().breakCompleted, 1);
    assert.equal(stats.json().taskTotals.completed, 1);
    assert.equal(stats.json().taskTotals.completionCount, 1);
    assert.equal(stats.json().taskDistribution[0].taskId, task.json().id);
    assert.equal(stats.json().streak.current, 2);
    assert.equal(stats.json().perDay.some((day: { activeSeconds: number }) => day.activeSeconds === 2400), true);
  });
});

for (const fixture of activityPeriodFixtures) {
  test(`study-room activity persists and aggregates for ${fixture.period} at IST boundaries`, async () => {
    await withActivity(async (app, db) => {
      const task = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: headers('alice'),
        payload: {
          title: `${fixture.period} activity task`,
          period: fixture.period,
          dateBucket: fixture.startDate,
          clientEventId: `activity-${fixture.period}-task`,
        },
      });
      assert.equal(task.statusCode, 201);

      const completedTask = await app.inject({
        method: 'PATCH',
        url: `/api/v1/tasks/${task.json().id}`,
        headers: headers('alice'),
        payload: { completed: true },
      });
      assert.equal(completedTask.statusCode, 200);
      assert.equal(completedTask.json().completed, 1);
      assert.equal(typeof completedTask.json().completedAt, 'string');

      const persistedTask = await app.inject({
        method: 'GET',
        url: `/api/v1/tasks/${task.json().id}`,
        headers: headers('alice'),
      });
      assert.equal(persistedTask.statusCode, 200);
      assert.equal(persistedTask.json().completed, 1);

      const completedSession = await app.inject({
        method: 'POST',
        url: '/api/v1/focus-sessions',
        headers: headers('alice'),
        payload: {
          startedAt: fixture.startAt,
          endedAt: fixture.completedEndedAt,
          kind: 'focus',
          activeSeconds: 1500,
          plannedSeconds: 1500,
          status: 'completed',
          mode: 'pomodoro',
          taskId: task.json().id,
          clientEventId: `activity-${fixture.period}-completed`,
        },
      });
      assert.equal(completedSession.statusCode, 201);
      assert.equal(completedSession.json().status, 'completed');

      const incompleteSession = await app.inject({
        method: 'POST',
        url: '/api/v1/focus-sessions',
        headers: headers('alice'),
        payload: {
          startedAt: fixture.incompleteStartedAt,
          endedAt: fixture.incompleteEndedAt,
          kind: 'focus',
          activeSeconds: 600,
          plannedSeconds: 1500,
          status: 'incomplete',
          mode: 'standard',
          taskId: task.json().id,
          clientEventId: `activity-${fixture.period}-incomplete`,
        },
      });
      assert.equal(incompleteSession.statusCode, 201);
      assert.equal(incompleteSession.json().status, 'incomplete');

      // This record begins at the exclusive end boundary and must be persisted
      // without contributing to the selected period.
      const outsideSession = await app.inject({
        method: 'POST',
        url: '/api/v1/focus-sessions',
        headers: headers('alice'),
        payload: {
          startedAt: fixture.endAt,
          endedAt: fixture.outsideEndedAt,
          kind: 'focus',
          activeSeconds: 60,
          plannedSeconds: 600,
          status: 'incomplete',
          mode: 'standard',
          clientEventId: `activity-${fixture.period}-outside`,
        },
      });
      assert.equal(outsideSession.statusCode, 201);

      const persistedSessions = await app.inject({ method: 'GET', url: '/api/v1/focus-sessions', headers: headers('alice') });
      assert.equal(persistedSessions.statusCode, 200);
      assert.equal(persistedSessions.json().length, 3);
      assert.deepEqual(
        persistedSessions.json().map((session: { clientEventId: string; status: string }) => [session.clientEventId, session.status]),
        [
          [`activity-${fixture.period}-outside`, 'incomplete'],
          [`activity-${fixture.period}-incomplete`, 'incomplete'],
          [`activity-${fixture.period}-completed`, 'completed'],
        ],
      );

      const eventRows = db.prepare('SELECT event_type as eventType,entity_id as entityId FROM activity_events WHERE user_id=? ORDER BY event_type').all('alice') as Array<{ eventType: string; entityId: string }>;
      assert.deepEqual(eventRows, [
        { eventType: 'focus_completed', entityId: completedSession.json().id },
        { eventType: 'task_completed', entityId: task.json().id },
      ]);

      const stats = await app.inject({
        method: 'GET',
        url: `/api/v1/focus-stats?period=${fixture.period}&asOf=2026-10-20T12:00:00Z`,
        headers: headers('alice'),
      });
      assert.equal(stats.statusCode, 200);
      const body = stats.json();
      assert.equal(body.timeZone, 'Asia/Kolkata');
      assert.equal(body.startDate, fixture.startDate);
      assert.equal(body.endDate, fixture.endDate);
      assert.equal(body.startAt, new Date(fixture.startAt).toISOString());
      assert.equal(body.endAt, new Date(fixture.endAt).toISOString());
      assert.equal(body.focusSeconds, 2100);
      assert.equal(body.completedFocusSessions, 1);
      assert.equal(body.incompleteFocusSessions, 1);
      assert.equal(body.totalSessions, 2);
      assert.deepEqual(body.taskTotals, { total: 1, completed: 1, incomplete: 0, completionCount: 1 });
      assert.equal(body.taskDistribution.length, 1);
      assert.equal(body.taskDistribution[0].taskId, task.json().id);
      assert.equal(body.taskDistribution[0].activeSeconds, 2100);
      assert.equal(body.taskDistribution[0].completedSessions, 1);
      assert.equal(body.taskDistribution[0].incompleteSessions, 1);
      assert.equal(
        body.perDay.find((day: { date: string }) => day.date === fixture.startDate).activeSeconds,
        fixture.period === 'today' ? 2100 : 1500,
      );
    });
  });
}

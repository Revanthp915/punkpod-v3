import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/server.js';
import { createDatabase } from '../src/db.js';

async function withApp(run: (app: ReturnType<typeof buildApp>) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-tasks-'));
  const app = buildApp(createDatabase(join(directory, 'test.sqlite')));
  try {
    await run(app);
  } finally {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const task = (app: ReturnType<typeof buildApp>, payload: Record<string, unknown>, userId = 'task-user') => app.inject({
  method: 'POST',
  url: '/api/v1/tasks',
  headers: { 'x-user-id': userId, 'x-demo-auth': 'true' },
  payload,
});

test('new and migrated tasks default to today, while list filtering supports each period', async () => {
  await withApp(async app => {
    const today = await task(app, { title: 'Today task' });
    const week = await task(app, { title: 'Week task', period: 'This Week' });
    const month = await task(app, { title: 'Month task', period: 'monthly' });
    assert.equal(today.statusCode, 201);
    assert.equal(today.json().period, 'today');
    assert.equal(week.json().period, 'week');
    assert.equal(month.json().period, 'month');

     const todayTasks = await app.inject({ method: 'GET', url: '/api/v1/tasks?period=today', headers: { 'x-user-id': 'task-user', 'x-demo-auth': 'true' } });
    assert.deepEqual(todayTasks.json().map((item: { title: string }) => item.title), ['Today task']);
     const weekTasks = await app.inject({ method: 'GET', url: '/api/v1/tasks?period=week', headers: { 'x-user-id': 'task-user', 'x-demo-auth': 'true' } });
    assert.deepEqual(weekTasks.json().map((item: { title: string }) => item.title), ['Week task']);
     const allTasks = await app.inject({ method: 'GET', url: '/api/v1/tasks', headers: { 'x-user-id': 'task-user', 'x-demo-auth': 'true' } });
    assert.equal(allTasks.json().length, 3);
  });
});

test('migration assigns today to tasks from the pre-period schema', () => {
  const directory = mkdtempSync(join(tmpdir(), 'punkpod-task-migration-'));
  const file = join(directory, 'legacy.sqlite');
  const legacy = new Database(file);
  legacy.exec('CREATE TABLE schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  legacy.exec(readFileSync(new URL('../migrations/001_initial.sql', import.meta.url), 'utf8'));
  legacy.prepare('INSERT INTO schema_migrations(name, applied_at) VALUES (?, ?)').run('001_initial.sql', new Date().toISOString());
  legacy.prepare('INSERT INTO users(id,name,created_at) VALUES (?,?,?)').run('legacy-user', 'Legacy member', new Date().toISOString());
  legacy.prepare('INSERT INTO tasks(id,user_id,title,created_at) VALUES (?,?,?,?)').run('legacy-task', 'legacy-user', 'Legacy task', new Date().toISOString());
  legacy.close();

  const migrated = createDatabase(file);
  try {
    assert.equal((migrated.prepare('SELECT period FROM tasks WHERE id=?').get('legacy-task') as { period: string }).period, 'today');
  } finally {
    migrated.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('task create and update reject unsupported periods', async () => {
  await withApp(async app => {
    const invalidCreate = await task(app, { title: 'Invalid', period: 'tomorrow' });
    assert.equal(invalidCreate.statusCode, 400);

    const created = await task(app, { title: 'Valid' });
    const invalidUpdate = await app.inject({
      method: 'PATCH',
      url: `/api/v1/tasks/${created.json().id}`,
       headers: { 'x-user-id': 'task-user', 'x-demo-auth': 'true' },
      payload: { period: 'year' },
    });
    assert.equal(invalidUpdate.statusCode, 400);
  });
});

test('completed state is stored independently for each task and period can be updated', async () => {
  await withApp(async app => {
    const first = await task(app, { title: 'First' });
    const second = await task(app, { title: 'Second' });
    const update = await app.inject({
      method: 'PATCH',
      url: `/api/v1/tasks/${first.json().id}`,
       headers: { 'x-user-id': 'task-user', 'x-demo-auth': 'true' },
      payload: { completed: true, period: 'week' },
    });
    assert.equal(update.statusCode, 200);
    assert.equal(update.json().completed, 1);
    assert.equal(update.json().period, 'week');

     const list = await app.inject({ method: 'GET', url: '/api/v1/tasks', headers: { 'x-user-id': 'task-user', 'x-demo-auth': 'true' } });
    const byTitle = Object.fromEntries(list.json().map((item: { title: string; completed: number }) => [item.title, item]));
    assert.equal(byTitle.First.completed, 1);
    assert.equal(byTitle.Second.completed, 0);
    assert.equal(second.json().completed, 0);
  });
});

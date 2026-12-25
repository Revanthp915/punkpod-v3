import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { BREAK_CATEGORIES, parseCompletedSession } from './focus.js';
import { id, now } from './db.js';
import {
  ACTIVITY_TIME_ZONE,
  aggregateActivity,
  aggregateFocusCalendar,
  activityDate,
  normalizeActivityPeriod,
  type ActivityEvent,
  type ActivitySession,
  type ActivityTask,
} from './statistics.js';

type Body = Record<string, unknown>;
type RequestLike = { body?: unknown; query?: unknown; params?: unknown };
type CurrentUser = (request: any) => string;

const TASK_PERIOD_ERROR = { error: 'period must be Today, This Week, or This Month' };
const SESSION_PERIOD_ERROR = { error: 'period must be today, week, or month' };
const MAX_TEXT = 2000;
const MAX_PLAN_SECONDS = 24 * 60 * 60;
const WALL_CLOCK_TOLERANCE_SECONDS = 2;
const DEFAULT_DAILY_GOAL_SECONDS = 60 * 60;

const DEFAULT_TIMER_SETTINGS = {
  focus: 60,
  pomodoro: 25,
  shortBreak: 10,
  longBreak: 20,
  breakfast: 30,
  lunch: 45,
  dinner: 45,
  snack: 15,
  rest: 10,
  custom: 20,
  pomodoroIntervals: 4,
} as const;

const text = (value: unknown, fallback = '') => typeof value === 'string' ? value.trim() : fallback;

function bodyOf(request: RequestLike) {
  return request.body && typeof request.body === 'object' && !Array.isArray(request.body)
    ? request.body as Body
    : {};
}

function queryOf(request: RequestLike) {
  return request.query && typeof request.query === 'object' && !Array.isArray(request.query)
    ? request.query as Body
    : {};
}

function paramsOf(request: RequestLike) {
  return request.params && typeof request.params === 'object' && !Array.isArray(request.params)
    ? request.params as Body
    : {};
}

function wholeNumber(value: unknown) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function secondsNumber(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function bool(value: unknown) {
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  return null;
}

function validDate(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const input = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [year, month, day] = input.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
  }
  return Number.isFinite(Date.parse(input));
}

function normalizeDateBucket(value: unknown, fallback: unknown) {
  if (value !== undefined && value !== null && text(value)) {
    const candidate = text(value);
    if (!validDate(candidate)) return null;
    return activityDate(candidate);
  }
  if (fallback !== undefined && fallback !== null && text(fallback)) {
    return activityDate(text(fallback));
  }
  return activityDate(new Date());
}

function normalizePeriod(value: unknown, fallback: 'today' | 'week' | 'month' | 'last7' = 'today') {
  if (value === undefined) return fallback;
  if (value === null || text(value) === '') return null;
  return normalizeActivityPeriod(value);
}

function metadataValue(value: unknown, fallback: string | null = null) {
  if (value === undefined) return fallback;
  if (value === null) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  return String(value);
}

function clientEventId(value: unknown) {
  const result = text(value);
  return result && result.length <= 200 ? result : null;
}

function taskFromRow(row: any): ActivityTask & Record<string, unknown> {
  return {
    id: String(row.id),
    userId: row.userId ?? row.user_id,
    title: row.title,
    metadata: row.metadata ?? null,
    completed: Number(row.completed) ? 1 : 0,
    dueDate: row.dueDate ?? row.due_date ?? null,
    period: row.period ?? 'today',
    dateBucket: row.dateBucket ?? row.date_bucket ?? null,
    completedAt: row.completedAt ?? row.completed_at ?? null,
    createdAt: row.createdAt ?? row.created_at ?? null,
    position: row.position === null || row.position === undefined ? null : Number(row.position),
    clientEventId: row.clientEventId ?? row.client_event_id ?? null,
  };
}

function sessionFromRow(row: any): ActivitySession & Record<string, unknown> {
  const active = row.activeSeconds ?? row.active_seconds;
  const planned = row.plannedSeconds ?? row.planned_seconds;
  return {
    id: String(row.id),
    userId: row.userId ?? row.user_id,
    startedAt: row.startedAt ?? row.started_at,
    endedAt: row.endedAt ?? row.ended_at,
    kind: row.kind,
    breakCategory: row.breakCategory ?? row.break_category ?? null,
    activeSeconds: active === null || active === undefined ? (Number(row.minutes || 0) * 60) : Number(active),
    plannedSeconds: planned === null || planned === undefined ? (Number(row.minutes || 0) * 60) : Number(planned),
    status: row.status ?? (row.minutes ? 'completed' : 'incomplete'),
    mode: row.mode ?? 'standard',
    taskId: row.taskId ?? row.task_id ?? null,
    clientEventId: row.clientEventId ?? row.client_event_id ?? null,
    minutes: row.minutes ?? null,
  };
}

function sessionResponse(row: any, legacy = false) {
  const mapped = sessionFromRow(row);
  const activeSeconds = Number(mapped.activeSeconds ?? 0);
  const plannedSeconds = Number(mapped.plannedSeconds ?? activeSeconds);
  return {
    id: mapped.id,
    userId: mapped.userId,
    startedAt: mapped.startedAt,
    endedAt: mapped.endedAt,
    kind: mapped.kind === 'break' ? 'break' : 'focus',
    breakCategory: mapped.breakCategory ?? null,
    activeSeconds,
    plannedSeconds,
    status: mapped.status === 'incomplete' ? 'incomplete' : 'completed',
    mode: mapped.mode === 'pomodoro' ? 'pomodoro' : 'standard',
    taskId: mapped.taskId ?? null,
    clientEventId: mapped.clientEventId ?? null,
    // Kept for callers that still render whole-minute labels.  The canonical
    // values above remain exact seconds and are never reconstructed from this.
    minutes: Math.floor(activeSeconds / 60),
    ...(legacy ? { legacy: true, source: 'legacy-minutes' } : {}),
  };
}

function taskResponse(row: any) {
  const task = taskFromRow(row) as any;
  return {
    id: task.id,
    userId: task.userId,
    title: task.title,
    metadata: task.metadata ?? null,
    completed: Number(task.completed) ? 1 : 0,
    dueDate: task.dueDate ?? null,
    period: task.period ?? 'today',
    dateBucket: task.dateBucket ?? activityDate(task.createdAt) ?? activityDate(new Date()),
    completedAt: task.completedAt ?? null,
    createdAt: task.createdAt,
    position: task.position ?? 0,
    ...(task.clientEventId ? { clientEventId: task.clientEventId } : {}),
  };
}

function ensureUser(db: Database.Database, userId: string) {
  db.prepare('INSERT INTO users(id,name,created_at) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING')
    .run(userId, 'PunkPod member', now());
}

function ownedTask(db: Database.Database, userId: string, taskId: string) {
  return db.prepare('SELECT id,user_id as userId,title,metadata,completed,due_date as dueDate,period,date_bucket as dateBucket,completed_at as completedAt,created_at as createdAt,position,client_event_id as clientEventId FROM tasks WHERE id=? AND user_id=?')
    .get(taskId, userId) as any;
}

function awardForEvent(db: Database.Database, userId: string, eventId: string, eventType: string, occurredAt: string) {
  const awardKey = eventType === 'focus_completed' ? 'first-focus' : eventType === 'task_completed' ? 'first-task' : null;
  if (!awardKey) return;
  db.prepare('INSERT OR IGNORE INTO achievement_awards(id,user_id,award_key,source_event_id,metadata,awarded_at) VALUES (?,?,?,?,?,?)')
    .run(id(), userId, awardKey, eventId, null, occurredAt);
}

function recordActivityEvent(db: Database.Database, userId: string, eventType: string, entityId: string, occurredAt: string) {
  const eventId = id();
  const result = db.prepare('INSERT OR IGNORE INTO activity_events(id,user_id,event_type,entity_id,occurred_at,created_at) VALUES (?,?,?,?,?,?)')
    .run(eventId, userId, eventType, entityId, occurredAt, now());
  if (result.changes) awardForEvent(db, userId, eventId, eventType, occurredAt);
  return result.changes > 0 ? eventId : null;
}

function sessionPayloadMatches(row: any, value: {
  startedAt: string;
  endedAt: string;
  kind: 'focus' | 'break';
  breakCategory: string | null;
  activeSeconds: number;
  plannedSeconds: number;
  status: 'completed' | 'incomplete';
  mode: 'standard' | 'pomodoro';
  taskId: string | null;
}) {
  return String(row.started_at ?? row.startedAt) === value.startedAt
    && String(row.ended_at ?? row.endedAt) === value.endedAt
    && String(row.kind) === value.kind
    && (row.break_category ?? row.breakCategory ?? null) === value.breakCategory
    && Number(row.active_seconds ?? row.activeSeconds) === value.activeSeconds
    && Number(row.planned_seconds ?? row.plannedSeconds) === value.plannedSeconds
    && String(row.status) === value.status
    && String(row.mode) === value.mode
    && (row.task_id ?? row.taskId ?? null) === value.taskId;
}

function parseCanonicalSession(body: Body, db: Database.Database, userId: string) {
  const startedAt = text(body.startedAt);
  const endedAt = text(body.endedAt);
  if (!startedAt || !endedAt || !validDate(startedAt) || !validDate(endedAt)) return { error: 'startedAt and endedAt must be valid dates' } as const;
  const started = Date.parse(startedAt);
  const ended = Date.parse(endedAt);
  if (ended < started) return { error: 'endedAt must not be before startedAt' } as const;

  const activeSeconds = secondsNumber(body.activeSeconds);
  const plannedSeconds = secondsNumber(body.plannedSeconds);
  if (activeSeconds === null || plannedSeconds === null || activeSeconds < 0 || plannedSeconds <= 0 || plannedSeconds > MAX_PLAN_SECONDS) {
    return { error: 'activeSeconds must be a nonnegative duration and plannedSeconds must be a positive duration' } as const;
  }
  if (activeSeconds > plannedSeconds) return { error: 'activeSeconds must not exceed plannedSeconds' } as const;
  const wallSeconds = Math.max(0, (ended - started) / 1000);
  if (activeSeconds > wallSeconds + WALL_CLOCK_TOLERANCE_SECONDS) return { error: 'activeSeconds must not exceed elapsed wall-clock time' } as const;

  const statusText = text(body.status).toLowerCase();
  if (statusText !== 'completed' && statusText !== 'incomplete') return { error: 'status must be completed or incomplete' } as const;
  if (statusText === 'completed' && activeSeconds !== plannedSeconds) return { error: 'completed sessions must contain the full planned duration' } as const;
  if (statusText === 'incomplete' && activeSeconds >= plannedSeconds) return { error: 'incomplete sessions must end before the planned duration' } as const;

  const modeText = text(body.mode).toLowerCase();
  if (modeText !== 'standard' && modeText !== 'pomodoro') return { error: 'mode must be standard or pomodoro' } as const;
  const kindText = text(body.kind, 'focus').toLowerCase();
  if (kindText !== 'focus' && kindText !== 'break') return { error: 'kind must be focus or break' } as const;
  const breakCategory = text(body.breakCategory) || null;
  if (breakCategory && !BREAK_CATEGORIES.includes(breakCategory as typeof BREAK_CATEGORIES[number])) return { error: 'invalid break category' } as const;
  if (kindText === 'focus' && breakCategory) return { error: 'focus sessions cannot have a break category' } as const;

  const taskId = text(body.taskId) || null;
  if (taskId && !ownedTask(db, userId, taskId)) return { error: 'task not found' } as const;
  const eventId = clientEventId(body.clientEventId);
  if (!eventId) return { error: 'clientEventId is required for canonical session payloads' } as const;
  return {
    value: {
      startedAt,
      endedAt,
      kind: kindText as 'focus' | 'break',
      breakCategory,
      activeSeconds,
      plannedSeconds,
      status: statusText as 'completed' | 'incomplete',
      mode: modeText as 'standard' | 'pomodoro',
      taskId,
      clientEventId: eventId,
    },
  } as const;
}

function parseLegacySession(body: Body, db: Database.Database, userId: string) {
  const startedAt = text(body.startedAt, now());
  const parsed = parseCompletedSession({ ...body, startedAt });
  if (!parsed) return { error: 'legacy payload requires a valid kind, end time, break category, and whole minutes' } as const;
  const taskId = text(body.taskId) || null;
  if (taskId && !ownedTask(db, userId, taskId)) return { error: 'task not found' } as const;
  return {
    value: {
      startedAt: parsed.startedAt,
      endedAt: parsed.endedAt,
      kind: parsed.kind,
      breakCategory: parsed.breakCategory,
      // Legacy minutes describe a completed whole-minute record.  Keep the
      // exact canonical fields truthful for that record and mark its source.
      activeSeconds: parsed.minutes * 60,
      plannedSeconds: parsed.minutes * 60,
      status: 'completed' as const,
      mode: 'standard' as const,
      taskId,
      clientEventId: null,
      legacy: true,
    },
  } as const;
}

function timerSettingsFromJson(value: unknown) {
  if (typeof value !== 'string') return { ...DEFAULT_TIMER_SETTINGS };
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? { ...DEFAULT_TIMER_SETTINGS, ...(parsed as Record<string, unknown>) } : { ...DEFAULT_TIMER_SETTINGS };
  } catch {
    return { ...DEFAULT_TIMER_SETTINGS };
  }
}

function preferenceResponse(row: any) {
  const timerSettings = timerSettingsFromJson(row?.timer_settings);
  const dailyGoalSeconds = Number(row?.daily_goal_seconds ?? DEFAULT_DAILY_GOAL_SECONDS);
  const version = Number(row?.version ?? 0);
  return {
    version,
    settingsVersion: version,
    timerSettings,
    settings: timerSettings,
    // Break aliases are convenient for clients that use the old BREAKS map.
    breaks: {
      short: timerSettings.shortBreak,
      long: timerSettings.longBreak,
      breakfast: timerSettings.breakfast,
      lunch: timerSettings.lunch,
      dinner: timerSettings.dinner,
      snack: timerSettings.snack,
      rest: timerSettings.rest,
      custom: timerSettings.custom,
    },
    dailyGoalSeconds,
    dailyGoalMinutes: Math.floor(dailyGoalSeconds / 60),
    updatedAt: row?.updated_at ?? null,
  };
}

function preferenceSource(body: Body) {
  const nestedValue = body.timerSettings ?? body.settings;
  const nested = nestedValue && typeof nestedValue === 'object' && !Array.isArray(nestedValue)
    ? nestedValue as Body
    : {};
  const breaksValue = body.breaks ?? body.breakDurations;
  const breaks = breaksValue && typeof breaksValue === 'object' && !Array.isArray(breaksValue)
    ? breaksValue as Body
    : {};
  return { ...body, ...nested, ...breaks };
}

function validateTimerSettings(source: Body, existing: Record<string, unknown>) {
  const output: Record<string, unknown> = {};
  const durationKeys = ['focus', 'pomodoro', 'shortBreak', 'longBreak', 'breakfast', 'lunch', 'dinner', 'snack', 'rest', 'custom'];
  const aliases: Record<string, string[]> = {
    shortBreak: ['shortBreak', 'short', 'shortBreakMinutes'],
    longBreak: ['longBreak', 'long', 'longBreakMinutes'],
    breakfast: ['breakfast'],
    lunch: ['lunch'],
    dinner: ['dinner'],
    snack: ['snack'],
    rest: ['rest'],
    custom: ['custom'],
    focus: ['focus', 'standardFocus', 'standardFocusMinutes', 'focusMinutes'],
    pomodoro: ['pomodoro', 'pomodoroMinutes'],
  };
  for (const key of durationKeys) {
    const supplied = aliases[key].map(alias => source[alias]).find(value => value !== undefined);
    const fallback = Number(existing[key] ?? (DEFAULT_TIMER_SETTINGS as Record<string, number>)[key]);
    const value = supplied === undefined ? fallback : wholeNumber(supplied);
    if (value === null || value < 1 || value > 24 * 60) return { error: `${key} must be a whole number of minutes from 1 to 1440` } as const;
    output[key] = value;
  }
  const cyclesSupplied = source.pomodoroIntervals ?? source.cycleLength ?? source.cycles;
  const cycles = cyclesSupplied === undefined ? Number(existing.pomodoroIntervals ?? DEFAULT_TIMER_SETTINGS.pomodoroIntervals) : wholeNumber(cyclesSupplied);
  if (cycles === null || cycles < 1 || cycles > 12) return { error: 'pomodoroIntervals must be a whole number from 1 to 12' } as const;
  output.pomodoroIntervals = cycles;
  const explicitFocus = source.explicitFocus === undefined ? existing.explicitFocus : bool(source.explicitFocus);
  if (explicitFocus !== null && explicitFocus !== undefined) output.explicitFocus = explicitFocus;
  return { value: output } as const;
}

function completionValue(value: unknown) {
  const parsed = bool(value);
  return parsed === null ? null : parsed ? 1 : 0;
}

/**
 * Register the canonical activity API.
 *
 * `currentUser` is deliberately injected by the host server so this module
 * never reads an identity header or creates an authentication bypass itself.
 */
export function registerActivity(app: FastifyInstance, db: Database.Database, currentUser: CurrentUser) {
  app.get('/api/v1/tasks', async (request, reply) => {
    const userId = currentUser(request);
    const query = queryOf(request);
    const period = query.period === undefined ? null : normalizePeriod(query.period);
    if (query.period !== undefined && !period) return reply.code(400).send(TASK_PERIOD_ERROR);
    const dateBucket = query.dateBucket === undefined ? null : normalizeDateBucket(query.dateBucket, undefined);
    if (query.dateBucket !== undefined && !dateBucket) return reply.code(400).send({ error: 'dateBucket must be a valid calendar date' });
    const completed = query.completed === undefined ? null : completionValue(query.completed);
    if (query.completed !== undefined && completed === null) return reply.code(400).send({ error: 'completed must be true or false' });
    const clauses = ['user_id=?'];
    const parameters: unknown[] = [userId];
    if (period) {
      clauses.push('period=?');
      parameters.push(period);
    }
    if (dateBucket) {
      clauses.push('date_bucket=?');
      parameters.push(dateBucket);
    }
    if (completed !== null) {
      clauses.push('completed=?');
      parameters.push(completed);
    }
    const rows = db.prepare(`SELECT id,user_id as userId,title,metadata,completed,due_date as dueDate,period,date_bucket as dateBucket,completed_at as completedAt,created_at as createdAt,position,client_event_id as clientEventId FROM tasks WHERE ${clauses.join(' AND ')} ORDER BY COALESCE(position, 0), created_at, id`)
      .all(...parameters) as any[];
    return rows.map(taskResponse);
  });

  app.post('/api/v1/tasks/reorder', async (request, reply) => {
    const userId = currentUser(request);
    const body = bodyOf(request);
    const period = normalizePeriod(body.period);
    if (!period) return reply.code(400).send(TASK_PERIOD_ERROR);
    if (!Array.isArray(body.ids) || body.ids.some((value: unknown) => !text(value))) {
      return reply.code(400).send({ error: 'ids must be a list of task ids' });
    }
    const ids = body.ids.map((value: unknown) => text(value));
    if (new Set(ids).size !== ids.length) return reply.code(400).send({ error: 'ids must not contain duplicates' });
    const existing = db.prepare('SELECT id FROM tasks WHERE user_id=? AND period=?').all(userId, period) as Array<{ id: string }>;
    const existingIds = new Set(existing.map((row) => String(row.id)));
    if (ids.length !== existingIds.size || ids.some((taskId: string) => !existingIds.has(taskId))) {
      return reply.code(400).send({ error: 'ids must match the tasks in this period' });
    }
    const update = db.prepare('UPDATE tasks SET position=? WHERE id=? AND user_id=?');
    db.transaction(() => ids.forEach((taskId: string, index: number) => update.run(index, taskId, userId)))();
    const rows = db.prepare('SELECT id,user_id as userId,title,metadata,completed,due_date as dueDate,period,date_bucket as dateBucket,completed_at as completedAt,created_at as createdAt,position,client_event_id as clientEventId FROM tasks WHERE user_id=? AND period=? ORDER BY COALESCE(position, 0), created_at, id')
      .all(userId, period) as any[];
    return rows.map(taskResponse);
  });

  app.get('/api/v1/tasks/:id', async (request, reply) => {
    const row = ownedTask(db, currentUser(request), text(paramsOf(request).id));
    return row ? taskResponse(row) : reply.code(404).send({ error: 'task not found' });
  });

  app.post('/api/v1/tasks', async (request, reply) => {
    const userId = currentUser(request);
    ensureUser(db, userId);
    const body = bodyOf(request);
    const title = text(body.title);
    if (!title || title.length > MAX_TEXT) return reply.code(400).send({ error: 'title is required and must be at most 2000 characters' });
    const period = normalizePeriod(body.period);
    if (!period) return reply.code(400).send(TASK_PERIOD_ERROR);
    const createdAt = now();
    const dateBucket = normalizeDateBucket(body.dateBucket ?? body.taskDate ?? body.date, body.dueDate ?? createdAt);
    if (!dateBucket) return reply.code(400).send({ error: 'dateBucket must be a valid calendar date' });
    const metadata = metadataValue(body.metadata);
    const dueDate = text(body.dueDate) || null;
    const eventId = clientEventId(body.clientEventId);
    if (body.clientEventId !== undefined && !eventId) return reply.code(400).send({ error: 'clientEventId must be a non-empty string of at most 200 characters' });

    if (eventId) {
      const existing = db.prepare('SELECT id,user_id as userId,title,metadata,completed,due_date as dueDate,period,date_bucket as dateBucket,completed_at as completedAt,created_at as createdAt,position,client_event_id as clientEventId FROM tasks WHERE user_id=? AND client_event_id=?').get(userId, eventId) as any;
      if (existing) {
        const same = existing.title === title
          && (existing.metadata ?? null) === metadata
          && (existing.dueDate ?? null) === dueDate
          && existing.period === period
          && (existing.dateBucket ?? null) === dateBucket;
        if (!same) return reply.code(409).send({ error: 'clientEventId was already used for a different task payload' });
        return reply.code(200).send(taskResponse(existing));
      }
    }

    const taskId = id();
    const nextPosition = (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM tasks WHERE user_id=? AND period=?').get(userId, period) as { next: number }).next;
    db.prepare('INSERT INTO tasks(id,user_id,title,metadata,completed,due_date,period,date_bucket,completed_at,client_event_id,created_at,position) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(taskId, userId, title, metadata, 0, dueDate, period, dateBucket, null, eventId, createdAt, nextPosition);
    return reply.code(201).send(taskResponse({ id: taskId, userId, title, metadata, completed: 0, dueDate, period, dateBucket, completedAt: null, clientEventId: eventId, createdAt, position: nextPosition }));
  });

  const updateTask = async (request: RequestLike, reply: any) => {
    const userId = currentUser(request);
    const taskId = text(paramsOf(request).id);
    const existing = ownedTask(db, userId, taskId);
    if (!existing) return reply.code(404).send({ error: 'task not found' });
    const body = bodyOf(request);
    const period = body.period === undefined ? existing.period : normalizePeriod(body.period);
    if (!period) return reply.code(400).send(TASK_PERIOD_ERROR);
    const title = body.title === undefined ? existing.title : text(body.title);
    if (!title || title.length > MAX_TEXT) return reply.code(400).send({ error: 'title must be at most 2000 characters' });
    const metadata = body.metadata === undefined ? (existing.metadata ?? null) : metadataValue(body.metadata);
    const dueDate = body.dueDate === undefined ? (existing.dueDate ?? null) : (text(body.dueDate) || null);
    let dateBucket = body.dateBucket === undefined && body.taskDate === undefined && body.date === undefined
      ? (body.dueDate === undefined
        ? (existing.dateBucket ?? normalizeDateBucket(undefined, dueDate ?? existing.createdAt))
        : normalizeDateBucket(undefined, dueDate ?? existing.createdAt))
      : normalizeDateBucket(body.dateBucket ?? body.taskDate ?? body.date, dueDate ?? existing.createdAt);
    if (!dateBucket) return reply.code(400).send({ error: 'dateBucket must be a valid calendar date' });

    const requestedCompleted = body.completed === undefined ? null : completionValue(body.completed);
    if (body.completed !== undefined && requestedCompleted === null) return reply.code(400).send({ error: 'completed must be true or false' });
    const wasCompleted = Number(existing.completed) === 1;
    const isCompleted = requestedCompleted === null ? wasCompleted : requestedCompleted === 1;
    let completedAt = existing.completedAt ?? null;
    let newlyCompleted = false;
    if (requestedCompleted !== null && isCompleted !== wasCompleted) {
      if (isCompleted) {
        completedAt = now();
        newlyCompleted = true;
      } else {
        completedAt = null;
      }
    }
    let position = existing.position ?? 0;
    if (period !== existing.period) {
      position = (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM tasks WHERE user_id=? AND period=?').get(userId, period) as { next: number }).next;
    }
    db.prepare('UPDATE tasks SET title=?,metadata=?,completed=?,due_date=?,period=?,date_bucket=?,completed_at=?,position=? WHERE id=? AND user_id=?')
      .run(title, metadata, isCompleted ? 1 : 0, dueDate, period, dateBucket, completedAt, position, taskId, userId);
    if (newlyCompleted) recordActivityEvent(db, userId, 'task_completed', taskId, completedAt!);
    const updated = ownedTask(db, userId, taskId);
    return taskResponse(updated);
  };

  app.patch('/api/v1/tasks/:id', updateTask as any);
  app.put('/api/v1/tasks/:id', updateTask as any);

  app.delete('/api/v1/tasks/:id', async (request, reply) => {
    const userId = currentUser(request);
    const taskId = text(paramsOf(request).id);
    const result = db.prepare('DELETE FROM tasks WHERE id=? AND user_id=?').run(taskId, userId);
    return result.changes ? { id: taskId, deleted: true } : reply.code(404).send({ error: 'task not found' });
  });

  app.post('/api/v1/focus-sessions', async (request, reply) => {
    const userId = currentUser(request);
    ensureUser(db, userId);
    const body = bodyOf(request);
    const canonical = body.activeSeconds !== undefined
      || body.plannedSeconds !== undefined
      || body.status !== undefined
      || body.mode !== undefined
      || body.clientEventId !== undefined
      || (body.minutes === undefined && body.elapsedSeconds === undefined);
    const parsed = canonical ? parseCanonicalSession(body, db, userId) : parseLegacySession(body, db, userId);
    if ('error' in parsed) return reply.code(400).send({ error: parsed.error });
    const value = parsed.value;

    if (value.clientEventId) {
      const existing = db.prepare('SELECT * FROM focus_sessions WHERE user_id=? AND client_event_id=?').get(userId, value.clientEventId) as any;
      if (existing) {
        if (!sessionPayloadMatches(existing, value)) return reply.code(409).send({ error: 'clientEventId was already used for a different session payload' });
        return reply.code(200).send(sessionResponse(existing));
      }
    }

    const sessionId = id();
    const created = now();
    const transaction = db.transaction(() => {
      db.prepare('INSERT INTO focus_sessions(id,user_id,started_at,ended_at,kind,break_category,minutes,active_seconds,planned_seconds,status,mode,task_id,client_event_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(sessionId, userId, value.startedAt, value.endedAt, value.kind, value.breakCategory, Math.floor(value.activeSeconds / 60), value.activeSeconds, value.plannedSeconds, value.status, value.mode, value.taskId, value.clientEventId);
      if (value.kind === 'focus' && value.status === 'completed') recordActivityEvent(db, userId, 'focus_completed', sessionId, value.endedAt || created);
    });
    transaction.immediate();
    const row = db.prepare('SELECT * FROM focus_sessions WHERE id=? AND user_id=?').get(sessionId, userId) as any;
    return reply.code(201).send(sessionResponse(row, Boolean((value as any).legacy)));
  });

  app.get('/api/v1/focus-sessions', async (request, reply) => {
    const userId = currentUser(request);
    const query = queryOf(request);
    const period = query.period === undefined ? null : normalizePeriod(query.period);
    if (query.period !== undefined && !period) return reply.code(400).send(SESSION_PERIOD_ERROR);
    const taskId = text(query.taskId) || null;
    if (taskId && !ownedTask(db, userId, taskId)) return reply.code(404).send({ error: 'task not found' });
    const rows = db.prepare('SELECT * FROM focus_sessions WHERE user_id=? ORDER BY started_at DESC').all(userId) as any[];
    const sessions = rows.map(row => sessionResponse(row));
    const filtered = sessions.filter(session => {
      if (taskId && session.taskId !== taskId) return false;
      if (query.kind !== undefined && session.kind !== text(query.kind).toLowerCase()) return false;
      if (query.mode !== undefined && session.mode !== text(query.mode).toLowerCase()) return false;
      if (query.status !== undefined && session.status !== text(query.status).toLowerCase()) return false;
      if (!period) return true;
      const reference = text(query.asOf) || text(query.date) || undefined;
      // A period filter is evaluated by the statistics helper by calling it
      // on one record.  Keeping this local avoids making SQLite interpret IST
      // boundaries in a process running in another timezone.
      const aggregate = aggregateActivity({ sessions: [session], tasks: [], period, reference });
      return aggregate.totalSessions > 0;
    });
    return filtered;
  });

  app.get('/api/v1/focus-stats', async (request, reply) => {
    const userId = currentUser(request);
    const query = queryOf(request);
    const period = normalizePeriod(query.period);
    if (query.period !== undefined && !period) return reply.code(400).send(SESSION_PERIOD_ERROR);
    const taskId = text(query.taskId) || null;
    if (taskId && !ownedTask(db, userId, taskId)) return reply.code(404).send({ error: 'task not found' });
    const rows = db.prepare('SELECT * FROM focus_sessions WHERE user_id=? ORDER BY started_at').all(userId) as any[];
    const taskRows = db.prepare('SELECT id,user_id as userId,title,metadata,completed,due_date as dueDate,period,date_bucket as dateBucket,completed_at as completedAt,created_at as createdAt FROM tasks WHERE user_id=?').all(userId) as any[];
    const eventRows = (db.prepare("SELECT event_type as eventType,entity_id as entityId,occurred_at as occurredAt FROM activity_events WHERE user_id=? AND event_type='task_completed'").all(userId) as ActivityEvent[])
      .filter(event => !taskId || String(event.entityId ?? '') === taskId);
    const preference = db.prepare('SELECT * FROM user_preferences WHERE user_id=?').get(userId) as any;
    const sessions = rows.map(sessionFromRow).filter(session => !taskId || String(session.taskId ?? '') === taskId);
    const tasks = taskRows.map(taskFromRow).filter(task => !taskId || String(task.id) === taskId);
    const stats = aggregateActivity({
      sessions,
      tasks,
      taskCompletionEvents: eventRows,
      period: period ?? 'today',
      reference: text(query.asOf) || text(query.date) || undefined,
      dailyGoalSeconds: preference?.daily_goal_seconds ?? DEFAULT_DAILY_GOAL_SECONDS,
    });
    return { ...stats, taskId: taskId ?? null, timeZone: ACTIVITY_TIME_ZONE };
  });

  app.get('/api/v1/focus-heatmap', async request => {
    const userId = currentUser(request);
    const query = queryOf(request);
    const rows = db.prepare('SELECT * FROM focus_sessions WHERE user_id=? ORDER BY started_at').all(userId) as any[];
    const sessions = rows.map(sessionFromRow);
    return aggregateFocusCalendar(sessions, {
      weeks: text(query.weeks) || 20,
      hourDays: text(query.hourDays) || 28,
      reference: text(query.asOf) || text(query.date) || undefined,
    });
  });

  app.get('/api/v1/preferences', async request => {
    const row = db.prepare('SELECT * FROM user_preferences WHERE user_id=?').get(currentUser(request)) as any;
    return preferenceResponse(row);
  });

  app.put('/api/v1/preferences', async (request, reply) => {
    const userId = currentUser(request);
    ensureUser(db, userId);
    const body = bodyOf(request);
    const existing = db.prepare('SELECT * FROM user_preferences WHERE user_id=?').get(userId) as any;
    const existingSettings = timerSettingsFromJson(existing?.timer_settings);
    const source = preferenceSource(body);
    const validated = validateTimerSettings(source, existingSettings);
    if (!('value' in validated)) return reply.code(400).send({ error: validated.error });

    let dailyGoalSeconds = existing?.daily_goal_seconds === undefined ? DEFAULT_DAILY_GOAL_SECONDS : Number(existing.daily_goal_seconds);
    const goalSecondsInput = body.dailyGoalSeconds !== undefined ? body.dailyGoalSeconds : body.studyGoalSeconds;
    const goalMinutesInput = body.dailyGoalMinutes !== undefined
      ? body.dailyGoalMinutes
      : body.studyGoalMinutes !== undefined
        ? body.studyGoalMinutes
        : body.dailyGoal;
    if (body.dailyGoalSeconds !== undefined || body.studyGoalSeconds !== undefined) {
      const parsed = goalSecondsInput === null ? 0 : wholeNumber(goalSecondsInput);
      if (parsed === null || parsed < 0 || parsed > 24 * 60 * 60) return reply.code(400).send({ error: 'dailyGoalSeconds must be a whole number from 0 to 86400' });
      dailyGoalSeconds = parsed;
    } else if (body.dailyGoalMinutes !== undefined || body.studyGoalMinutes !== undefined || body.dailyGoal !== undefined) {
      const parsed = goalMinutesInput === null ? 0 : wholeNumber(goalMinutesInput);
      if (parsed === null || parsed < 0 || parsed > 24 * 60) return reply.code(400).send({ error: 'dailyGoalMinutes must be a whole number from 0 to 1440' });
      dailyGoalSeconds = parsed * 60;
    }
    const currentVersion = Number(existing?.version ?? 0);
    if (body.version !== undefined || body.settingsVersion !== undefined) {
      const requested = wholeNumber(body.version ?? body.settingsVersion);
      // `settingsVersion` is an optimistic-concurrency revision.  `version`
      // is also accepted as a client settings/schema version; a newer client
      // version must not be mistaken for a stale server revision.
      if (requested === null || requested < currentVersion) return reply.code(409).send({ error: 'preference version conflict', version: currentVersion });
    }
    const requestedVersion = body.version === undefined && body.settingsVersion === undefined
      ? null
      : wholeNumber(body.version ?? body.settingsVersion);
    const version = Math.max(currentVersion + 1, requestedVersion ?? 0);
    const updatedAt = now();
    db.prepare('INSERT INTO user_preferences(user_id,version,timer_settings,daily_goal_seconds,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET version=excluded.version,timer_settings=excluded.timer_settings,daily_goal_seconds=excluded.daily_goal_seconds,updated_at=excluded.updated_at')
      .run(userId, version, JSON.stringify(validated.value), dailyGoalSeconds, updatedAt);
    return preferenceResponse({ version, timer_settings: JSON.stringify(validated.value), daily_goal_seconds: dailyGoalSeconds, updated_at: updatedAt });
  });

  app.get('/api/v1/achievements', async request => {
    const rows = db.prepare('SELECT id,award_key as key,award_key as awardKey,source_event_id as sourceEventId,metadata,awarded_at as awardedAt FROM achievement_awards WHERE user_id=? ORDER BY awarded_at,id').all(currentUser(request)) as any[];
    return rows.map(row => ({ ...row, metadata: row.metadata ? JSON.parse(row.metadata) : null }));
  });
}

export default registerActivity;

// Consumers that only mount the activity module can use the same pure
// aggregation contract without importing the implementation file directly.
export { aggregateActivity } from './statistics.js';

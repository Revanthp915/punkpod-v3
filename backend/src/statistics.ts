/**
 * Calendar and aggregation helpers for the activity API.
 *
 * The application calendar is fixed to Asia/Kolkata.  India has no daylight
 * saving transitions, which lets these helpers calculate local-midnight
 * boundaries without depending on the host machine's timezone.
 */

export const ACTIVITY_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ActivityPeriod = 'today' | 'week' | 'month' | 'last7';

export type ActivitySession = {
  id?: string;
  userId?: string;
  startedAt?: string | null;
  endedAt?: string | null;
  kind?: string | null;
  breakCategory?: string | null;
  activeSeconds?: number | string | null;
  plannedSeconds?: number | string | null;
  status?: string | null;
  mode?: string | null;
  taskId?: string | null;
  minutes?: number | string | null;
};

export type ActivityTask = {
  id?: string;
  title?: string;
  period?: string | null;
  dateBucket?: string | null;
  completed?: boolean | number | string | null;
  completedAt?: string | null;
  createdAt?: string | null;
};

export type ActivityEvent = {
  occurredAt?: string | null;
  eventType?: string | null;
  entityId?: string | null;
};

export type AggregateInput = {
  sessions?: ActivitySession[];
  tasks?: ActivityTask[];
  taskCompletionEvents?: ActivityEvent[];
  period?: string;
  reference?: string | number | Date;
  dailyGoalSeconds?: number | null;
};

export type PeriodBounds = {
  period: ActivityPeriod;
  start: Date;
  end: Date;
  startAt: string;
  endAt: string;
  startDate: string;
  /** The end date is exclusive. */
  endDate: string;
};

const PERIOD_ALIASES: Record<string, ActivityPeriod> = {
  today: 'today',
  daily: 'today',
  day: 'today',
  week: 'week',
  weekly: 'week',
  'this week': 'week',
  'this-week': 'week',
  this_week: 'week',
  month: 'month',
  monthly: 'month',
  'this month': 'month',
  'this-month': 'month',
  this_month: 'month',
  last7: 'last7',
  '7d': 'last7',
  'last-7': 'last7',
  'last 7 days': 'last7',
};

export function normalizeActivityPeriod(value: unknown): ActivityPeriod | null {
  if (typeof value !== 'string') return null;
  return PERIOD_ALIASES[value.trim().toLowerCase()] ?? null;
}

export const normalizePeriod = normalizeActivityPeriod;

function datePartsToString(year: number, month: number, day: number) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function validDateParts(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

function localDateMs(dateValue: string) {
  const [year, month, day] = dateValue.split('-').map(Number);
  return Date.UTC(year, month - 1, day) - IST_OFFSET_MS;
}

function addDays(dateValue: string, days: number) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day) + days * DAY_MS);
  return datePartsToString(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function instant(value: unknown): number | null {
  if (value instanceof Date) {
    const milliseconds = value.getTime();
    return Number.isFinite(milliseconds) ? milliseconds : null;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  if (validDateParts(trimmed)) return localDateMs(trimmed);
  const milliseconds = Date.parse(trimmed);
  return Number.isFinite(milliseconds) ? milliseconds : null;
}

/** Return a YYYY-MM-DD calendar date in the activity timezone. */
export function activityDate(value: unknown): string | null {
  const milliseconds = instant(value);
  if (milliseconds === null) return null;
  const shifted = new Date(milliseconds + IST_OFFSET_MS);
  return datePartsToString(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

export const calendarDate = activityDate;

function referenceDate(value: unknown) {
  return activityDate(value ?? new Date()) ?? activityDate(new Date())!;
}

export function periodBounds(periodValue: unknown = 'today', reference: unknown = new Date()): PeriodBounds {
  const period = normalizeActivityPeriod(periodValue) ?? 'today';
  const today = referenceDate(reference);
  let startDate = today;
  let endDate = addDays(today, 1);

  if (period === 'week') {
    const [year, month, day] = today.split('-').map(Number);
    const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    startDate = addDays(today, -daysSinceMonday);
    endDate = addDays(startDate, 7);
  } else if (period === 'month') {
    const [year, month] = today.split('-').map(Number);
    startDate = datePartsToString(year, month, 1);
    const nextMonth = new Date(Date.UTC(year, month, 1));
    endDate = datePartsToString(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, nextMonth.getUTCDate());
  } else if (period === 'last7') {
    startDate = addDays(today, -6);
    endDate = addDays(today, 1);
  }

  const start = new Date(localDateMs(startDate));
  const end = new Date(localDateMs(endDate));
  return {
    period,
    start,
    end,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    startDate,
    endDate,
  };
}

export const getPeriodBounds = periodBounds;

export function previousPeriodBounds(periodValue: unknown = 'today', reference: unknown = new Date()): PeriodBounds {
  const current = periodBounds(periodValue, reference);
  const previousAnchor = addDays(current.startDate, -1);
  return periodBounds(current.period, localDateMs(previousAnchor) + 12 * 60 * 60 * 1000);
}

export const getPreviousPeriodBounds = previousPeriodBounds;

function numeric(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function sessionActiveSeconds(session: ActivitySession) {
  const explicit = numeric(session.activeSeconds);
  if (explicit !== null) return Math.max(0, explicit);
  const started = instant(session.startedAt);
  const ended = instant(session.endedAt);
  if (started !== null && ended !== null) return Math.max(0, (ended - started) / 1000);
  const legacyMinutes = numeric(session.minutes);
  return legacyMinutes === null ? 0 : Math.max(0, legacyMinutes * 60);
}

export function sessionPlannedSeconds(session: ActivitySession) {
  const explicit = numeric(session.plannedSeconds);
  if (explicit !== null) return Math.max(0, explicit);
  const legacyMinutes = numeric(session.minutes);
  return legacyMinutes === null ? sessionActiveSeconds(session) : Math.max(0, legacyMinutes * 60);
}

export function sessionStatus(session: ActivitySession) {
  const value = typeof session.status === 'string' ? session.status.toLowerCase() : '';
  if (value === 'completed' || value === 'incomplete') return value;
  const planned = sessionPlannedSeconds(session);
  return planned > 0 && sessionActiveSeconds(session) >= planned ? 'completed' : 'incomplete';
}

function isCompleted(value: unknown) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function inRange(value: unknown, bounds: PeriodBounds) {
  const milliseconds = instant(value);
  return milliseconds !== null && milliseconds >= bounds.start.getTime() && milliseconds < bounds.end.getTime();
}

function sessionDate(session: ActivitySession) {
  return activityDate(session.startedAt ?? session.endedAt);
}

function taskInRange(task: ActivityTask, bounds: PeriodBounds) {
  const buckets = [activityDate(task.dateBucket), activityDate(task.completedAt), activityDate(task.createdAt)].filter(Boolean) as string[];
  return buckets.some(date => date >= bounds.startDate && date < bounds.endDate);
}

function daysBetween(startDate: string, endDate: string) {
  const result: string[] = [];
  for (let cursor = startDate; cursor < endDate; cursor = addDays(cursor, 1)) result.push(cursor);
  return result;
}

function emptyDay(date: string) {
  return {
    date,
    activeSeconds: 0,
    focusSeconds: 0,
    breakSeconds: 0,
    focusMinutes: 0,
    breakMinutes: 0,
    sessions: 0,
    completedSessions: 0,
    incompleteSessions: 0,
  };
}

type SummaryOptions = {
  bounds: PeriodBounds;
  sessions: ActivitySession[];
  tasks: ActivityTask[];
  taskCompletionEvents: ActivityEvent[];
};

function aggregateRange({ bounds, sessions, tasks, taskCompletionEvents }: SummaryOptions) {
  const selectedSessions = sessions.filter(session => inRange(session.startedAt ?? session.endedAt, bounds));
  const daily = new Map(daysBetween(bounds.startDate, bounds.endDate).map(date => [date, emptyDay(date)]));
  const byTask = new Map<string, { taskId: string | null; title: string; activeSeconds: number; sessions: number; completedSessions: number; incompleteSessions: number }>();
  const modes = new Map<string, { mode: string; activeSeconds: number; sessions: number; completedSessions: number; incompleteSessions: number }>();
  const breaks = new Map<string, { category: string; activeSeconds: number; sessions: number; completedSessions: number; incompleteSessions: number }>();

  let focusSeconds = 0;
  let breakSeconds = 0;
  let focusSessions = 0;
  let breakSessions = 0;
  let focusCompleted = 0;
  let focusIncomplete = 0;
  let breakCompleted = 0;
  let breakIncomplete = 0;

  for (const session of selectedSessions) {
    const seconds = sessionActiveSeconds(session);
    const kind = session.kind === 'break' ? 'break' : 'focus';
    const status = sessionStatus(session);
    const date = sessionDate(session);
    const day = date ? daily.get(date) : undefined;
    if (day) {
      day.activeSeconds += seconds;
      day.sessions += 1;
      if (kind === 'focus') day.focusSeconds += seconds;
      else day.breakSeconds += seconds;
      if (status === 'completed') day.completedSessions += 1;
      else day.incompleteSessions += 1;
    }

    if (kind === 'focus') {
      focusSeconds += seconds;
      focusSessions += 1;
      if (status === 'completed') focusCompleted += 1;
      else focusIncomplete += 1;
    } else {
      breakSeconds += seconds;
      breakSessions += 1;
      if (status === 'completed') breakCompleted += 1;
      else breakIncomplete += 1;
    }

    const mode = session.mode === 'pomodoro' ? 'pomodoro' : 'standard';
    const modeEntry = modes.get(mode) ?? { mode, activeSeconds: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
    modeEntry.activeSeconds += seconds;
    modeEntry.sessions += 1;
    if (status === 'completed') modeEntry.completedSessions += 1;
    else modeEntry.incompleteSessions += 1;
    modes.set(mode, modeEntry);

    if (kind === 'break') {
      const category = typeof session.breakCategory === 'string' && session.breakCategory ? session.breakCategory : 'uncategorized';
      const breakEntry = breaks.get(category) ?? { category, activeSeconds: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
      breakEntry.activeSeconds += seconds;
      breakEntry.sessions += 1;
      if (status === 'completed') breakEntry.completedSessions += 1;
      else breakEntry.incompleteSessions += 1;
      breaks.set(category, breakEntry);
    }

    if (kind === 'focus') {
      const taskId = session.taskId ? String(session.taskId) : null;
      const task = taskId ? tasks.find(item => item.id !== undefined && String(item.id) === taskId) : undefined;
      const key = taskId ?? '__unassigned__';
      const entry = byTask.get(key) ?? { taskId, title: task?.title || (taskId ? 'Unknown task' : 'Unassigned'), activeSeconds: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
      entry.activeSeconds += seconds;
      entry.sessions += 1;
      if (status === 'completed') entry.completedSessions += 1;
      else entry.incompleteSessions += 1;
      byTask.set(key, entry);
    }
  }

  const taskRows = tasks.filter(task => taskInRange(task, bounds));
  const completionEvents = taskCompletionEvents.filter(event => inRange(event.occurredAt, bounds));
  const taskCompleted = taskRows.filter(task => isCompleted(task.completed)).length;
  const taskTotals = {
    total: taskRows.length,
    completed: taskCompleted,
    incomplete: Math.max(0, taskRows.length - taskCompleted),
    completionCount: Math.max(completionEvents.length, taskCompleted),
  };

  const dailyRows = [...daily.values()].map(day => ({
    ...day,
    focusMinutes: Math.floor(day.focusSeconds / 60),
    breakMinutes: Math.floor(day.breakSeconds / 60),
  }));
  const modeRows = [...modes.values()].sort((a, b) => a.mode.localeCompare(b.mode));
  const breakRows = [...breaks.values()].sort((a, b) => a.category.localeCompare(b.category));
  const taskRowsByFocus = [...byTask.values()].sort((a, b) => b.activeSeconds - a.activeSeconds);
  const taskDistributionById = Object.fromEntries(taskRowsByFocus.map(row => [row.taskId ?? 'unassigned', row]));
  const modeDistributionByMode = Object.fromEntries(modeRows.map(row => [row.mode, row]));
  const totalSeconds = focusSeconds + breakSeconds;
  const summary = {
    period: bounds.period,
    timeZone: ACTIVITY_TIME_ZONE,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    startAt: bounds.startAt,
    endAt: bounds.endAt,
    activeSeconds: totalSeconds,
    totalSeconds,
    focusSeconds,
    breakSeconds,
    focusMinutes: Math.floor(focusSeconds / 60),
    breakMinutes: Math.floor(breakSeconds / 60),
    sessions: focusSessions,
    totalSessions: selectedSessions.length,
    focusSessions,
    breakSessions,
    completedSessions: focusCompleted + breakCompleted,
    incompleteSessions: focusIncomplete + breakIncomplete,
    completedFocusSessions: focusCompleted,
    incompleteFocusSessions: focusIncomplete,
    focusCompleted,
    focusIncomplete,
    breakCompleted,
    breakIncomplete,
    focus: { activeSeconds: focusSeconds, sessions: focusSessions, completed: focusCompleted, incomplete: focusIncomplete },
    break: { activeSeconds: breakSeconds, sessions: breakSessions, completed: breakCompleted, incomplete: breakIncomplete },
    perDay: dailyRows,
    daily: dailyRows,
    byDay: dailyRows,
    dailyBars: dailyRows,
    taskDistribution: taskRowsByFocus,
    perTask: taskRowsByFocus,
    byTask: taskRowsByFocus,
    taskBreakdown: taskRowsByFocus,
    taskDistributionById,
    modeDistribution: modeRows,
    modes: modeRows,
    byMode: modeDistributionByMode,
    modeDistributionByMode,
    pomodoroSeconds: modeRows.find(row => row.mode === 'pomodoro')?.activeSeconds ?? 0,
    standardSeconds: modeRows.find(row => row.mode === 'standard')?.activeSeconds ?? 0,
    breakDistribution: breakRows,
    breaks: breakRows,
    completionCounts: {
      focus: { completed: focusCompleted, incomplete: focusIncomplete },
      break: { completed: breakCompleted, incomplete: breakIncomplete },
    },
    taskTotals,
    taskCompletionTotals: taskTotals,
    taskCompletions: taskTotals.completionCount,
    tasksCompleted: taskTotals.completed,
    tasksTotal: taskTotals.total,
  };
  return summary;
}

/** Daily focus totals for a calendar grid, plus focus time by hour of day. */
export function aggregateFocusCalendar(sessions: ActivitySession[] = [], options: { weeks?: unknown; hourDays?: unknown; reference?: unknown } = {}) {
  const weeks = Math.min(53, Math.max(1, Math.trunc(Number(options.weeks) || 20)));
  const hourDays = Math.min(180, Math.max(1, Math.trunc(Number(options.hourDays) || 28)));
  const today = referenceDate(options.reference);
  const [year, month, day] = today.split('-').map(Number);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const startDate = addDays(today, -daysSinceMonday - 7 * (weeks - 1));
  const endDate = addDays(today, 1);
  const hourStartDate = addDays(today, -(hourDays - 1));
  const daily = new Map(daysBetween(startDate, endDate).map(date => [date, { date, focusSeconds: 0, focusMinutes: 0, sessions: 0 }]));
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, focusSeconds: 0, focusMinutes: 0, sessions: 0 }));
  let totalFocusSeconds = 0;

  for (const session of sessions) {
    if (session.kind === 'break') continue;
    const seconds = sessionActiveSeconds(session);
    if (seconds <= 0) continue;
    const when = session.startedAt ?? session.endedAt;
    const date = activityDate(when);
    if (!date) continue;
    const dayRow = daily.get(date);
    if (dayRow) {
      dayRow.focusSeconds += seconds;
      dayRow.sessions += 1;
      totalFocusSeconds += seconds;
    }
    const milliseconds = instant(when);
    if (date >= hourStartDate && date <= today && milliseconds !== null) {
      const localMs = ((milliseconds + IST_OFFSET_MS) % DAY_MS + DAY_MS) % DAY_MS;
      const hour = Math.min(23, Math.floor(localMs / (60 * 60 * 1000)));
      hourly[hour].focusSeconds += seconds;
      hourly[hour].sessions += 1;
    }
  }

  const perDay = [...daily.values()].map(row => ({ ...row, focusMinutes: Math.floor(row.focusSeconds / 60) }));
  const perHour = hourly.map(row => ({ ...row, focusMinutes: Math.floor(row.focusSeconds / 60) }));
  const activeDays = perDay.filter(row => row.focusSeconds > 0).length;
  const bestHour = perHour.reduce<{ hour: number; focusSeconds: number; focusMinutes: number; sessions: number } | null>(
    (top, row) => (row.focusSeconds > 0 && (!top || row.focusSeconds > top.focusSeconds) ? row : top),
    null,
  );

  return {
    timeZone: ACTIVITY_TIME_ZONE,
    weeks,
    hourDays,
    today,
    startDate,
    endDate,
    hourStartDate,
    activeDays,
    totalFocusSeconds,
    perDay,
    perHour,
    bestHour,
  };
}

export function canonicalActivityDays(sessions: ActivitySession[] = [], tasks: ActivityTask[] = [], reference: unknown = new Date()) {
  const days = new Set<string>();
  for (const session of sessions) {
    if (session.kind === 'break' || sessionActiveSeconds(session) <= 0) continue;
    const date = activityDate(session.endedAt ?? session.startedAt);
    if (date) days.add(date);
  }
  for (const task of tasks) {
    if (!isCompleted(task.completed)) continue;
    const date = activityDate(task.completedAt) ?? activityDate(task.dateBucket);
    if (date) days.add(date);
  }
  return [...days].sort();
}

export function calculateStreak(days: string[] = [], reference: unknown = new Date()) {
  const valid = [...new Set(days.filter(validDateParts))].sort();
  const set = new Set(valid);
  const today = referenceDate(reference);
  let anchor = today;
  if (!set.has(anchor)) anchor = addDays(anchor, -1);
  let current = 0;
  for (let cursor = anchor; set.has(cursor); cursor = addDays(cursor, -1)) current += 1;
  let longest = 0;
  for (const date of valid) {
    if (set.has(addDays(date, -1))) continue;
    let length = 1;
    for (let cursor = addDays(date, 1); set.has(cursor); cursor = addDays(cursor, 1)) length += 1;
    longest = Math.max(longest, length);
  }
  return { current, longest, days: valid };
}

export const streakForDays = calculateStreak;

function normalizeInput(
  input: AggregateInput | ActivitySession[] = {},
  tasksOrPeriod: ActivityTask[] | string = [],
  periodArgument = 'today',
  referenceArgument?: unknown,
) {
  if (Array.isArray(input)) {
    return {
      sessions: input,
      tasks: Array.isArray(tasksOrPeriod) ? tasksOrPeriod : [],
      taskCompletionEvents: [],
      period: Array.isArray(tasksOrPeriod) ? periodArgument : tasksOrPeriod,
      reference: referenceArgument,
      dailyGoalSeconds: null,
    };
  }
  return {
    sessions: Array.isArray(input.sessions) ? input.sessions : [],
    tasks: Array.isArray(input.tasks) ? input.tasks : [],
    taskCompletionEvents: Array.isArray(input.taskCompletionEvents) ? input.taskCompletionEvents : [],
    period: input.period ?? 'today',
    reference: input.reference,
    dailyGoalSeconds: input.dailyGoalSeconds ?? null,
  };
}

/** Aggregate API-ready statistics from plain session/task records. */
export function aggregateActivity(
  input: AggregateInput | ActivitySession[] = {},
  tasksOrPeriod: ActivityTask[] | string = [],
  periodArgument = 'today',
  referenceArgument?: unknown,
) {
  const normalized = normalizeInput(input, tasksOrPeriod, periodArgument, referenceArgument);
  const period = normalizeActivityPeriod(normalized.period) ?? 'today';
  const reference = normalized.reference ?? new Date();
  const bounds = periodBounds(period, reference);
  const sessions = normalized.sessions;
  const tasks = normalized.tasks;
  const taskCompletionEvents = normalized.taskCompletionEvents;
  const current = aggregateRange({ bounds, sessions, tasks, taskCompletionEvents });
  const previousBounds = previousPeriodBounds(period, reference);
  const previous = aggregateRange({ bounds: previousBounds, sessions, tasks, taskCompletionEvents });
  const days = canonicalActivityDays(sessions, tasks, reference);
  const streak = calculateStreak(days, reference);
  const goalSeconds = numeric(normalized.dailyGoalSeconds) ?? 0;
  const withGoals = {
    ...current,
    dailyGoalSeconds: goalSeconds,
    dailyGoalMinutes: Math.floor(goalSeconds / 60),
    studyGoal: { dailyGoalSeconds: goalSeconds, dailyGoalMinutes: Math.floor(goalSeconds / 60) },
    streak,
    currentStreak: streak.current,
    streakDays: streak.current,
    longestStreak: streak.longest,
    activityDays: days,
    previous,
    previousPeriod: previous,
    previousPeriodHasRecords: previous.totalSessions > 0 || previous.taskTotals.completionCount > 0,
  };
  return withGoals;
}

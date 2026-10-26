/**
 * Browser/server-safe activity calendar helpers.
 *
 * The API uses the same JSON shape returned by aggregateActivity below.  This
 * module intentionally has no DOM, Node, or framework dependency so a client
 * can render the period boundaries and bars without reinterpreting timestamps
 * in the browser's local timezone.
 */

export const ACTIVITY_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const aliases = {
  today: 'today', daily: 'today', day: 'today',
  week: 'week', weekly: 'week', 'this week': 'week', 'this-week': 'week', this_week: 'week',
  month: 'month', monthly: 'month', 'this month': 'month', 'this-month': 'month', this_month: 'month',
};

export function normalizeActivityPeriod(value) {
  return typeof value === 'string' ? aliases[value.trim().toLowerCase()] || null : null;
}

function validDateParts(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function localDateMs(value) {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year, month - 1, day) - IST_OFFSET_MS;
}

function addDays(value, amount) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day) + amount * DAY_MS);
  return date.toISOString().slice(0, 10);
}

function instant(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  if (validDateParts(text)) return localDateMs(text);
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : null;
}

export function activityDate(value) {
  const milliseconds = instant(value);
  if (milliseconds === null) return null;
  return new Date(milliseconds + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export const calendarDate = activityDate;

export function periodBounds(periodValue = 'today', reference = new Date()) {
  const period = normalizeActivityPeriod(periodValue) || 'today';
  const today = activityDate(reference) || activityDate(new Date());
  let startDate = today;
  let endDate = addDays(today, 1);
  if (period === 'week') {
    const [year, month, day] = today.split('-').map(Number);
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    startDate = addDays(today, -(weekday === 0 ? 6 : weekday - 1));
    endDate = addDays(startDate, 7);
  } else if (period === 'month') {
    const [year, month] = today.split('-').map(Number);
    startDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
    endDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  }
  const start = new Date(localDateMs(startDate));
  const end = new Date(localDateMs(endDate));
  return { period, startDate, endDate, startAt: start.toISOString(), endAt: end.toISOString(), start, end };
}

export const getPeriodBounds = periodBounds;

export function previousPeriodBounds(period, reference = new Date()) {
  const current = periodBounds(period, reference);
  return periodBounds(current.period, localDateMs(addDays(current.startDate, -1)) + 12 * 60 * 60 * 1000);
}

export const getPreviousPeriodBounds = previousPeriodBounds;

function numberValue(value) {
  const result = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(result) ? result : null;
}

export function sessionActiveSeconds(session = {}) {
  const direct = numberValue(session.activeSeconds);
  if (direct !== null) return Math.max(0, direct);
  const started = instant(session.startedAt);
  const ended = instant(session.endedAt);
  if (started !== null && ended !== null) return Math.max(0, (ended - started) / 1000);
  const minutes = numberValue(session.minutes);
  return minutes === null ? 0 : Math.max(0, minutes * 60);
}

export function sessionPlannedSeconds(session = {}) {
  const direct = numberValue(session.plannedSeconds);
  if (direct !== null) return Math.max(0, direct);
  const minutes = numberValue(session.minutes);
  return minutes === null ? sessionActiveSeconds(session) : Math.max(0, minutes * 60);
}

export function sessionStatus(session = {}) {
  if (session.status === 'completed' || session.status === 'incomplete') return session.status;
  return sessionPlannedSeconds(session) > 0 && sessionActiveSeconds(session) >= sessionPlannedSeconds(session)
    ? 'completed' : 'incomplete';
}

function complete(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function emptyDay(date) {
  return { date, activeSeconds: 0, focusSeconds: 0, breakSeconds: 0, focusMinutes: 0, breakMinutes: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
}

function aggregateRange(bounds, sessions, tasks, taskCompletionEvents) {
  const days = [];
  for (let date = bounds.startDate; date < bounds.endDate; date = addDays(date, 1)) days.push(emptyDay(date));
  const dayMap = new Map(days.map(day => [day.date, day]));
  const focus = { activeSeconds: 0, sessions: 0, completed: 0, incomplete: 0 };
  const breaks = { activeSeconds: 0, sessions: 0, completed: 0, incomplete: 0 };
  const modes = new Map();
  const taskDistribution = new Map();
  const breakDistributionMap = new Map();
  const selected = (Array.isArray(sessions) ? sessions : []).filter(session => {
    const date = instant(session.startedAt || session.endedAt);
    return date !== null && date >= bounds.start.getTime() && date < bounds.end.getTime();
  });
  for (const session of selected) {
    const seconds = sessionActiveSeconds(session);
    const kind = session.kind === 'break' ? 'break' : 'focus';
    const status = sessionStatus(session);
    const day = dayMap.get(activityDate(session.startedAt || session.endedAt));
    if (day) {
      day.activeSeconds += seconds;
      day.sessions += 1;
      if (kind === 'focus') day.focusSeconds += seconds;
      else day.breakSeconds += seconds;
      day[status === 'completed' ? 'completedSessions' : 'incompleteSessions'] += 1;
    }
    const bucket = kind === 'focus' ? focus : breaks;
    bucket.activeSeconds += seconds;
    bucket.sessions += 1;
    bucket[status] += 1;
    if (kind === 'break') {
      const category = session.breakCategory || 'uncategorized';
      const categoryRow = breakDistributionMap.get(category) || { category, activeSeconds: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
      categoryRow.activeSeconds += seconds;
      categoryRow.sessions += 1;
      categoryRow[status === 'completed' ? 'completedSessions' : 'incompleteSessions'] += 1;
      breakDistributionMap.set(category, categoryRow);
    }
    const mode = session.mode === 'pomodoro' ? 'pomodoro' : 'standard';
    const modeRow = modes.get(mode) || { mode, activeSeconds: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
    modeRow.activeSeconds += seconds;
    modeRow.sessions += 1;
    modeRow[status === 'completed' ? 'completedSessions' : 'incompleteSessions'] += 1;
    modes.set(mode, modeRow);
    if (kind === 'focus') {
      const taskId = session.taskId == null ? null : String(session.taskId);
      const task = (tasks || []).find(item => item.id != null && String(item.id) === taskId);
      const key = taskId || '__unassigned__';
      const row = taskDistribution.get(key) || { taskId, title: task?.title || (taskId ? 'Unknown task' : 'Unassigned'), activeSeconds: 0, sessions: 0, completedSessions: 0, incompleteSessions: 0 };
      row.activeSeconds += seconds;
      row.sessions += 1;
      row[status === 'completed' ? 'completedSessions' : 'incompleteSessions'] += 1;
      taskDistribution.set(key, row);
    }
  }
  const taskRows = (tasks || []).filter(task => {
    const dates = [activityDate(task.dateBucket), activityDate(task.completedAt), activityDate(task.createdAt)].filter(Boolean);
    return dates.some(date => date >= bounds.startDate && date < bounds.endDate);
  });
  const eventCount = (taskCompletionEvents || []).filter(event => {
    const date = instant(event.occurredAt);
    return date !== null && date >= bounds.start.getTime() && date < bounds.end.getTime();
  }).length;
  const taskTotals = {
    total: taskRows.length,
    completed: taskRows.filter(task => complete(task.completed)).length,
    incomplete: taskRows.filter(task => !complete(task.completed)).length,
    completionCount: Math.max(eventCount, taskRows.filter(task => complete(task.completed)).length),
  };
  const daily = days.map(day => ({ ...day, focusMinutes: Math.floor(day.focusSeconds / 60), breakMinutes: Math.floor(day.breakSeconds / 60) }));
  const modeDistribution = [...modes.values()].sort((a, b) => a.mode.localeCompare(b.mode));
  const modeDistributionByMode = Object.fromEntries(modeDistribution.map(row => [row.mode, row]));
  const perTask = [...taskDistribution.values()].sort((a, b) => b.activeSeconds - a.activeSeconds);
  const taskDistributionById = Object.fromEntries(perTask.map(row => [row.taskId || 'unassigned', row]));
  const breakDistribution = [...breakDistributionMap.values()].sort((a, b) => a.category.localeCompare(b.category));
  const totalSeconds = focus.activeSeconds + breaks.activeSeconds;
  return {
    period: bounds.period, timeZone: ACTIVITY_TIME_ZONE,
    startDate: bounds.startDate, endDate: bounds.endDate, startAt: bounds.startAt, endAt: bounds.endAt,
    activeSeconds: totalSeconds, totalSeconds,
    focusSeconds: focus.activeSeconds, breakSeconds: breaks.activeSeconds,
    focusMinutes: Math.floor(focus.activeSeconds / 60), breakMinutes: Math.floor(breaks.activeSeconds / 60),
    sessions: focus.sessions, totalSessions: selected.length, focusSessions: focus.sessions, breakSessions: breaks.sessions,
    completedSessions: focus.completed + breaks.completed, incompleteSessions: focus.incomplete + breaks.incomplete,
    completedFocusSessions: focus.completed, incompleteFocusSessions: focus.incomplete,
    focusCompleted: focus.completed, focusIncomplete: focus.incomplete,
    breakCompleted: breaks.completed, breakIncomplete: breaks.incomplete,
    focus, break: breaks, perDay: daily, daily, byDay: daily, dailyBars: daily,
    taskDistribution: perTask, perTask, byTask: perTask, taskBreakdown: perTask, taskDistributionById,
    modeDistribution, modes: modeDistribution, byMode: modeDistributionByMode, modeDistributionByMode,
    pomodoroSeconds: modeDistribution.find(row => row.mode === 'pomodoro')?.activeSeconds || 0,
    standardSeconds: modeDistribution.find(row => row.mode === 'standard')?.activeSeconds || 0,
    breakDistribution, breaks: breakDistribution,
    completionCounts: { focus: { completed: focus.completed, incomplete: focus.incomplete }, break: { completed: breaks.completed, incomplete: breaks.incomplete } },
    taskTotals, taskCompletionTotals: taskTotals, taskCompletions: taskTotals.completionCount,
    tasksCompleted: taskTotals.completed, tasksTotal: taskTotals.total,
  };
}

export function canonicalActivityDays(sessions = [], tasks = []) {
  const days = new Set();
  for (const session of sessions) {
    if (session.kind !== 'break' && sessionActiveSeconds(session) > 0) {
      const date = activityDate(session.endedAt || session.startedAt);
      if (date) days.add(date);
    }
  }
  for (const task of tasks) {
    if (complete(task.completed)) {
      const date = activityDate(task.completedAt || task.dateBucket);
      if (date) days.add(date);
    }
  }
  return [...days].sort();
}

export function calculateStreak(days = [], reference = new Date()) {
  const valid = [...new Set(days.filter(validDateParts))].sort();
  const set = new Set(valid);
  const today = activityDate(reference) || activityDate(new Date());
  let anchor = set.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (set.has(anchor)) { current += 1; anchor = addDays(anchor, -1); }
  let longest = 0;
  for (const day of valid) {
    if (set.has(addDays(day, -1))) continue;
    let length = 1;
    for (let cursor = addDays(day, 1); set.has(cursor); cursor = addDays(cursor, 1)) length += 1;
    longest = Math.max(longest, length);
  }
  return { current, longest, days: valid };
}

export const streakForDays = calculateStreak;

export function aggregateActivity(input = {}, tasksOrPeriod = [], periodArgument = 'today', referenceArgument) {
  const positional = Array.isArray(input);
  const sessions = positional ? input : (Array.isArray(input.sessions) ? input.sessions : []);
  const tasks = positional ? (Array.isArray(tasksOrPeriod) ? tasksOrPeriod : []) : (Array.isArray(input.tasks) ? input.tasks : []);
  const period = normalizeActivityPeriod(positional ? (Array.isArray(tasksOrPeriod) ? periodArgument : tasksOrPeriod) : input.period) || 'today';
  const reference = positional ? referenceArgument : input.reference;
  const events = positional ? [] : (Array.isArray(input.taskCompletionEvents) ? input.taskCompletionEvents : []);
  const bounds = periodBounds(period, reference || new Date());
  const current = aggregateRange(bounds, sessions, tasks, events);
  const previous = aggregateRange(previousPeriodBounds(period, reference || new Date()), sessions, tasks, events);
  const activityDays = canonicalActivityDays(sessions, tasks);
  const dailyGoalSeconds = numberValue(positional ? 0 : input.dailyGoalSeconds) || 0;
  const streak = calculateStreak(activityDays, reference || new Date());
  const result = { ...current, dailyGoalSeconds, dailyGoalMinutes: Math.floor(dailyGoalSeconds / 60), studyGoal: { dailyGoalSeconds, dailyGoalMinutes: Math.floor(dailyGoalSeconds / 60) }, activityDays, streak, currentStreak: streak.current, streakDays: streak.current, longestStreak: streak.longest, previous, previousPeriod: previous, previousPeriodHasRecords: previous.totalSessions > 0 || previous.taskTotals.completionCount > 0 };
  return result;
}

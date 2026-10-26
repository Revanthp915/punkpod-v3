/**
 * A dependency-free timer model.
 *
 * The model deliberately has no knowledge of the DOM, storage, or an overlay.
 * A host can persist `snapshot()` and feed the model a monotonic-ish clock.
 */

const MAX_DURATION_MINUTES = 24 * 60;
const MAX_POMODORO_INTERVALS = 12;
const SUSPEND_GAP_MS = 5_000;
const EPSILON = 1e-9;

export const BREAK_CATEGORIES = Object.freeze([
  'short',
  'long',
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'rest',
  'custom',
]);

/**
 * The values used by the original browser timer are kept editable here.  The
 * standard focus default is intentionally 60 minutes; the legacy 25 minute
 * focus value belongs to Pomodoro.
 */
export const DEFAULT_TIMER_SETTINGS = Object.freeze({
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
});

const PHASES = Object.freeze(['focus', ...BREAK_CATEGORIES]);
const MODES = Object.freeze(['standard', 'pomodoro']);

let generatedId = 0;

function clone(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(clone);
  const result = {};
  for (const [key, item] of Object.entries(value)) result[key] = clone(item);
  return result;
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(value, key) {
  return isObject(value) && Object.prototype.hasOwnProperty.call(value, key);
}

function numberOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function durationMinutes(value, fallback) {
  const parsed = numberOr(value, fallback);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_DURATION_MINUTES, Math.max(1, Math.round(parsed)));
}

function durationSeconds(value, fallback) {
  const parsed = numberOr(value, fallback);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(MAX_DURATION_MINUTES * 60, parsed);
}

function intervalCount(value, fallback = DEFAULT_TIMER_SETTINGS.pomodoroIntervals) {
  const parsed = numberOr(value, fallback);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_POMODORO_INTERVALS, Math.max(1, Math.round(parsed)));
}

function booleanValue(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function firstDefined(...values) {
  return values.find(value => value !== undefined && value !== null);
}

function sourceSettings(saved) {
  const root = isObject(saved) ? saved : {};
  const nested = isObject(root.timerSettings) ? root.timerSettings : {};
  const directSettings = isObject(root.settings) ? root.settings : {};
  // Accept the old flat object (`{ focus, shortBreak, ... }`) as well as the
  // newer `{ settings: { ... } }` and application `{ timerSettings: { ... } }`
  // envelopes.  Metadata keys are harmless here because normalisation only
  // reads known setting names.
  const settings = { ...root, ...nested, ...directSettings };
  const breaks = isObject(root.breaks) ? root.breaks : isObject(settings.breaks) ? settings.breaks : {};

  // Keep aliases accepted by the old browser state and by simple integrations.
  for (const category of BREAK_CATEGORIES) {
    if (settings[category] === undefined && breaks[category] !== undefined) settings[category] = breaks[category];
  }
  if (settings.shortBreak === undefined) settings.shortBreak = firstDefined(settings.short, breaks.short);
  if (settings.longBreak === undefined) settings.longBreak = firstDefined(settings.long, breaks.long);
  if (settings.pomodoroIntervals === undefined) {
    settings.pomodoroIntervals = firstDefined(settings.intervals, settings.cycleTarget, root.pomodoroIntervals);
  }
  return { root, settings };
}

function normaliseSettings(raw = {}) {
  const source = isObject(raw) ? raw : {};
  const settings = {
    focus: durationMinutes(source.focus, DEFAULT_TIMER_SETTINGS.focus),
    pomodoro: durationMinutes(source.pomodoro, DEFAULT_TIMER_SETTINGS.pomodoro),
    shortBreak: durationMinutes(source.shortBreak, DEFAULT_TIMER_SETTINGS.shortBreak),
    longBreak: durationMinutes(source.longBreak, DEFAULT_TIMER_SETTINGS.longBreak),
    breakfast: durationMinutes(source.breakfast, DEFAULT_TIMER_SETTINGS.breakfast),
    lunch: durationMinutes(source.lunch, DEFAULT_TIMER_SETTINGS.lunch),
    dinner: durationMinutes(source.dinner, DEFAULT_TIMER_SETTINGS.dinner),
    snack: durationMinutes(source.snack, DEFAULT_TIMER_SETTINGS.snack),
    rest: durationMinutes(source.rest, DEFAULT_TIMER_SETTINGS.rest),
    custom: durationMinutes(source.custom, DEFAULT_TIMER_SETTINGS.custom),
    pomodoroIntervals: intervalCount(source.pomodoroIntervals),
  };
  return settings;
}

function focusWasProvided(settings) {
  return hasOwn(settings, 'focus');
}

function focusValue(settings) {
  const value = Number(settings.focus);
  return Number.isFinite(value) ? value : null;
}

/**
 * Migrate both the old flat `timerSettings` object and the versioned shape.
 *
 * An unversioned value of 25 minutes cannot tell whether it was an old
 * Standard Focus default or an intentional Pomodoro-like custom choice.  It
 * therefore moves to the new 60 minute Standard Focus default unless the
 * caller persisted the explicitFocus marker.
 */
export function migrateTimerPreferences(saved) {
  const { root, settings: rawSettings } = sourceSettings(saved);
  const versionNumber = Number(root.version);
  const isVersioned = Number.isFinite(versionNumber) && versionNumber >= 2;
  const explicitMarker = firstDefined(
    root.explicitFocus,
    root.focusExplicit,
    root.focusWasExplicit,
    root.customFocus,
    rawSettings.explicitFocus,
    rawSettings.focusExplicit,
  );
  const explicitFlag = booleanValue(explicitMarker);
  const suppliedFocus = focusValue(rawSettings);
  const nonLegacyFocus = suppliedFocus !== null && suppliedFocus !== 25;
  let explicitFocus = explicitFlag || nonLegacyFocus;
  let migrationNotice;

  const migratedSettings = { ...rawSettings };
  if (!isVersioned && focusWasProvided(rawSettings) && suppliedFocus === 25 && !explicitFlag) {
    migratedSettings.focus = DEFAULT_TIMER_SETTINGS.focus;
    migrationNotice = 'Your old 25-minute focus value was ambiguous, so Standard Focus now uses 60 minutes. Choose 25 minutes explicitly if that is your preferred custom setting.';
    explicitFocus = false;
  }

  const result = {
    version: 2,
    settings: normaliseSettings(migratedSettings),
    explicitFocus: Boolean(explicitFocus),
  };
  if (migrationNotice) result.migrationNotice = migrationNotice;
  else if (typeof root.migrationNotice === 'string' && root.migrationNotice.trim()) result.migrationNotice = root.migrationNotice;
  return result;
}

function defaultId() {
  generatedId += 1;
  return `timer-${Date.now().toString(36)}-${generatedId.toString(36)}`;
}

function safeId(idFactory) {
  try {
    const value = idFactory?.();
    if (value !== undefined && value !== null && String(value)) return String(value);
  } catch {
    // A host-provided id factory is optional.  Falling back keeps the timer
    // model usable when a storage or test adapter has a transient failure.
  }
  return defaultId();
}

function finiteTime(value, fallback) {
  if (value instanceof Date) {
    const dateValue = value.getTime();
    return Number.isFinite(dateValue) ? dateValue : fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isoTime(value) {
  const parsed = finiteTime(value, Date.now());
  return new Date(parsed).toISOString();
}

function parseStoredTime(value) {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
    return null;
  }
  if (value instanceof Date) return finiteTime(value, null);
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanSeconds(value, fallback = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, parsed);
}

function roundSeconds(value) {
  const rounded = Math.round(Number(value) * 1000) / 1000;
  return Math.abs(rounded) < EPSILON ? 0 : rounded;
}

function validMode(value) {
  return MODES.includes(value) ? value : null;
}

function validPhase(value) {
  return PHASES.includes(value) ? value : null;
}

function phaseIsFocus(phase) {
  return phase === 'focus';
}

function phaseSettingKey(mode, phase) {
  if (phase === 'focus') return mode === 'pomodoro' ? 'pomodoro' : 'focus';
  if (phase === 'short') return 'shortBreak';
  if (phase === 'long') return 'longBreak';
  return phase;
}

function kindFor(phase) {
  return phaseIsFocus(phase) ? 'focus' : 'break';
}

function normaliseTaskId(value) {
  return value === undefined ? null : value;
}

function savedState(saved) {
  if (!isObject(saved)) return {};
  if (isObject(saved.state)) return saved.state;
  if (isObject(saved.timer)) return saved.timer;
  return saved;
}

function legacyModePhase(saved, currentMode = 'standard', currentPhase = 'focus') {
  const mode = validMode(saved.mode) || (saved.kind === 'pomodoro' ? 'pomodoro' : currentMode);
  const candidate = saved.phase === 'break'
    ? firstDefined(saved.breakCategory, saved.breakMode, 'short')
    : (saved.phase || (saved.kind === 'focus' || saved.kind === 'pomodoro' ? 'focus' : firstDefined(saved.breakCategory, saved.breakMode, saved.kind)));
  const phase = validPhase(candidate) || currentPhase;
  return { mode, phase };
}

/**
 * Timer state machine.  Each instance owns all mutable state, so multiple
 * timers (including a visual overlay and a room timer) cannot affect one
 * another.
 */
export class TimerEngine {
  constructor({ preferences, saved, now, idFactory } = {}) {
    this._idFactory = typeof idFactory === 'function' ? idFactory : defaultId;
    this._now = now;
    this._preferences = migrateTimerPreferences(preferences);
    this._lastTickMs = null;
    this._startedAtMs = null;
    this._event = null;
    this._eventId = null;
    this._lastOutcome = null;
    this._durationWasExplicit = false;
    this._cycleTarget = this._preferences.settings.pomodoroIntervals;

    const stored = savedState(saved);
    if (Object.keys(stored).length) this._restore(stored);
    else this._beginReady({ mode: 'standard', phase: 'focus', taskId: null, resetCycle: true });
  }

  get preferences() {
    return clone(this._preferences);
  }

  set preferences(value) {
    this.setPreferences(value);
  }

  get state() {
    return this.snapshot();
  }

  /**
   * Update defaults for future intervals.  The currently captured duration
   * and Pomodoro cycle target are intentionally left untouched.
   */
  setPreferences(value) {
    this._preferences = migrateTimerPreferences(value);
    return this.preferences;
  }

  updatePreferences(value) {
    return this.setPreferences(value);
  }

  _clock(value) {
    if (value !== undefined) return finiteTime(value, Date.now());
    if (typeof this._now === 'function') return finiteTime(this._now(), Date.now());
    if (this._now !== undefined) return finiteTime(this._now, Date.now());
    return Date.now();
  }

  _newSessionId() {
    return safeId(this._idFactory);
  }

  _durationFor(mode, phase) {
    const key = phaseSettingKey(mode, phase);
    return durationMinutes(this._preferences.settings[key], DEFAULT_TIMER_SETTINGS[key]) * 60;
  }

  _beginReady({ mode, phase, taskId, resetCycle = false, durationSeconds: planned, cycleTarget } = {}) {
    const safeMode = validMode(mode) || 'standard';
    const safePhase = validPhase(phase) || 'focus';
    const plannedSeconds = durationSeconds(planned, this._durationFor(safeMode, safePhase));
    if (resetCycle || safeMode !== 'pomodoro') this._cycleTarget = intervalCount(cycleTarget, this._preferences.settings.pomodoroIntervals);
    else if (cycleTarget !== undefined) this._cycleTarget = intervalCount(cycleTarget, this._cycleTarget);

    const active = 0;
    this._state = {
      sessionId: this._newSessionId(),
      mode: safeMode,
      phase: safePhase,
      durationSeconds: roundSeconds(plannedSeconds),
      remainingSeconds: roundSeconds(plannedSeconds),
      activeSeconds: active,
      status: 'ready',
      taskId: normaliseTaskId(taskId),
      completedIntervals: resetCycle || safeMode !== 'pomodoro' ? 0 : this._state?.completedIntervals || 0,
      startedAt: null,
    };
    this._durationWasExplicit = planned !== undefined;
    this._startedAtMs = null;
    this._lastTickMs = null;
    this._event = null;
    this._eventId = `timer-event:${this._state.sessionId}`;
    this._lastOutcome = null;
    return this.snapshot();
  }

  _restore(stored) {
    const legacy = legacyModePhase(stored);
    const mode = legacy.mode;
    const phase = legacy.phase;
    const settingsDuration = this._durationFor(mode, phase);
    const rawRemaining = firstDefined(stored.remainingSeconds, stored.remaining);
    const rawActive = firstDefined(stored.activeSeconds, stored.elapsedSeconds);
    // Old browser saves did not persist durationSeconds.  When both sides of
    // the countdown are present, infer the old planned duration so a migrated
    // 25-minute active timer is never silently replaced by today's 60-minute
    // default.
    const storedDurationValue = firstDefined(stored.durationSeconds, stored.plannedSeconds);
    const inferredDuration = Number(rawRemaining) + Number(rawActive);
    const durationValue = storedDurationValue === undefined
      && Number.isFinite(inferredDuration)
      && inferredDuration > 0
      ? inferredDuration
      : firstDefined(storedDurationValue, settingsDuration);
    const storedDuration = numberOr(durationValue, settingsDuration);
    const planned = durationSeconds(storedDuration, settingsDuration);
    let remaining;
    let active;
    if (rawRemaining !== undefined && Number.isFinite(Number(rawRemaining))) {
      remaining = Math.min(planned, cleanSeconds(rawRemaining));
      active = cleanSeconds(rawActive, planned - remaining);
    } else {
      active = Math.min(planned, cleanSeconds(rawActive));
      remaining = Math.max(0, planned - active);
    }
    active = Math.min(planned, active);
    remaining = Math.min(planned, Math.max(0, remaining));
    // A persisted active timer is never allowed to become completed merely by
    // opening a new page.  Its exact remaining/elapsed values are retained.
    const persistedStatus = ['ready', 'running', 'paused', 'completed', 'cancelled'].includes(stored.status)
      ? stored.status
      : (stored.running ? 'running' : (active > EPSILON || stored.startedAt ? 'paused' : 'ready'));
    const restoredStatus = persistedStatus === 'running' ? 'paused' : persistedStatus;
    const startedAt = stored.startedAt ? (typeof stored.startedAt === 'string' ? stored.startedAt : isoTime(stored.startedAt)) : null;
    this._state = {
      sessionId: stored.sessionId ? String(stored.sessionId) : this._newSessionId(),
      mode,
      phase,
      durationSeconds: roundSeconds(planned),
      remainingSeconds: roundSeconds(remaining),
      activeSeconds: roundSeconds(active),
      status: restoredStatus,
      taskId: normaliseTaskId(stored.taskId),
      completedIntervals: mode === 'pomodoro' ? Math.max(0, Math.min(MAX_POMODORO_INTERVALS, Math.round(numberOr(stored.completedIntervals, 0)))) : 0,
      startedAt,
    };
    this._cycleTarget = intervalCount(firstDefined(stored.cycleTarget, stored.pomodoroIntervals), this._preferences.settings.pomodoroIntervals);
    this._durationWasExplicit = stored.durationSeconds !== undefined || stored.plannedSeconds !== undefined;
    this._startedAtMs = parseStoredTime(startedAt);
    this._lastTickMs = null;
    this._event = null;
    this._eventId = stored.clientEventId ? String(stored.clientEventId) : `timer-event:${this._state.sessionId}`;
    this._lastOutcome = restoredStatus === 'completed' ? 'completed' : restoredStatus === 'cancelled' ? 'incomplete' : null;
  }

  _requireConfiguration(options = {}) {
    const mode = options.mode === undefined ? this._state.mode : validMode(options.mode);
    const phase = options.phase === undefined ? this._state.phase : validPhase(options.phase);
    if (!mode) throw new TypeError('mode must be standard or pomodoro');
    if (!phase) throw new TypeError(`phase must be one of ${PHASES.join(', ')}`);
    return { mode, phase };
  }

  /** Configure a new ready interval. Active timers require an explicit reset. */
  configure(options = {}) {
    const { mode, phase } = this._requireConfiguration(options);
    const active = this._state.status === 'running' || this._state.status === 'paused';
    const explicitReset = Boolean(options.resetActive || options.reset || options.force);
    if (active && !explicitReset) throw new Error('cannot configure an active timer without resetActive: true');

    const planned = options.durationMinutes === undefined || options.durationMinutes === null
      ? undefined
      : numberOr(options.durationMinutes, NaN);
    if (planned !== undefined && (!Number.isFinite(planned) || planned <= 0 || planned > MAX_DURATION_MINUTES)) {
      throw new RangeError(`durationMinutes must be greater than 0 and at most ${MAX_DURATION_MINUTES}`);
    }
    const taskId = hasOwn(options, 'taskId') ? options.taskId : this._state.taskId;
    return this._beginReady({
      mode,
      phase,
      taskId,
      resetCycle: true,
      durationSeconds: planned === undefined ? undefined : planned * 60,
    });
  }

  _completionEvent(status, nowMs) {
    if (this._event) return clone(this._event);
    const endedAt = isoTime(nowMs);
    const event = {
      clientEventId: this._eventId || `timer-event:${this._state.sessionId}`,
      taskId: this._state.taskId,
      mode: this._state.mode,
      kind: kindFor(this._state.phase),
      breakCategory: phaseIsFocus(this._state.phase) ? null : this._state.phase,
      startedAt: this._state.startedAt || isoTime(nowMs),
      endedAt,
      activeSeconds: roundSeconds(this._state.activeSeconds),
      plannedSeconds: roundSeconds(this._state.durationSeconds),
      status,
    };
    this._event = event;
    return clone(event);
  }

  _advance(nowMs) {
    if (this._state.status !== 'running') return null;
    const current = finiteTime(nowMs, Date.now());
    const previous = this._lastTickMs === null ? current : this._lastTickMs;
    const elapsedMs = current - previous;
    if (elapsedMs < 0) {
      this._lastTickMs = current;
      return null;
    }
    if (elapsedMs > SUSPEND_GAP_MS) {
      this._state.status = 'paused';
      this._lastTickMs = null;
      return null;
    }

    const elapsedSeconds = elapsedMs / 1000;
    const increment = Math.min(this._state.remainingSeconds, Math.max(0, elapsedSeconds));
    this._state.activeSeconds = Math.min(this._state.durationSeconds, this._state.activeSeconds + increment);
    this._state.remainingSeconds = Math.max(0, this._state.durationSeconds - this._state.activeSeconds);
    this._state.activeSeconds = roundSeconds(this._state.activeSeconds);
    this._state.remainingSeconds = roundSeconds(this._state.remainingSeconds);
    if (this._state.remainingSeconds <= EPSILON) {
      this._state.remainingSeconds = 0;
      this._state.activeSeconds = roundSeconds(this._state.durationSeconds);
      this._state.status = 'completed';
      this._lastTickMs = null;
      this._lastOutcome = 'completed';
      if (this._state.mode === 'pomodoro' && phaseIsFocus(this._state.phase)) {
        this._state.completedIntervals = Math.min(MAX_POMODORO_INTERVALS, this._state.completedIntervals + 1);
      }
      return this._completionEvent('completed', current);
    }
    this._lastTickMs = current;
    return null;
  }

  start(nowMs) {
    if (this._state.status !== 'ready' && this._state.status !== 'paused') return this.snapshot();
    const current = this._clock(nowMs);
    if (this._state.remainingSeconds <= EPSILON) {
      this._state.remainingSeconds = roundSeconds(this._state.durationSeconds);
      this._state.activeSeconds = 0;
    }
    if (!this._state.startedAt) {
      this._state.startedAt = isoTime(current);
      this._startedAtMs = current;
    } else if (this._startedAtMs === null) {
      this._startedAtMs = parseStoredTime(this._state.startedAt);
    }
    this._state.status = 'running';
    this._lastTickMs = current;
    return this.snapshot();
  }

  pause(nowMs) {
    if (this._state.status !== 'running') return this.snapshot();
    const completion = this._advance(this._clock(nowMs));
    if (completion) return completion;
    this._state.status = 'paused';
    this._lastTickMs = null;
    return this.snapshot();
  }

  tick(nowMs) {
    if (this._state.status !== 'running') return null;
    return this._advance(this._clock(nowMs));
  }

  cancel(nowMs) {
    const current = this._clock(nowMs);
    if (this._state.status === 'running') this._advance(current);
    if (this._state.status === 'completed' || this._state.status === 'cancelled') return null;
    this._state.status = 'cancelled';
    this._lastTickMs = null;
    this._lastOutcome = 'incomplete';
    if (this._state.activeSeconds <= EPSILON) return null;
    return this._completionEvent('incomplete', current);
  }

  reset() {
    const current = this._state;
    const planned = this._durationWasExplicit ? current.durationSeconds : undefined;
    return this._beginReady({
      mode: current.mode,
      phase: current.phase,
      taskId: current.taskId,
      resetCycle: false,
      durationSeconds: planned,
      cycleTarget: current.mode === 'pomodoro' ? this._cycleTarget : this._preferences.settings.pomodoroIntervals,
    });
  }

  _advancePhase({ skipped = false } = {}) {
    const current = this._state;
    let nextPhase = current.phase;
    let completedIntervals = current.completedIntervals;
    let cycleTarget = this._cycleTarget;

    if (current.mode === 'pomodoro') {
      if (phaseIsFocus(current.phase)) {
        if (current.status === 'completed' && !skipped) {
          nextPhase = completedIntervals >= cycleTarget ? 'long' : 'short';
        } else {
          // A cancelled focus is not a completed interval; retry focus.
          nextPhase = 'focus';
        }
      } else {
        // Both completed and skipped/cancelled breaks lead to focus.  A long
        // break closes the old cycle, even when it was skipped.
        nextPhase = 'focus';
        if (current.phase === 'long') {
          completedIntervals = 0;
          cycleTarget = this._preferences.settings.pomodoroIntervals;
        }
      }
    } else if (current.status === 'completed' && phaseIsFocus(current.phase)) {
      // Standard mode has no automatic cycle, but next() still prepares the
      // same configured interval for a host's explicit next action.
      nextPhase = current.phase;
    } else if (!phaseIsFocus(current.phase)) {
      nextPhase = current.phase;
    }

    this._cycleTarget = intervalCount(cycleTarget, this._preferences.settings.pomodoroIntervals);
    return this._beginReady({
      mode: current.mode,
      phase: nextPhase,
      taskId: current.taskId,
      resetCycle: false,
      cycleTarget: this._cycleTarget,
    }) && this._setCompletedIntervals(completedIntervals);
  }

  _setCompletedIntervals(value) {
    this._state.completedIntervals = this._state.mode === 'pomodoro'
      ? Math.max(0, Math.min(MAX_POMODORO_INTERVALS, Math.round(value)))
      : 0;
    return this.snapshot();
  }

  /**
   * Prepare the next interval without starting it.  A ready break can be
   * called again to skip it without recording a zero-duration event.
   */
  next() {
    const status = this._state.status;
    if (status === 'running' || status === 'paused') throw new Error('cannot advance an active timer');
    const skipReadyBreak = status === 'ready' && !phaseIsFocus(this._state.phase);
    return this._advancePhase({ skipped: skipReadyBreak || status === 'cancelled' });
  }

  snapshot() {
    const state = this._state;
    return {
      sessionId: state.sessionId,
      mode: state.mode,
      phase: state.phase,
      durationSeconds: roundSeconds(state.durationSeconds),
      remainingSeconds: roundSeconds(state.remainingSeconds),
      activeSeconds: roundSeconds(state.activeSeconds),
      status: state.status,
      taskId: state.taskId,
      completedIntervals: state.completedIntervals,
      startedAt: state.startedAt,
      // These captured values make persisted state safe across settings edits.
      cycleTarget: this._cycleTarget,
      clientEventId: this._eventId || `timer-event:${state.sessionId}`,
      running: state.status === 'running',
    };
  }
}

/** Format a countdown using total minutes, matching the browser timer UI. */
export function timerDisplay(state = {}) {
  const source = isObject(state) ? state : {};
  const raw = firstDefined(source.remainingSeconds, source.remaining, 0);
  const seconds = Math.max(0, Math.ceil(numberOr(raw, 0) - EPSILON));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

/** Return elapsed progress as a clamped 0..1 ratio. */
export function timerProgress(state = {}) {
  const source = isObject(state) ? state : {};
  const duration = numberOr(source.durationSeconds, 0);
  const remaining = Math.max(0, numberOr(firstDefined(source.remainingSeconds, source.remaining), duration));
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(1, Math.max(0, (duration - remaining) / duration));
}

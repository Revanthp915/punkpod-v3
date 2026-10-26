import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TIMER_SETTINGS,
  TimerEngine,
  migrateTimerPreferences,
  timerDisplay,
  timerProgress,
} from '../src/timer.js';

const MINUTE = 60_000;

function ids(prefix = 'session') {
  let count = 0;
  return () => `${prefix}-${++count}`;
}

function configured(options = {}) {
  const timer = new TimerEngine({ idFactory: ids(), ...options });
  timer.configure({ mode: 'standard', phase: 'focus', resetActive: true });
  return timer;
}

function complete(timer, startMs, plannedSeconds, stepMs = 5_000) {
  timer.start(startMs);
  const endMs = startMs + plannedSeconds * 1_000;
  let cursor = startMs;
  while (endMs - cursor > stepMs) {
    cursor += stepMs;
    assert.equal(timer.tick(cursor), null);
  }
  return timer.tick(endMs);
}

test('defaults expose the new standard focus and editable legacy breaks', () => {
  assert.deepEqual(DEFAULT_TIMER_SETTINGS, {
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
});

test('migration moves ambiguous unversioned 25-minute focus to 60 with notice', () => {
  const migrated = migrateTimerPreferences({ focus: 25, shortBreak: 7 });
  assert.equal(migrated.version, 2);
  assert.equal(migrated.settings.focus, 60);
  assert.equal(migrated.settings.shortBreak, 7);
  assert.equal(migrated.explicitFocus, false);
  assert.match(migrated.migrationNotice, /25-minute/);
  assert.match(migrated.migrationNotice, /60/);
});

test('migration preserves explicit 25 and non-25 custom focus values', () => {
  assert.equal(migrateTimerPreferences({ focus: 25, explicitFocus: true }).settings.focus, 25);
  assert.equal(migrateTimerPreferences({ focus: 25, explicitFocus: true }).explicitFocus, true);
  const custom = migrateTimerPreferences({ focus: 37 });
  assert.equal(custom.settings.focus, 37);
  assert.equal(custom.explicitFocus, true);
  assert.equal('migrationNotice' in custom, false);
  const v2 = migrateTimerPreferences({ version: 2, settings: { focus: 25 }, explicitFocus: false });
  assert.equal(v2.settings.focus, 25);
  assert.equal(v2.explicitFocus, false);
});

test('standard timer starts at 60 minutes and reports exact fractional active time', () => {
  const timer = new TimerEngine({ idFactory: ids(), now: () => 0 });
  assert.equal(timer.snapshot().durationSeconds, 60 * 60);
  timer.configure({ mode: 'standard', phase: 'focus', durationMinutes: 2 });
  timer.start(1_000);
  timer.tick(2_500);
  assert.equal(timer.snapshot().activeSeconds, 1.5);
  assert.equal(timer.snapshot().remainingSeconds, 118.5);
  assert.equal(timerProgress(timer.snapshot()), 1.5 / 120);
  assert.equal(timerDisplay(timer.snapshot()), '01:59');
  assert.equal(timerDisplay({ remainingSeconds: 1_498.326 }), '24:59');
});

test('custom standard breaks use their own captured setting and event category', () => {
  const timer = new TimerEngine({
    preferences: { version: 2, settings: { lunch: 45 }, explicitFocus: false },
    idFactory: ids(),
  });
  timer.configure({ mode: 'standard', phase: 'lunch', taskId: 'task-7' });
  assert.equal(timer.snapshot().durationSeconds, 45 * 60);
  const event = complete(timer, 0, 45 * 60);
  assert.deepEqual(event, {
    clientEventId: 'timer-event:session-2',
    taskId: 'task-7',
    mode: 'standard',
    kind: 'break',
    breakCategory: 'lunch',
    startedAt: '1970-01-01T00:00:00.000Z',
    endedAt: '1970-01-01T00:45:00.000Z',
    activeSeconds: 2_700,
    plannedSeconds: 2_700,
    status: 'completed',
  });
  assert.equal(timer.tick(46 * MINUTE), null);
});

test('Pomodoro focus uses 25 minutes, long break follows four completed intervals', () => {
  const timer = new TimerEngine({
    preferences: { version: 2, settings: { pomodoroIntervals: 4 }, explicitFocus: false },
    idFactory: ids('p'),
  });
  timer.configure({ mode: 'pomodoro', phase: 'focus', taskId: 'maths' });
  assert.equal(timer.snapshot().durationSeconds, 25 * 60);

  let clock = 0;
  for (let interval = 1; interval <= 4; interval += 1) {
    const event = complete(timer, clock, 25 * 60);
    assert.equal(event.status, 'completed');
    assert.equal(event.kind, 'focus');
    assert.equal(event.taskId, 'maths');
    assert.equal(timer.snapshot().completedIntervals, interval);
    clock += 25 * MINUTE;
    timer.next();
    assert.equal(timer.snapshot().status, 'ready');
    assert.equal(timer.snapshot().phase, interval === 4 ? 'long' : 'short');
    if (interval < 4) {
      const breakEvent = complete(timer, clock, 10 * 60);
      assert.equal(breakEvent.kind, 'break');
      timer.next();
      clock += 10 * MINUTE;
    }
  }
  assert.equal(timer.snapshot().phase, 'long');
  assert.equal(timer.snapshot().completedIntervals, 4);
  assert.equal(complete(timer, clock, 20 * 60).breakCategory, 'long');
  timer.next();
  assert.equal(timer.snapshot().phase, 'focus');
  assert.equal(timer.snapshot().completedIntervals, 0);
  assert.equal(timer.snapshot().status, 'ready');
});

test('pause/resume preserves active time and a suspend gap auto-pauses without catch-up', () => {
  const timer = configured();
  timer.start(0);
  timer.tick(1_250);
  timer.pause(2_500);
  assert.equal(timer.snapshot().activeSeconds, 2.5);
  assert.equal(timer.snapshot().status, 'paused');
  timer.start(20_000);
  timer.tick(26_000);
  assert.equal(timer.snapshot().status, 'paused');
  assert.equal(timer.snapshot().activeSeconds, 2.5);
  assert.equal(timer.snapshot().remainingSeconds, 3_597.5);
  timer.start(30_000);
  timer.tick(32_000);
  assert.equal(timer.snapshot().activeSeconds, 4.5);
});

test('restoring a running save is paused and does not apply wall-clock catch-up', () => {
  const original = configured();
  original.start(100);
  original.tick(2_100);
  const saved = original.snapshot();
  assert.equal(saved.status, 'running');
  const restored = new TimerEngine({
    preferences: { version: 2, settings: { focus: 10 }, explicitFocus: true },
    saved,
    now: () => 999_999,
    idFactory: ids('restored'),
  });
  assert.equal(restored.snapshot().status, 'paused');
  assert.equal(restored.snapshot().remainingSeconds, saved.remainingSeconds);
  assert.equal(restored.snapshot().activeSeconds, saved.activeSeconds);
  assert.equal(restored.snapshot().durationSeconds, saved.durationSeconds);
  restored.start(999_999);
  restored.tick(1_000_999);
  assert.equal(restored.snapshot().activeSeconds, saved.activeSeconds + 1);
});

test('legacy saves without planned duration infer the active interval instead of replacing it', () => {
  const restored = new TimerEngine({
    preferences: { version: 2, settings: { focus: 60 }, explicitFocus: false },
    saved: {
      kind: 'focus',
      remaining: 1_490,
      elapsedSeconds: 10,
      running: true,
      startedAt: '1970-01-01T00:00:00.000Z',
    },
    idFactory: ids('legacy'),
  });
  assert.equal(restored.snapshot().status, 'paused');
  assert.equal(restored.snapshot().durationSeconds, 1_500);
  assert.equal(restored.snapshot().remainingSeconds, 1_490);
  assert.equal(restored.snapshot().activeSeconds, 10);
});

test('configuration cannot replace an active countdown without explicit reset', () => {
  const timer = configured();
  timer.start(0);
  assert.throws(() => timer.configure({ mode: 'standard', phase: 'lunch' }), /active timer/);
  timer.configure({ mode: 'standard', phase: 'lunch', resetActive: true });
  assert.equal(timer.snapshot().status, 'ready');
  assert.equal(timer.snapshot().phase, 'lunch');
  assert.equal(timer.snapshot().durationSeconds, 45 * 60);
});

test('cancel creates one incomplete event only after positive active time; cancelled focus is not counted', () => {
  const timer = new TimerEngine({ idFactory: ids(), preferences: { version: 2, settings: { pomodoroIntervals: 2 }, explicitFocus: false } });
  timer.configure({ mode: 'pomodoro', phase: 'focus', taskId: 'task-cancel' });
  timer.start(0);
  assert.equal(timer.cancel(0), null);
  assert.equal(timer.snapshot().status, 'cancelled');
  assert.equal(timer.snapshot().completedIntervals, 0);
  assert.equal(timer.cancel(1), null);

  timer.next();
  timer.start(10);
  timer.tick(2_010);
  const incomplete = timer.cancel(3_010);
  assert.equal(incomplete.status, 'incomplete');
  assert.equal(incomplete.activeSeconds, 3);
  assert.equal(timer.cancel(4_010), null);
  assert.equal(timer.snapshot().completedIntervals, 0);
  timer.next();
  assert.equal(timer.snapshot().phase, 'focus');
});

test('preference changes apply to future intervals, not a captured active interval or cycle target', () => {
  const timer = new TimerEngine({
    preferences: { version: 2, settings: { pomodoro: 25, shortBreak: 10, pomodoroIntervals: 4 }, explicitFocus: false },
    idFactory: ids(),
  });
  timer.configure({ mode: 'pomodoro', phase: 'focus' });
  timer.setPreferences({ version: 2, settings: { pomodoro: 5, shortBreak: 3, pomodoroIntervals: 1 }, explicitFocus: false });
  assert.equal(timer.snapshot().durationSeconds, 25 * 60);
  complete(timer, 0, 25 * 60);
  timer.next();
  assert.equal(timer.snapshot().phase, 'short');
  assert.equal(timer.snapshot().durationSeconds, 3 * 60);
  complete(timer, 25 * MINUTE, 3 * 60);
  timer.next();
  assert.equal(timer.snapshot().phase, 'focus');
  assert.equal(timer.snapshot().durationSeconds, 5 * 60);
  // The original four-interval cycle target remains in force until long break.
  assert.equal(timer.snapshot().cycleTarget, 4);
});

test('task identity and event ids stay stable, and engines remain overlay-independent', () => {
  const first = new TimerEngine({ idFactory: ids('first') });
  const second = new TimerEngine({ idFactory: ids('second') });
  first.configure({ mode: 'standard', phase: 'focus', taskId: 'alpha' });
  second.configure({ mode: 'standard', phase: 'focus', taskId: 'beta' });
  first.start(0);
  second.start(0);
  const one = complete(first, 0, 60 * 60);
  assert.equal(one.taskId, 'alpha');
  assert.equal(one.clientEventId, 'timer-event:first-2');
  assert.equal(first.tick(3_600_001), null);
  assert.equal(second.snapshot().status, 'running');
  assert.equal(second.snapshot().activeSeconds, 0);
});

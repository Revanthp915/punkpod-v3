import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateActivity } from '../src/activity.js';

test('completed tasks appear in task totals without becoming focus time', () => {
  const stats = aggregateActivity({
    period: 'today',
    reference: '2026-10-21T06:30:00.000Z',
    sessions: [],
    tasks: [{
      id: 'task-1',
      title: 'Review electrostatics',
      completed: true,
      dateBucket: '2026-10-21',
      completedAt: '2026-10-21T07:00:00.000Z',
    }],
    taskCompletionEvents: [{
      eventType: 'task_completed',
      entityId: 'task-1',
      occurredAt: '2026-10-21T07:00:00.000Z',
    }],
  });

  assert.equal(stats.focusSeconds, 0);
  assert.equal(stats.totalSessions, 0);
  assert.equal(stats.taskTotals.total, 1);
  assert.equal(stats.taskTotals.completed, 1);
  assert.equal(stats.taskTotals.completionCount, 1);
  assert.equal(stats.tasksCompleted, 1);
  assert.equal(stats.tasksTotal, 1);
  assert.deepEqual(stats.taskDistribution, []);
});

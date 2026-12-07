import assert from 'node:assert/strict';
import test from 'node:test';
import { isRecurringDue, moveToWorkday } from './recurring-workdays';

test('workday schedules respect the chosen calendar when advancing and posting overdue entries', () => {
  const due = new Date('2026-07-02');
  const friday = new Date('2026-07-03');
  assert.deepEqual(moveToWorkday(due, 'weekdays', 1), friday);
  assert.deepEqual(moveToWorkday(due, 'us-workdays', 1), new Date('2026-07-06'));
  assert.equal(isRecurringDue(due, 'us-workdays', friday, friday), false);
  assert.deepEqual(moveToWorkday(new Date('2027-12-30'), 'us-workdays', 1), new Date('2028-01-03'));
  assert.deepEqual(moveToWorkday(new Date('2026-11-10'), 'us-trading-days', 1), new Date('2026-11-11'));
  assert.deepEqual(moveToWorkday(new Date('2026-11-25'), 'us-trading-days', 1), new Date('2026-11-27'));
  const saturday = new Date('2026-11-28');
  assert.equal(isRecurringDue(new Date('2026-11-27'), 'us-trading-days', saturday, saturday), true);

  const makeupSaturday = new Date('2026-10-10');
  assert.deepEqual(moveToWorkday(new Date('2026-10-01'), 'china-workdays'), new Date('2026-10-08'));
  assert.deepEqual(moveToWorkday(new Date('2026-10-09'), 'china-workdays', 1), makeupSaturday);
  assert.equal(isRecurringDue(makeupSaturday, 'china-workdays', makeupSaturday, makeupSaturday), true);
  assert.equal(isRecurringDue(makeupSaturday, 'weekdays', makeupSaturday, makeupSaturday), false);

  const unpublished = new Date('2028-01-01');
  assert.deepEqual(moveToWorkday(new Date('2027-12-31'), 'china-workdays', 1), unpublished);
  assert.equal(isRecurringDue(unpublished, 'china-workdays', unpublished, unpublished), false);
});

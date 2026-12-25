import assert from 'node:assert/strict';
import test from 'node:test';
import { monthRange, prepareRehearsalPoll, rehearsalDateResult, rehearsalDays } from '../public/rehearsal-polls.mjs';

test('a calendar period includes its endpoints and defaults to weekdays', () => {
  assert.deepEqual(monthRange('2028-02'), { start: '2028-02-01', end: '2028-02-29' });
  const days = rehearsalDays('2027-01-29', '2027-02-01');
  assert.deepEqual(days.filter(day => day.defaultSelected).map(day => day.date), ['2027-01-29', '2027-02-01']);
  assert.deepEqual(rehearsalDays('2027-02-30', '2027-03-01'), []);
});

test('only selected dates enter the poll and unanimity requires every participant', () => {
  const date = '2027-01-30';
  const poll = prepareRehearsalPoll({ title: 'Probe', start: '2027-01-29', end: '2027-02-01',
    selected: new Set([date, '2027-02-07']) }, { alice: 'Alice', chris: 'Chris' });
  assert.deepEqual(poll.dates, [date]);
  poll.votes.alice = [date];
  assert.deepEqual(rehearsalDateResult(poll, date), { names: ['Alice'], unanimous: false });
  poll.votes.chris = [];
  assert.equal(rehearsalDateResult(poll, date).unanimous, false);
  poll.votes.chris = [date];
  assert.deepEqual(rehearsalDateResult(poll, date), { names: ['Alice', 'Chris'], unanimous: true });
});

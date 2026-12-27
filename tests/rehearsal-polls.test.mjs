import assert from 'node:assert/strict';
import test from 'node:test';
import {
  monthRange, prepareRehearsalPoll, rehearsalDateResult, rehearsalDays,
  rehearsalResultShareText, rehearsalShareText,
} from '../public/rehearsal-polls.mjs';

test('a calendar period includes its endpoints and defaults to weekdays', () => {
  assert.deepEqual(monthRange('2028-02'), { start: '2028-02-01', end: '2028-02-29' });
  const days = rehearsalDays('2027-01-29', '2027-02-01');
  assert.deepEqual(days.filter(day => day.defaultSelected).map(day => day.date), ['2027-01-29', '2027-02-01']);
  assert.deepEqual(rehearsalDays('2027-02-30', '2027-03-01'), []);
});

test('the result message contains only unanimous dates with weekdays', () => {
  const dates = ['2027-07-01', '2027-07-02', '2027-07-03'];
  const poll = { title: 'Probe im Juli', dates, voters: ['anna', 'tim'], participants: { anna: 'Anna', tim: 'Tim' },
    votes: { anna: dates } };
  assert.equal(rehearsalResultShareText(poll), '');
  poll.votes.tim = [dates[0], dates[2]];
  assert.equal(rehearsalResultShareText(poll), 'Ergebnis Probe im Juli:\nDonnerstag, 01.07.2027\nSamstag, 03.07.2027');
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

test('a saved empty rehearsal answer does not receive a reminder', () => {
  const poll = { title: 'Probe im Juli', start: '2027-07-01', end: '2027-07-31',
    participants: { anna: 'Anna', tim: 'Tim', joerg: 'Jörg' }, voters: ['anna', 'tim', 'joerg'],
    votes: { anna: [], tim: ['2027-07-01'] } };
  assert.equal(rehearsalShareText(poll, 'link', 'Bitte den Aufbau einplanen.', true),
    'Jörg, bitte noch abstimmen!\n„Probe im Juli“ vom 01.07.2027 bis 31.07.2027\nBitte den Aufbau einplanen.\nHier abstimmen: link');
  assert.equal(rehearsalShareText({ ...poll, votes: { ...poll.votes, joerg: [] } }, 'link', '', true), '');
  assert.match(rehearsalShareText(poll, 'link'), /^Es gibt eine neue Probenumfrage/);
});

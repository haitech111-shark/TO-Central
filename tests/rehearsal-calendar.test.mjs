import assert from 'node:assert/strict';
import test from 'node:test';
import { scheduleRehearsal } from '../public/rehearsal-calendar.mjs';

test('a rehearsal is an all-day calendar event and retrying finds the existing event', async () => {
  const events = new Map();
  const calendar = {
    async create(id, event) {
      assert.equal(id, 'confirmed');
      assert.match(event.id, /^[0-9a-v]+$/);
      if (events.has(event.id)) throw new Error('Already exists.', { cause: 'conflict' });
      events.set(event.id, event);
    },
    get: async (_calendarId, id) => events.get(id),
  };
  const poll = { id: 'WxyZ', title: 'Probe im Dezember' };
  assert.equal(await scheduleRehearsal(calendar, 'confirmed', poll, '2027-12-31'), 'created');
  assert.equal(await scheduleRehearsal(calendar, 'confirmed', poll, '2027-12-31'), 'existing');
  assert.equal(events.size, 1);
  const [event] = events.values();
  assert.equal(event.summary, 'Probe TO');
  assert.deepEqual(event.start, { date: '2027-12-31' });
  assert.deepEqual(event.end, { date: '2028-01-01' });
  assert.equal(await scheduleRehearsal(calendar, 'confirmed', poll, '2028-01-01'), 'created');
  assert.equal(events.size, 2);
});

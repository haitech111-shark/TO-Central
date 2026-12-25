import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarTarget, needsCalendarSync, removeGigCalendarEvents, syncCalendarEvent } from '../public/gig-calendar.mjs';

const config = { inquiries: 'inquiries', confirmed: 'confirmed' };
const gig = { id: 'ad8de275-e866-46ef-a927-8fac23183916', title: 'Stadtfest', location: 'Marktplatz', date: '2027-12-31', status: 'inquiry', revision: 1 };

test('deleting a gig removes linked events in both calendars and leaves other events intact', async () => {
  const { calendar, entries } = calendarFixture();
  for (const [target, events] of Object.entries(entries)) {
    events.set(target, { id: target, extendedProperties: { shared: { toCentralGigId: gig.id } } });
    events.set('other', { id: 'other', extendedProperties: { shared: { toCentralGigId: 'other' } } });
  }
  await removeGigCalendarEvents(calendar, gig.id, config);
  await removeGigCalendarEvents(calendar, gig.id, config);
  assert.deepEqual([...entries.inquiries.keys(), ...entries.confirmed.keys()], ['other', 'other']);
});

function calendarFixture() {
  const entries = { inquiries: new Map(), confirmed: new Map() };
  const calendar = {
    find: async (target, gigId) => [...entries[target].values()].filter(event => event.extendedProperties.shared.toCentralGigId === gigId),
    create: async (target, event) => {
      assert.equal(entries[target].has(event.id), false);
      entries[target].set(event.id, event);
    },
    update: async (target, id, fields) => entries[target].set(id, { ...entries[target].get(id), ...fields }),
    move: async (source, id, target) => {
      const event = entries[source].get(id);
      entries[target].set(id, event);
      entries[source].delete(id);
      return event;
    },
    remove: async (target, id) => entries[target].delete(id),
  };
  return { calendar, entries };
}

test('a multi-day gig creates one all-day event through the inclusive end date', async () => {
  const { calendar, entries } = calendarFixture();
  await syncCalendarEvent(calendar, { ...gig, endDate: '2028-01-02' }, config);
  const [event] = entries.inquiries.values();
  assert.deepEqual(event.start, { date: '2027-12-31' });
  assert.deepEqual(event.end, { date: '2028-01-03' });
});

test('undated gigs stay out of both calendars and accepted gigs stay in inquiries', () => {
  assert.equal(calendarTarget({ ...gig, date: '' }), null);
  assert.equal(needsCalendarSync({ ...gig, date: '' }), false);
  assert.equal(needsCalendarSync({ ...gig, date: '', calendarSyncedRevision: 0 }), true);
  assert.equal(needsCalendarSync({ ...gig, calendarSyncedRevision: gig.revision }), false);
  assert.equal(calendarTarget({ ...gig, status: 'accepted' }), 'inquiries');
  assert.equal(calendarTarget({ ...gig, status: 'completed' }), 'confirmed');
});

test('dated inquiries create one all-day event, confirmation moves it, and rejection removes it', async () => {
  const { calendar, entries } = calendarFixture();
  await syncCalendarEvent(calendar, gig, config);
  await syncCalendarEvent(calendar, gig, config);
  assert.equal(entries.inquiries.size, 1);
  const original = [...entries.inquiries.values()][0];
  assert.equal(original.start.date, '2027-12-31');
  assert.equal(original.end.date, '2028-01-01');
  await syncCalendarEvent(calendar, { ...gig, date: '2028-01-02', status: 'confirmed', revision: 2 }, config);
  assert.equal(entries.inquiries.size, 0);
  assert.equal(entries.confirmed.get(original.id).start.date, '2028-01-02');
  await syncCalendarEvent(calendar, { ...gig, status: 'declined', revision: 3 }, config);
  assert.equal(entries.confirmed.size, 0);
});

test('a successful move followed by a failed update is recoverable without another event', async () => {
  const { calendar, entries } = calendarFixture();
  await syncCalendarEvent(calendar, gig, config);
  const revised = { ...gig, title: 'Neuer Titel', status: 'confirmed', revision: 2 };
  await assert.rejects(syncCalendarEvent({ ...calendar, update: async () => { throw new Error('Offline'); } }, revised, config), /Offline/);
  await syncCalendarEvent(calendar, revised, config);
  assert.equal(entries.inquiries.size, 0);
  assert.equal(entries.confirmed.size, 1);
  assert.equal([...entries.confirmed.values()][0].summary, revised.title);
});

test('clearing an existing date removes only the linked event', async () => {
  const { calendar, entries } = calendarFixture();
  await syncCalendarEvent(calendar, gig, config);
  await syncCalendarEvent(calendar, { ...gig, id: 'other', revision: 1 }, config);
  await syncCalendarEvent(calendar, { ...gig, date: '', revision: 2 }, config);
  assert.equal(entries.inquiries.size, 1);
  assert.equal([...entries.inquiries.values()][0].extendedProperties.shared.toCentralGigId, 'other');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareGig, preparePlanning, statusHistory } from '../public/gigs.mjs';

const fields = { title: ' Stadtfest ', date: '', location: ' Marktplatz ', notes: ' Rückruf ', status: 'completed' };

test('new gigs begin as inquiries and can be created without a date', () => {
  assert.deepEqual(prepareGig(fields).gig, {
    title: 'Stadtfest', date: '', location: 'Marktplatz', notes: 'Rückruf', status: 'inquiry', revision: 1,
  });
});

test('editing a gig increments its revision and can retain it as declined', () => {
  const { gig: existing } = prepareGig(fields);
  const { gig } = prepareGig({ ...fields, date: '2028-02-29', status: 'declined' }, existing);
  assert.equal(gig.revision, 2);
  assert.equal(gig.status, 'declined');
  assert.equal(gig.date, '2028-02-29');
  assert.equal(existing.status, 'inquiry');
});

test('invalid dates, empty titles, oversized notes and unknown statuses are rejected', () => {
  assert.equal(prepareGig({ ...fields, date: '2027-02-29' }).error, 'date');
  assert.equal(prepareGig({ ...fields, title: '  ' }).error, 'fields');
  assert.equal(prepareGig({ ...fields, notes: 'a'.repeat(2001) }).error, 'fields');
  assert.equal(prepareGig({ ...fields, status: 'unknown' }, { revision: 1 }).error, 'status');
});

test('planning details retain current values and record private changes', () => {
  const { details, changes } = preparePlanning({ price: '1.500 €', customer: 'Stadt' }, { revision: 1, price: '1.200 €' });
  assert.equal(details.revision, 2);
  assert.equal(details.price, '1.500 €');
  assert.ok(changes.includes('Verhandelter Preis: 1.200 € → 1.500 €'));
  assert.equal(preparePlanning({ price: 'x'.repeat(401) }).error, 'fields');
});

test('status and public data edits produce history entries while unchanged data does not', () => {
  const first = prepareGig(fields).gig;
  assert.equal(statusHistory(first).status, 'inquiry');
  assert.equal(statusHistory({ ...first, revision: 2 }, first), undefined);
  const edited = { ...first, status: 'confirmed', venueAddress: 'Neue Straße 1', revision: 2 };
  assert.equal(statusHistory(edited, first).previousStatus, 'inquiry');
  assert.match(statusHistory(edited, first).text, /Neue Straße 1/);
  assert.equal(statusHistory({ ...first, location: 'Halle', revision: 2 }, first).type, 'gig');
});

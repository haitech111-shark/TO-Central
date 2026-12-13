import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareGig } from '../public/gigs.mjs';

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

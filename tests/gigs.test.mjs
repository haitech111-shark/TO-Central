import assert from 'node:assert/strict';
import test from 'node:test';
import { changeGigChecklist, gigChecklist, prepareGig, preparePlanning, statusHistory } from '../public/gigs.mjs';
import { euroCents, gigAmounts } from '../public/gig-finances.mjs';
import { gigPlayTimeLabels } from '../public/gig-play-times.mjs';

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

test('a gig accepts an inclusive end date and rejects inverted or incomplete ranges', () => {
  const { gig } = prepareGig({ ...fields, date: '2027-12-31', endDate: '2028-01-02' });
  assert.equal(gig.endDate, '2028-01-02');
  assert.equal(prepareGig({ ...fields, date: '2027-12-31', endDate: '2027-12-30' }).error, 'date-range');
  assert.equal(prepareGig({ ...fields, endDate: '2028-01-02' }).error, 'date-range');
  assert.equal(prepareGig({ ...fields, status: 'inquiry', endDate: '' }, gig).gig.endDate, '');
});

test('play times belong to their gig days and can end after midnight', () => {
  const date = '2027-07-31';
  const endDate = '2027-08-01';
  const playTimes = { [date]: '19:30/02:00', [endDate]: '21:30/03:00' };
  const { gig } = prepareGig({ ...fields, date, endDate, playTimes });
  assert.deepEqual(gigPlayTimeLabels(gig), ['Tag 1: 19:30 bis 02:00 Uhr', 'Tag 2: 21:30 bis 03:00 Uhr']);
  assert.equal(prepareGig({ ...fields, date, playTimes }).error, 'play-times');
  assert.equal(prepareGig({ ...fields, date, playTimes: { [date]: '19:30/' } }).error, 'play-times');
  assert.deepEqual(prepareGig({ ...fields, date, playTimes: {}, status: gig.status }, gig).gig.playTimes, {});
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

test('planning stores one or more addresses per field and validates each address', () => {
  const { details } = preparePlanning({ customerEmails: 'first@example.test, second@example.test\nfirst@example.test',
    billingEmails: 'billing@example.test' });
  assert.equal(details.customerEmails, 'first@example.test, second@example.test');
  assert.equal(details.billingEmails, 'billing@example.test');
  assert.equal(preparePlanning({ billingEmails: 'billing@example.test, invalid' }).error, 'email');
  assert.equal(preparePlanning({ ...details, billingEmails: '' }, details).details.billingEmails, '');
});

test('sent and signed contracts remain separate and history omits links', () => {
  const sent = 'https://drive.google.com/file/d/sent/view?resourcekey=token';
  const signed = 'https://drive.google.com/file/d/signed/view';
  const { details, changes } = preparePlanning({ sentContracts: `${sent}\n${sent}`, signedContracts: signed });
  assert.equal(details.sentContracts, sent);
  assert.equal(details.signedContracts, signed);
  assert.ok(changes.every(change => !change.includes('https:')));
  assert.equal(preparePlanning({ ...details, signedContracts: '' }, details).details.signedContracts, '');
  assert.equal(preparePlanning({ sentContracts: 'https://drive.google.com.example.test/file/d/sent/view' }).error, 'contract-link');
});

test('gig finance amounts are converted in the correct direction with German currency input', () => {
  const normalize = value => value.replace(/\s/g, ' ');
  assert.equal(euroCents('1.234,56 EUR'), 123456);
  assert.equal(normalize(gigAmounts('1.070 €', 7, 'gross').net), '1.000,00 €');
  assert.equal(normalize(gigAmounts('250,50', 19, 'net').gross), '298,10 €');
  assert.deepEqual(gigAmounts('nach Aufwand', 7, 'gross'), { net: '–', gross: 'nach Aufwand' });
  const { details, changes } = preparePlanning({ price: '1.070', technologyNet: '250,50', technologyTaxRate: '16,5', systemInPlace: true });
  assert.equal(details.technologyTaxRate, 16.5);
  assert.equal(details.systemInPlace, true);
  assert.ok(changes.some(change => change.startsWith('Anlage steht:')));
  assert.equal(preparePlanning({ ...details, systemInPlace: false }, details).details.systemInPlace, false);
  assert.equal(preparePlanning({ priceTaxRate: '-1' }).error, 'tax-rate');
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

test('checklist choices are kept across phase changes and planning edits', () => {
  const inquiry = { status: 'inquiry', date: '2027-06-21' };
  const checked = changeGigChecklist(inquiry, { price: '1500 EUR', revision: 1 }, 'share-poll', true);
  assert.equal(checked.details.revision, 2);
  assert.match(checked.text, /Aufgabe erledigt/);
  assert.deepEqual(preparePlanning(checked.details, checked.details).details.completedTasks, ['share-poll']);
  const accepted = { ...inquiry, status: 'accepted', pollAcceptedDate: inquiry.date };
  const [current, previous] = gigChecklist(accepted, checked.details);
  assert.equal(current.status, 'accepted');
  assert.ok(previous.tasks.find(task => task.id === 'share-poll').done);
  assert.ok(previous.tasks.find(task => task.id === 'poll-success').done);
  assert.equal(changeGigChecklist(accepted, checked.details, 'poll-success', false), undefined);
  assert.equal(changeGigChecklist(accepted, checked.details, 'send-invoice', true), undefined);
  const reopened = changeGigChecklist(accepted, checked.details, 'share-poll', false);
  assert.deepEqual(reopened.details.completedTasks, []);
  assert.match(reopened.text, /wieder geöffnet/);
  assert.equal(gigChecklist({ ...accepted, date: '2027-06-22' }, reopened.details)[1].tasks.find(task => task.id === 'poll-success').done, false);
});

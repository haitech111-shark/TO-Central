import assert from 'node:assert/strict';
import test from 'node:test';
import { sandboxGig, sandboxHistory, sandboxPlanning, sandboxPoll, sandboxReason } from '../public/sandbox.mjs';

test('sandbox snapshots replace prices and free-text notes and exclude calendar connections', () => {
  const gig = { title: 'Stadtfest', date: '2027-06-21', notes: 'Intern: 3.800 Euro', calendarSync: { token: 'live' },
    calendarSyncedRevision: 7, historyVersion: 'live-generation', status: 'accepted', revision: 7 };
  const copied = sandboxGig(gig, 0);
  assert.equal(copied.title, gig.title);
  assert.equal(copied.date, gig.date);
  assert.match(copied.notes, /^Beispiel:/);
  for (const key of ['calendarSync', 'calendarSyncedRevision', 'historyVersion']) assert.equal(Object.hasOwn(copied, key), false);
  const details = sandboxPlanning({ price: '950 €', nextAction: 'Intern: Preis von 950 € anbieten', customer: 'Stadt', completedTasks: [] }, 0);
  assert.equal(details.customer, 'Stadt');
  assert.notEqual(details.price, '950 €');
  assert.doesNotMatch(details.nextAction, /950/);
  assert.match(sandboxReason({ text: 'Private Begründung' }).text, /^Beispiel:/);
  assert.equal(sandboxPlanning({ technologyNet: '320,00', systemInPlace: true }, 0).technologyNet, '450 €');
  assert.equal(sandboxPlanning({ customerEmails: 'a@real.example, b@real.example', billingEmails: 'c@real.example' }, 0).customerEmails,
    'kunde-1-1@example.test, kunde-1-2@example.test');
  assert.equal(sandboxPlanning({ signedContracts: 'https://drive.google.com/file/d/private/view' }, 0).signedContracts,
    'https://drive.google.com/file/d/example-signedContracts-1-1/view');
  assert.deepEqual(sandboxPlanning({ contractFileNames: { 'https://drive.google.com/file/d/private/view': 'Private name.pdf' } }, 0).contractFileNames, {});
  assert.match(sandboxPoll({ comment: 'Interne Rücksprache', date: '2027-06-21' }).comment, /^Beispiel:/);
  assert.equal(sandboxReason({ text: 'Private Rückmeldung', pollCreatedAt: 123 }).pollCreatedAt, 123);
});

test('sandbox history preserves actions and timestamps and redacts free text for all entry types', () => {
  const sensitive = 'Preis 3.800 Euro. Persönliches Gespräch.';
  for (const type of ['status', 'gig', 'note', 'dictated', 'details', 'task']) {
    const entry = { type, revision: 4, status: 'accepted', previousStatus: 'inquiry', createdAt: 1800000000000, text: sensitive };
    const copied = sandboxHistory(entry);
    assert.equal(copied.type, entry.type);
    assert.equal(copied.createdAt, entry.createdAt);
    assert.doesNotMatch(copied.text ?? '', /3\.800|Persönliches/);
    assert.equal(entry.text, sensitive);
  }
  assert.equal(sandboxHistory({ type: 'status', text: 'Umfrage erfolgreich' }).text, 'Umfrage erfolgreich');
});

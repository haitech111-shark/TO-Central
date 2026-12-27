import assert from 'node:assert/strict';
import test from 'node:test';
import { createGigBackup, readGigBackup } from '../public/gig-backup.mjs';

const gig = { id: 'existing-gig', title: 'Stadtfest', date: '2027-06-21', playTimes: { '2027-06-21': '19:30/02:00' }, location: 'Marktplatz', venueAddress: '', notes: '', status: 'confirmed',
  revision: 45, calendarSyncedRevision: 44, historyVersion: 'old-version' };
const note = { type: 'dictated', createdAt: 1760000000000, author: 'original-user', authorName: 'Band-Orga', text: 'Bitte zurückrufen.' };

test('gig backup preserves private details and history but excludes live synchronization fields', () => {
  const record = { gig, details: { price: '1.500 €', billingAddress: 'Rechnungsadresse', revision: 3,
    technologyNet: '320,00', priceTaxRate: 7.5, technologyTaxRate: 19, systemInPlace: true,
    customerEmails: 'contact@example.test, office@example.test', billingEmails: 'billing@example.test',
    sentContracts: 'https://drive.google.com/file/d/sent/view', signedContracts: 'https://drive.google.com/file/d/signed/view',
    contractFileNames: { 'https://drive.google.com/file/d/signed/view': 'Vertrag unterschrieben.pdf' } }, history: [note] };
  const [restored] = readGigBackup(JSON.parse(JSON.stringify(createGigBackup([record]))));
  assert.equal(restored.gig.status, gig.status);
  assert.equal(restored.gig.id, gig.id);
  assert.deepEqual(restored.gig.playTimes, gig.playTimes);
  assert.equal(restored.details.price, '1.500 €');
  assert.equal(restored.details.billingAddress, 'Rechnungsadresse');
  assert.equal(restored.details.customerEmails, record.details.customerEmails);
  assert.equal(restored.details.billingEmails, record.details.billingEmails);
  assert.equal(restored.details.sentContracts, record.details.sentContracts);
  assert.equal(restored.details.signedContracts, record.details.signedContracts);
  assert.deepEqual(restored.details.contractFileNames, record.details.contractFileNames);
  assert.deepEqual(restored.history, [note]);
  for (const key of ['revision', 'calendarSyncedRevision', 'historyVersion']) assert.equal(Object.hasOwn(restored.gig, key), false);
});

test('invalid and duplicate gig entries are rejected before restore', () => {
  const record = { gig, details: {}, history: [] };
  assert.throws(() => createGigBackup([record, record]), /Invalid gig backup entry/);
  assert.throws(() => createGigBackup([{ ...record, gig: { ...gig, date: '2027-02-29' } }]), /Invalid gig fields/);
  assert.throws(() => createGigBackup([{ ...record, history: [{ ...note, createdAt: 'bad' }] }]), /Invalid history entry/);
  assert.throws(() => readGigBackup({ version: 1, songs: [], sets: [] }), /Unsupported gig backup/);
});

test('the checklist and the automatic poll result can round-trip through a backup', () => {
  const record = { gig: { ...gig, pollAcceptedDate: gig.date }, details: { completedTasks: ['share-poll'] },
    history: [{ ...note, type: 'task' }] };
  const [restored] = readGigBackup(createGigBackup([record]));
  assert.deepEqual(restored.details.completedTasks, ['share-poll']);
  assert.equal(restored.gig.pollAcceptedDate, gig.date);
  assert.equal(restored.history[0].type, 'task');
  assert.throws(() => createGigBackup([{ ...record, details: { completedTasks: ['poll-success'] } }]), /Invalid checklist/);
});

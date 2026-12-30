import assert from 'node:assert/strict';
import test from 'node:test';
import { createProductionBackup, readProductionBackup } from '../public/production-backup.mjs';

test('production backups round-trip private gig history and open and completed polls', () => {
  const documents = new Map([
    ['finance/categories', { entries: { fee: { name: 'Gagen', kind: 'income', parent: '' } } }],
    ['finance/balance', { entries: { date: '2026-12-30', cents: 245000 } }],
    ['finance/2026-12', { entries: { booking: { date: '2026-12-30', cents: 10000, category: 'fee', comment: 'Eintrittsbändchen',
      parts: [{ cents: 8000, category: 'fee' }, { cents: 2000, category: '' }] } } }],
    ['gigSettings/contractFolders', { sentContracts: { id: 'folder-1', name: 'Gesendet' },
      signedContracts: { id: 'folder-2', name: 'Unterschrieben' } }],
    ['plans/band', { revision: 1, plan: JSON.stringify({ version: 1, id: 'band', sets: [],
      songs: [{ id: 'medley', title: '90er Medley', marking: 'red', durationMinutes: 6.5,
        gemaEntries: [{ title: 'First track', artist: 'First artist' }, { title: 'Second track', artist: 'Second artist' }] }],
    }) }],
    ['rehearsalPolls/probe', { title: 'Probe', dates: ['2027-01-30'], votes: { alice: ['2027-01-30'] } }],
    ['gigs/summer', { title: 'Summer festival', date: '2027-07-31', playTimes: { '2027-07-31': '19:30/02:00' } }],
    ['gigPlanning/summer', { price: '1200 EUR', technologyNet: '320,00', priceTaxRate: 7.5, technologyTaxRate: 19, systemInPlace: true,
      customerEmails: 'contact@example.test, office@example.test', billingEmails: 'billing@example.test',
      sentContracts: 'https://drive.google.com/file/d/sent/view', signedContracts: 'https://drive.google.com/file/d/signed/view',
      contractFileNames: { 'https://drive.google.com/file/d/signed/view': 'Vertrag unterschrieben.pdf' } }],
    ['gigPlanning/summer/history/one', { createdAt: 1700000000000, text: 'Private note' }],
    ['gigPolls/summer', { completedAt: null, createdAt: 1700000000000 }],
    ['gigPolls/summer/reasons/voter@example.test', { text: 'Unavailable' }],
    ['gigs/winter', { title: 'Winter festival' }],
    ['gigPolls/winter', { completedAt: 1700000000000, endDate: '2027-01-03', comment: 'Bring the second setup' }],
    ['gigPolls/winter/reasons/2027-01-03:voter@example.test', { text: 'Available from 16:00', pollCreatedAt: 1699999999000 }],
  ]);
  assert.deepEqual(readProductionBackup(JSON.parse(JSON.stringify(createProductionBackup(documents)))), documents);
});

test('production backups refuse paths outside backup scope and orphan records', () => {
  for (const path of ['memberEmails/user@example.test', 'sandboxData/id/gigs/summer',
    'gigPlanning/summer/history/one', 'plans/band/extra/path', 'gigs/..']) {
    assert.throws(() => readProductionBackup(createProductionBackup([[path, {}]])));
  }
});

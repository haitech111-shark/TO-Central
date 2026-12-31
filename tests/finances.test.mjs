import test from 'node:test';
import assert from 'node:assert/strict';
import { balancesAtDates, filterBookings, financeBreakdown, mergeBookings, parseBankExport, parseFinanceBalance,
  sandboxBooking, validBookingSplit } from '../public/finances.mjs';

const header = '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
const parse = (...rows) => parseBankExport(new TextEncoder().encode([header, ...rows].join('\r\n')));
const row = '"ACCOUNT";"30.12.26";"31.12.2026";"Überweisung";"Auftritt; ""Abend""\nTeil 2";"";"";"ref";"";"";"";"Beispiel";"";"";"1.234,56";"EUR";"Umsatz gebucht"';

test('historical balances reverse movements after each day through the anchor', () => {
  const anchor = parseFinanceBalance('2027-01-03', '1.000,25');
  assert.deepEqual(anchor, { date: '2027-01-03', cents: 100025 });
  assert.equal(parseFinanceBalance('2027-02-29', '1.000,25'), undefined);
  assert.equal(parseFinanceBalance('2027-01-03', '-0,1').cents, -10);
  const balances = balancesAtDates(anchor, [
    { date: '2027-01-04', cents: 5000 },
    { date: '2027-01-03', cents: -10000 },
    { date: '2027-01-03', cents: 5000 },
    { date: '2027-01-01', cents: 20000 },
  ], ['2026-12-31', '2027-01-02', '2027-01-04']);
  assert.equal(balances.get('2027-01-03'), 100025);
  assert.equal(balances.get('2027-01-02'), 105025);
  assert.equal(balances.get('2026-12-31'), 85025);
  assert.equal(balances.get('2027-01-04'), 105025);
});

test('CAMT V8 accepts short dates and handles quoted semicolons and line breaks', () => {
  const [entry] = parse(row);
  assert.equal(entry.date, '2026-12-30');
  assert.equal(entry.valueDate, '2026-12-31');
  assert.equal(entry.cents, 123456);
  assert.equal(entry.purpose, 'Auftritt; "Abend"\nTeil 2');
  assert.throws(() => parse(row.replace('30.12.26', '31.02.26')), /Invalid CAMT/);
  assert.throws(() => parseBankExport(new TextEncoder().encode('Datum;Betrag')), /Invalid CAMT/);
});

test('overlapping imports preserve assigned categories', () => {
  const first = { date: '2026-12-30', cents: 100, category: 'fee' };
  const existing = { a: first };
  const incoming = { a: { ...first, category: '' }, b: { ...first, cents: -100, category: '' } };
  const merged = mergeBookings(existing, incoming);
  assert.equal(merged.added, 1);
  assert.equal(merged.entries.a.category, 'fee');
  assert.equal(mergeBookings(merged.entries, incoming).added, 0);
});

test('yearly breakdown groups subcategories and sandbox hides value and counterparty', () => {
  const [booking] = parse(row);
  const { identity, ...entry } = booking;
  const groups = financeBreakdown([{ ...entry, category: 'mark' }], {
    fee: { name: 'Gagen', kind: 'income' },
    mark: { name: 'Mark', parent: 'fee', kind: 'income' },
  });
  assert.equal(groups[0].cents, 123456);
  assert.equal(groups[0].groups[0].name, 'Gagen');
  assert.equal(groups[0].groups[0].children[0].cents, 123456);
  assert.equal(sandboxBooking(entry).cents, 45000);
  assert.equal(sandboxBooking(entry).purpose, 'Beispielbuchung');
});

test('split amounts are allocated exactly once and incomplete splits remain filterable', () => {
  const categories = { technique: { name: 'Technik', kind: 'expense' }, lights: { name: 'Licht', parent: 'technique', kind: 'expense' } };
  const parts = [{ cents: -8000, category: 'lights' }, { cents: -2000, category: '' }];
  const row = { cents: -10000, party: 'Musikhaus', purpose: 'Bühnenlicht und Ersatzkabel', parts };
  assert.equal(validBookingSplit(row.cents, parts), true);
  assert.equal(validBookingSplit(row.cents, [{ ...parts[0], cents: 8000 }, parts[1]]), false);
  assert.equal(validBookingSplit(-9999, parts), false);
  assert.deepEqual(filterBookings([row], categories, 'ERSATZKABEL', ''), [row]);
  assert.deepEqual(filterBookings([row], categories, 'musikhaus', 'technique'), [row]);
  assert.deepEqual(filterBookings([row], categories, 'andere Buchung', null), []);
  const groups = financeBreakdown([row], categories);
  assert.equal(groups.reduce((sum, group) => sum + group.cents, 0), row.cents);
  assert.equal(groups[1].groups.find(group => group.name === 'Technik').children[0].bookings.get(row), -8000);
  assert.equal(financeBreakdown([row], categories, new Set(['technique']))[1].cents, -8000);
});

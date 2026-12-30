import test from 'node:test';
import assert from 'node:assert/strict';
import { financeTotals, mergeBookings, parseBankExport, sandboxBooking } from '../public/finances.mjs';

const header = '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
const parse = (...rows) => parseBankExport(new TextEncoder().encode([header, ...rows].join('\r\n')));
const row = '"ACCOUNT";"30.12.26";"31.12.2026";"Überweisung";"Auftritt; ""Abend""\nTeil 2";"";"";"ref";"";"";"";"Beispiel";"";"";"1.234,56";"EUR";"Umsatz gebucht"';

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
  const groups = financeTotals([{ ...entry, category: 'mark' }], {
    fee: { name: 'Gagen', kind: 'income' },
    mark: { name: 'Mark', parent: 'fee', kind: 'income' },
  });
  assert.deepEqual(groups, [{ kind: 'Einnahmen', name: 'Gagen / Mark', cents: 123456 }]);
  assert.equal(sandboxBooking(entry).cents, 45000);
  assert.equal(sandboxBooking(entry).purpose, 'Beispielbuchung');
});

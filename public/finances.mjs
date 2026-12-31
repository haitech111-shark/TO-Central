const headers = 'Auftragskonto;Buchungstag;Valutadatum;Buchungstext;Verwendungszweck;Glaeubiger ID;Mandatsreferenz;Kundenreferenz (End-to-End);Sammlerreferenz;Lastschrift Ursprungsbetrag;Auslagenersatz Ruecklastschrift;Beguenstigter/Zahlungspflichtiger;Kontonummer/IBAN;BIC (SWIFT-Code);Betrag;Waehrung;Info'.split(';');
export const financeFormatMessage = 'Bitte Export im Format "Excel (CSV CAMT V8)"';
const invalid = () => new Error('Invalid CAMT V8 CSV.');

function csvRows(source) {
  const pattern = /(?:"((?:[^"]|"")*)"|([^;"\r\n]*))(;|\r\n|\n|\r|$)/gy;
  const rows = [];
  let row = [];
  source = source.replace(/^\uFEFF/, '');
  while (pattern.lastIndex < source.length) {
    const start = pattern.lastIndex;
    const match = pattern.exec(source);
    if (!match || pattern.lastIndex === start) throw invalid();
    row.push((match[1]?.replaceAll('""', '"') ?? match[2]).trim());
    if (match[3] !== ';' || pattern.lastIndex === source.length) {
      if (match[3] === ';') row.push('');
      if (row.some(Boolean)) rows.push(row);
      row = [];
    }
  }
  return rows;
}

function isoDate(raw) {
  const match = /^(\d{2})\.(\d{2})\.(\d{2}|\d{4})$/.exec(raw);
  if (!match) throw invalid();
  const year = match[3].length === 2 ? '20' + match[3] : match[3];
  const iso = [year, match[2], match[1]].join('-');
  const date = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== iso) throw invalid();
  return iso;
}

export function parseBankExport(bytes) {
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { source = new TextDecoder('windows-1252').decode(bytes); }
  const [header, ...rows] = csvRows(source);
  if (header?.length !== headers.length || headers.some((name, index) => name !== header[index])) throw invalid();
  return rows.map(row => {
    if (row.length !== headers.length || row[15] !== 'EUR'
      || !/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(row[14])) throw invalid();
    const cents = Number(row[14].replace(/[.,]/g, ''));
    if (!Number.isSafeInteger(cents)) throw invalid();
    const date = isoDate(row[1]);
    const valueDate = row[2] ? isoDate(row[2]) : '';
    const identity = JSON.stringify([row[0].replaceAll(' ', ''), date, valueDate, ...row.slice(3, 14), cents]);
    return { identity, date, valueDate, type: row[3], purpose: row[4], party: row[11], cents, category: '' };
  });
}

export function sandboxBooking(row) {
  return { ...row, type: row.cents < 0 ? 'Ausgabe' : 'Einnahme', valueDate: row.date,
    party: row.cents < 0 ? 'Beispiel-Dienstleister' : 'Beispiel-Veranstalter',
    purpose: 'Beispielbuchung', cents: row.cents < 0 ? -12500 : 45000 };
}

export function mergeBookings(existing, incoming) {
  const entries = { ...existing };
  let added = 0;
  for (const [id, row] of Object.entries(incoming)) {
    if (Object.hasOwn(entries, id)) continue;
    entries[id] = row;
    added++;
  }
  return { entries, added };
}

export function validFinanceCategory(entries, id, category) {
  const previous = entries[id];
  const parent = category.parent && entries[category.parent];
  const siblings = Object.entries(entries).filter(([key, entry]) => key !== id
    && entry.kind === category.kind && entry.parent === category.parent);
  return Boolean(category.name && category.name.length <= 100 && ['income', 'expense'].includes(category.kind)
    && (!previous || previous.kind === category.kind)
    && (!category.parent || (parent && !parent.parent && parent.kind === category.kind && id !== category.parent
      && !Object.values(entries).some(entry => entry.parent === id)))
    && !siblings.some(([, entry]) => entry.name.localeCompare(category.name, 'de', { sensitivity: 'accent' }) === 0));
}

export function categoryPath(categories, id) {
  const category = categories[id];
  if (!category) return 'Ohne Kategorie';
  return category.parent && categories[category.parent]
    ? categories[category.parent].name + ' / ' + category.name : category.name;
}

export function financeCategoryBranch(categories, id) {
  if (!Object.hasOwn(categories, id)) return [];
  return [id, ...Object.keys(categories).filter(key => categories[key].parent === id).sort()];
}

export const bookingKind = cents => cents < 0 ? 'expense' : 'income';

export function bookingAllocations(row, categories) {
  const parts = row.parts ?? [{ cents: row.cents, category: row.category }];
  return parts.map(part => ({ ...part, category: Object.hasOwn(categories, part.category) ? part.category : '' }));
}

export function validBookingSplit(cents, parts) {
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > 30) return false;
  return parts.every(part => part && Number.isSafeInteger(part.cents) && part.cents !== 0
    && bookingKind(part.cents) === bookingKind(cents) && typeof part.category === 'string')
    && parts.reduce((sum, part) => sum + part.cents, 0) === cents;
}

export function filterBookings(rows, categories, search, category) {
  const needle = search.trim().toLocaleLowerCase('de');
  return rows.filter(row => {
    const matchesText = !needle || [row.party, row.purpose, row.comment].some(value => value?.toLocaleLowerCase('de').includes(needle));
    return matchesText && (category === null || bookingAllocations(row, categories).some(part =>
      part.category === category || (category && categories[part.category]?.parent === category)));
  });
}

export function validFinanceBalance(balance) {
  const date = balance?.date;
  const parsed = new Date(date + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') && Number.isFinite(+parsed)
    && parsed.toISOString().slice(0, 10) === date && Number.isSafeInteger(balance.cents);
}

export function parseFinanceBalance(date, amount) {
  const balance = { date, cents: parseFinanceAmount(amount) };
  return validFinanceBalance(balance) ? balance : undefined;
}

export function parseFinanceAmount(amount) {
  const value = amount.trim();
  if (!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value)) return undefined;
  const [whole, fraction = ''] = value.split(',');
  const cents = Number(whole.replaceAll('.', '') + fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : undefined;
}

export function balancesAtDates(anchor, rows, dates) {
  if (!anchor) return new Map();
  const movements = new Map();
  for (const row of rows) {
    movements.set(row.date, (movements.get(row.date) ?? 0) + row.cents);
  }
  const balances = new Map();
  let cents = anchor.cents;
  const timeline = [...new Set([...movements.keys(), ...dates])].sort();
  for (const date of timeline.slice().reverse()) {
    if (date > anchor.date) continue;
    balances.set(date, cents);
    cents -= movements.get(date) ?? 0;
  }
  cents = anchor.cents;
  for (const date of timeline) {
    if (date <= anchor.date) continue;
    cents += movements.get(date) ?? 0;
    balances.set(date, cents);
  }
  return balances;
}

export function financeBreakdown(rows, categories, selected = new Set()) {
  const directions = new Map([['income', { name: 'Einnahmen', cents: 0, groups: new Map() }],
    ['expense', { name: 'Ausgaben', cents: 0, groups: new Map() }]]);
  const node = name => ({ name, cents: 0, bookings: new Map(), children: new Map() });
  for (const row of rows) {
    const direction = directions.get(bookingKind(row.cents));
    for (const part of bookingAllocations(row, categories)) {
      const { category } = part;
      const parent = categories[category]?.parent;
      if (selected.size && !selected.has(category) && !selected.has(parent)) continue;
      const root = parent || category;
      const group = direction.groups.get(root) ?? node(categories[root]?.name ?? 'Ohne Kategorie');
      direction.groups.set(root, group);
      direction.cents += part.cents;
      group.cents += part.cents;
      let entry = group;
      if (parent) {
        entry = group.children.get(category) ?? node(categories[category].name);
        group.children.set(category, entry);
        entry.cents += part.cents;
      }
      entry.bookings.set(row, (entry.bookings.get(row) ?? 0) + part.cents);
    }
  }
  const sorted = map => [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return [...directions.values()].map(direction => ({ ...direction, groups: sorted(direction.groups)
    .map(group => ({ ...group, children: sorted(group.children) })) }));
}

export function financeReportSummary(report) {
  const [income, expenses] = report;
  return [
    { label: 'Summe Einnahmen', cents: income.cents },
    { label: 'Summe Ausgaben', cents: expenses.cents },
    { label: 'Gesamtsumme', cents: income.cents + expenses.cents },
  ];
}

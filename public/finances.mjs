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

export function financeTotals(rows, categories) {
  const groups = new Map();
  for (const row of rows) {
    const kind = row.cents < 0 ? 'Ausgaben' : 'Einnahmen';
    const name = categoryPath(categories, row.category);
    const key = JSON.stringify([kind, name]);
    const entry = groups.get(key) ?? { kind, name, cents: 0 };
    entry.cents += row.cents;
    groups.set(key, entry);
  }
  return [...groups.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'de'));
}

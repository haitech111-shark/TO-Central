const prices = ['950 €', '1.250 €', '1.650 €', '2.100 €'];
const gigNotes = ['Beispiel: Zufahrt zur Bühne ab 16 Uhr klären.', 'Beispiel: Aufbau und Soundcheck mit dem Veranstalter abstimmen.'];
const historyText = Object.freeze({
  gig: 'Beispiel: Auftrittsort und Zeiten wurden abgestimmt.',
  note: 'Beispiel: Der Veranstalter bittet um Rückruf zur Ablaufplanung.',
  dictated: 'Beispiel: Beim Telefonat wurde ein früherer Soundcheck vorgeschlagen.',
  details: 'Beispiel: Die Planungsangaben wurden aktualisiert.',
  task: 'Beispiel: Die Ablaufplanung wurde als erledigt markiert.',
});

export function sandboxGig(record, index) {
  const { calendarSync, calendarSyncedRevision, historyVersion, ...gig } = record;
  return { ...gig, notes: gig.notes ? gigNotes[index % gigNotes.length] : '' };
}

export function sandboxPlanning(details, index) {
  const sample = prices[index % prices.length];
  return { ...details,
    price: details.price ? (details.price.replace(/\D/g, '') === sample.replace(/\D/g, '') ? prices[(index + 1) % prices.length] : sample) : '',
    nextAction: details.nextAction ? 'Beispiel: Ablauf mit dem Veranstalter abstimmen' : '',
  };
}

export function sandboxHistory(entry) {
  const { text, ...record } = entry;
  if (entry.type === 'status') {
    return text === 'Umfrage erfolgreich' ? { ...record, text } : record;
  }
  return { ...record, text: historyText[entry.type] ?? 'Beispiel: Die Gigplanung wurde aktualisiert.' };
}

export function sandboxReason({ text }) {
  return { text: text ? 'Beispiel: An diesem Tag besteht bereits ein anderer Termin.' : '' };
}

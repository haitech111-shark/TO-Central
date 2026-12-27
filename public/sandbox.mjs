import { euroCents } from './gig-finances.mjs';
import { splitPlanningEmails } from './gigs.mjs';
import { gigContractFields, splitContractLinks } from './gig-contracts.mjs';

const prices = ['950 €', '1.250 €', '1.650 €', '2.100 €'];
const technologyPrices = ['320 €', '450 €', '580 €', '650 €'];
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
  const sampleAmount = (value, samples) => {
    if (!value) return '';
    const sample = samples[index % samples.length];
    return euroCents(value) === euroCents(sample) ? samples[(index + 1) % samples.length] : sample;
  };
  return { ...details,
    ...(details.contractFileNames !== undefined ? { contractFileNames: {} } : {}),
    ...Object.fromEntries(Object.keys(gigContractFields).filter(field => details[field] !== undefined)
      .map(field => [field, splitContractLinks(details[field]).map((_, position) =>
        `https://drive.google.com/file/d/example-${field}-${index + 1}-${position + 1}/view`).join('\n')])),
    ...Object.fromEntries(['customerEmails', 'billingEmails'].filter(field => details[field] !== undefined)
      .map(field => [field, splitPlanningEmails(details[field]).map((_, position) =>
        `${field === 'customerEmails' ? 'kunde' : 'rechnung'}-${index + 1}-${position + 1}@example.test`).join(', ')])),
    price: sampleAmount(details.price, prices),
    ...(details.technologyNet !== undefined ? { technologyNet: sampleAmount(details.technologyNet, technologyPrices) } : {}),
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

export function sandboxPoll({ comment, ...poll }) {
  return comment === undefined ? poll : { ...poll, comment: comment ? 'Beispiel: Bitte die Zeiten für Aufbau und Soundcheck einplanen.' : '' };
}

export function sandboxReason({ text, ...record }) {
  return { ...record, text: text ? 'Beispiel: Rückmeldung zur Verfügbarkeit an diesem Tag.' : '' };
}

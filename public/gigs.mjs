import { defaultGigTaxRates, euroCents, validGigTaxRate } from './gig-finances.mjs';
import { gigPlayTimeLabels, validGigPlayTimes } from './gig-play-times.mjs';
import { gigContractFields, isContractLink, splitContractLinks, validContractFileNames } from './gig-contracts.mjs';

export const gigStatuses = Object.freeze({
  inquiry: 'Anfrage',
  declined: 'Abgelehnt',
  accepted: 'Angenommen',
  confirmed: 'Fest',
  contracted: 'Vertraglich fix',
  ready: 'Gig Ready',
  followUp: 'Nachbearbeitung',
  completed: 'Fertig',
});

function validGigDate(date) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function prepareGig({ title, date, endDate, location, notes, status, venueAddress, playTimes }, existing) {
  const gig = {
    title: title.trim(),
    date: date.trim(),
    location: location.trim(),
    notes: notes.trim(),
    status: existing ? status : 'inquiry',
    revision: (existing?.revision ?? 0) + 1,
  };
  if (venueAddress !== undefined) gig.venueAddress = venueAddress.trim();
  if (!gig.title || gig.title.length > 120 || gig.location.length > 160 || gig.notes.length > 2000 || (gig.venueAddress?.length ?? 0) > 400) {
    return { error: 'fields' };
  }
  if (gig.date && !validGigDate(gig.date)) return { error: 'date' };
  const lastDay = endDate?.trim() ?? '';
  if (lastDay && (!gig.date || !validGigDate(lastDay) || lastDay < gig.date)) return { error: 'date-range' };
  // Keep the original data shape for single-day gigs. An empty field clears an old range.
  if (lastDay && lastDay !== gig.date) gig.endDate = lastDay;
  else if (existing?.endDate) gig.endDate = '';
  if (playTimes !== undefined) {
    if (!validGigPlayTimes(playTimes, gig.date, gig.endDate)) return { error: 'play-times' };
    if (Object.keys(playTimes).length || existing?.playTimes) gig.playTimes = playTimes;
  }
  if (!Object.hasOwn(gigStatuses, gig.status)) return { error: 'status' };
  return { gig };
}

export const planningEmailFields = Object.freeze({ customerEmails: 'Kunden-E-Mail', billingEmails: 'Rechnungs-E-Mail' });
export const planningFields = Object.freeze({
  customer: 'Kunde', customerAddress: 'Kundenadresse', customerEmails: planningEmailFields.customerEmails,
  billingAddress: 'Rechnungsadresse', billingEmails: planningEmailFields.billingEmails,
  price: 'Verhandelter Preis', nextAction: 'Nächste Aktion',
});

export function splitPlanningEmails(value = '') {
  return value.split(/[,;\r\n]+/).map(address => address.trim()).filter(Boolean);
}

export function preparePlanning(values, existing = {}) {
  const details = { revision: (existing.revision ?? 0) + 1 };
  if (existing.completedTasks !== undefined) details.completedTasks = existing.completedTasks;
  const changes = [];
  for (const [field, label] of Object.entries(planningFields)) {
    let value = (values[field] ?? '').trim();
    if (Object.hasOwn(planningEmailFields, field)) {
      const addresses = splitPlanningEmails(value);
      if (addresses.some(address => !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(address))) return { error: 'email' };
      value = [...new Set(addresses)].join(', ');
    }
    if (value.length > 400) return { error: 'fields' };
    details[field] = value;
    if (value !== (existing[field] ?? '')) changes.push(`${label}: ${existing[field] || '–'} → ${value || '–'}`);
  }
  const technologyNet = (values.technologyNet ?? existing.technologyNet ?? '').trim();
  for (const [field, label] of Object.entries(gigContractFields)) {
    const links = [...new Set(splitContractLinks(values[field] ?? existing[field]))];
    const value = links.join('\n');
    if (value.length > 4000 || links.some(link => !isContractLink(link))) return { error: 'contract-link' };
    if (value || existing[field] !== undefined) details[field] = value;
    if (value !== (existing[field] ?? '')) changes.push(`Verträge – ${label}: Zuordnung geändert (${links.length}).`);
  }
  if (values.contractFileNames !== undefined || existing.contractFileNames !== undefined) {
    const names = values.contractFileNames ?? existing.contractFileNames;
    if (!validContractFileNames(names, details)) return { error: 'contract-link' };
    details.contractFileNames = names;
    const previousNames = existing.contractFileNames ?? {};
    const namesChanged = Object.keys(names).length !== Object.keys(previousNames).length
      || Object.entries(names).some(([link, name]) => previousNames[link] !== name);
    if (namesChanged && !changes.some(change => change.startsWith('Verträge –'))) {
      changes.push('Verträge: Dateinamen geändert.');
    }
  }
  if ((details.price && details.price !== (existing.price ?? '') && euroCents(details.price) === undefined)
    || (technologyNet && euroCents(technologyNet) === undefined)) return { error: 'amount' };
  if (technologyNet || existing.technologyNet !== undefined) details.technologyNet = technologyNet;
  if (technologyNet !== (existing.technologyNet ?? '')) {
    changes.push(`Kosten Technik (netto): ${existing.technologyNet || '–'} → ${technologyNet || '–'}`);
  }
  for (const [field, fallback] of Object.entries(defaultGigTaxRates)) {
    const previous = existing[field] ?? fallback;
    const raw = values[field] ?? previous;
    const rate = typeof raw === 'string' ? (raw.trim() === '' ? NaN : Number(raw.replace(',', '.'))) : raw;
    if (!validGigTaxRate(rate)) return { error: 'tax-rate' };
    if (rate !== fallback || existing[field] !== undefined) details[field] = rate;
    if (rate !== previous) changes.push(`Umsatzsteuer ${field === 'priceTaxRate' ? 'Gage' : 'Technik'}: ${previous} % → ${rate} %`);
  }
  const systemInPlace = values.systemInPlace ?? existing.systemInPlace ?? false;
  if (typeof systemInPlace !== 'boolean') return { error: 'fields' };
  if (systemInPlace || existing.systemInPlace !== undefined) details.systemInPlace = systemInPlace;
  if (systemInPlace !== (existing.systemInPlace ?? false)) changes.push(`Anlage steht: ${systemInPlace ? 'Nein → Ja' : 'Ja → Nein'}`);
  return { details, changes };
}

export function statusHistory(gig, existing) {
  const changes = [];
  if (existing) {
    const labels = { title: 'Name', date: 'Beginn', endDate: 'Ende', location: 'Veranstaltungsort', venueAddress: 'Auftrittsadresse', notes: 'Bandinterne Notizen' };
    for (const [field, label] of Object.entries(labels)) {
      if ((existing[field] ?? '') !== (gig[field] ?? '')) changes.push(`${label}: ${existing[field] || '–'} → ${gig[field] || '–'}`);
    }
    const previousTimes = gigPlayTimeLabels(existing).join(', ');
    const nextTimes = gigPlayTimeLabels(gig).join(', ');
    if (previousTimes !== nextTimes) changes.push(`Spielzeiten: ${previousTimes || '–'} → ${nextTimes || '–'}`);
  }
  if (existing?.status === gig.status && !changes.length) return undefined;
  return { type: existing?.status === gig.status ? 'gig' : 'status', previousStatus: existing?.status ?? '',
    status: gig.status, revision: gig.revision, ...(changes.length ? { text: changes.join('\n') } : {}) };
}

export const nextGigAction = Object.freeze({
  inquiry: 'Verfügbarkeit der Band klären', declined: 'Keine offene Aktion', accepted: 'Einigung mit dem Kunden erzielen',
  confirmed: 'Vertrag abstimmen', contracted: 'Auftritt vorbereiten', ready: 'Auftritt durchführen',
  followUp: 'Abrechnung und Nachbearbeitung abschließen', completed: 'Keine offene Aktion',
});

const gigTasks = Object.freeze({
  inquiry: [
    { id: 'check-inquiry', label: 'Anfrage und Rahmendaten klären' },
    { id: 'share-poll', label: 'Bandumfrage in der Gruppe teilen' },
    { id: 'poll-success', label: 'Umfrage erfolgreich', automatic: true },
  ],
  declined: [{ id: 'notify-decline', label: 'Kunden über die Absage informieren' }],
  accepted: [
    { id: 'notify-acceptance', label: 'Interne Zusage dem Kunden mitteilen' },
    { id: 'agree-terms', label: 'Termin und Konditionen mit dem Kunden abstimmen' },
  ],
  confirmed: [
    { id: 'send-contract', label: 'Vertrag vorbereiten und versenden' },
    { id: 'receive-contract', label: 'Unterschriebenen Vertrag erhalten' },
  ],
  contracted: [
    { id: 'settle-schedule', label: 'Ablauf und Zeiten abstimmen' },
    { id: 'settle-technology', label: 'Technik und Aufbau klären' },
    { id: 'prepare-setlist', label: 'Setliste vorbereiten' },
  ],
  ready: [{ id: 'brief-band', label: 'Letzte Infos mit der Band teilen' }, { id: 'play-gig', label: 'Auftritt durchführen' }],
  followUp: [
    { id: 'send-invoice', label: 'Rechnung verschicken' },
    { id: 'record-gema', label: 'GEMA und Setliste klären' },
    { id: 'settle-gig', label: 'Abrechnung abschließen' },
  ],
  completed: [],
});

export const manualGigTasks = Object.freeze(Object.values(gigTasks).flat().filter(task => !task.automatic).map(task => task.id));

export function gigPollAccepted(gig) {
  return typeof gig.pollAcceptedDate === 'string' && gig.pollAcceptedDate === gig.date
    && (gig.pollAcceptedEndDate || '') === (gig.endDate || '');
}

export function gigChecklist(gig, details = {}) {
  const stages = Object.keys(gigStatuses).filter(status => status !== 'declined');
  const previous = gig.status === 'declined' ? ['inquiry'] : stages.slice(0, stages.indexOf(gig.status));
  return [gig.status, ...previous.reverse()].map(status => ({ status, tasks: (gigTasks[status] ?? []).map(task => ({
    ...task,
    done: task.automatic ? gigPollAccepted(gig) : (details.completedTasks ?? []).includes(task.id),
  })) }));
}

export function changeGigChecklist(gig, details, taskId, done) {
  const task = gigChecklist(gig, details).flatMap(stage => stage.tasks).find(item => item.id === taskId);
  if (!task || task.automatic || typeof done !== 'boolean') return undefined;
  if (task.done === done) return { unchanged: true };
  const completed = new Set(details.completedTasks ?? []);
  if (done) completed.add(taskId);
  else completed.delete(taskId);
  return {
    details: { ...preparePlanning(details, details).details, completedTasks: manualGigTasks.filter(id => completed.has(id)) },
    text: `${done ? 'Aufgabe erledigt' : 'Aufgabe wieder geöffnet'}: ${task.label}`,
  };
}

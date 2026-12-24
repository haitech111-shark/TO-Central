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

export function prepareGig({ title, date, location, notes, status, venueAddress }, existing) {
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
  if (gig.date) {
    const parsedDate = new Date(gig.date + 'T00:00:00Z');
    if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(gig.date) || !Number.isFinite(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== gig.date) return { error: 'date' };
  }
  if (!Object.hasOwn(gigStatuses, gig.status)) return { error: 'status' };
  return { gig };
}

export const planningFields = Object.freeze({ customer: 'Kunde', customerAddress: 'Kundenadresse', billingAddress: 'Rechnungsadresse', price: 'Verhandelter Preis', nextAction: 'Nächste Aktion' });

export function preparePlanning(values, existing = {}) {
  const details = { revision: (existing.revision ?? 0) + 1 };
  const changes = [];
  for (const [field, label] of Object.entries(planningFields)) {
    const value = (values[field] ?? '').trim();
    if (value.length > 400) return { error: 'fields' };
    details[field] = value;
    if (value !== (existing[field] ?? '')) changes.push(`${label}: ${existing[field] || '–'} → ${value || '–'}`);
  }
  return { details, changes };
}

export function statusHistory(gig, existing) {
  const changes = [];
  if (existing) {
    const labels = { title: 'Name', date: 'Datum', location: 'Veranstaltungsort', venueAddress: 'Auftrittsadresse', notes: 'Bandinterne Notizen' };
    for (const [field, label] of Object.entries(labels)) {
      if ((existing[field] ?? '') !== (gig[field] ?? '')) changes.push(`${label}: ${existing[field] || '–'} → ${gig[field] || '–'}`);
    }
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

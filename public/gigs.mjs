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

export function prepareGig({ title, date, location, notes, status }, existing) {
  const gig = {
    title: title.trim(),
    date: date.trim(),
    location: location.trim(),
    notes: notes.trim(),
    status: existing ? status : 'inquiry',
    revision: (existing?.revision ?? 0) + 1,
  };
  if (!gig.title || gig.title.length > 120 || gig.location.length > 160 || gig.notes.length > 2000) {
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

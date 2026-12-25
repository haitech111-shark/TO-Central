const confirmedStatuses = new Set(['confirmed', 'contracted', 'ready', 'followUp', 'completed']);

export function calendarTarget(gig) {
  if (!gig.date || gig.status === 'declined') return null;
  return confirmedStatuses.has(gig.status) ? 'confirmed' : 'inquiries';
}

export function needsCalendarSync(gig) {
  return Boolean(gig.date || gig.calendarSyncedRevision !== undefined)
    && gig.calendarSyncedRevision !== gig.revision;
}

export async function removeGigCalendarEvents(calendar, gigId, config) {
  const calendarIds = [...new Set([config.inquiries, config.confirmed])];
  const matches = await Promise.all(calendarIds.map(async id => ({ id, events: await calendar.find(id, gigId) })));
  for (const { id, events } of matches) {
    for (const event of events) await calendar.remove(id, event.id);
  }
}

function allDayEvent(gig) {
  const end = new Date((gig.endDate || gig.date) + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  return {
    summary: gig.title,
    location: [gig.location, gig.venueAddress].filter(Boolean).join(', '),
    start: { date: gig.date },
    end: { date: end.toISOString().split('T')[0] },
  };
}

export async function syncCalendarEvent(calendar, gig, config) {
  const target = calendarTarget(gig);
  const other = target === 'confirmed' ? 'inquiries' : 'confirmed';
  const [inquiries, confirmed] = await Promise.all([
    calendar.find(config.inquiries, gig.id), calendar.find(config.confirmed, gig.id),
  ]);
  const events = { inquiries, confirmed };

  if (!target) {
    for (const [key, entries] of Object.entries(events)) {
      for (const entry of entries) await calendar.remove(config[key], entry.id);
    }
    return;
  }

  const details = allDayEvent(gig);
  let event = events[target].shift();
  if (!event && events[other].length) {
    const source = events[other].shift();
    event = await calendar.move(config[other], source.id, config[target]);
  }
  if (event) {
    await calendar.update(config[target], event.id, details);
  } else {
    // A retry of the same revision uses the same ID even if the insert response was lost.
    const id = `tocentral${gig.id.replaceAll('-', '')}r${gig.revision}`;
    await calendar.create(config[target], {
      ...details, id, extendedProperties: { shared: { toCentralGigId: gig.id } },
    });
  }

  for (const [key, entries] of Object.entries(events)) {
    for (const entry of entries) await calendar.remove(config[key], entry.id);
  }
}

export async function scheduleRehearsal(calendar, calendarId, poll, date) {
  const end = new Date(date + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 1);
  // Calendar event IDs use base32hex characters. Hex also preserves case-sensitive poll IDs.
  const pollKey = Array.from(new TextEncoder().encode(poll.id), byte => byte.toString(16).padStart(2, '0')).join('');
  const id = `tocentralprobe${pollKey}d${date.replaceAll('-', '')}`;
  const properties = { toCentralRehearsalPoll: poll.id, toCentralRehearsalDate: date };
  try {
    await calendar.create(calendarId, {
      id, summary: 'Probe TO', description: `Probenumfrage: ${poll.title}`,
      start: { date }, end: { date: end.toISOString().slice(0, 10) },
      extendedProperties: { shared: properties },
    });
    return 'created';
  } catch (error) {
    if (error.cause !== 'conflict') throw error;
    const existing = await calendar.get(calendarId, id);
    if (existing?.status === 'cancelled'
      || existing?.extendedProperties?.shared?.toCentralRehearsalPoll !== poll.id
      || existing?.extendedProperties?.shared?.toCentralRehearsalDate !== date) throw error;
    return 'existing';
  }
}

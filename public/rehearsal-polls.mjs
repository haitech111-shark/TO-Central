function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value ? date : undefined;
}

export function monthRange(month) {
  const start = parseDate(month + '-01');
  if (!start) return undefined;
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { start: month + '-01', end: end.toISOString().slice(0, 10) };
}

export function rehearsalDays(start, end) {
  const first = parseDate(start);
  const last = parseDate(end);
  if (!first || !last || first > last || (last - first) / 86400000 >= 366) return [];
  const days = [];
  for (const date = first; date <= last; date.setUTCDate(date.getUTCDate() + 1)) {
    const weekday = (date.getUTCDay() + 6) % 7;
    days.push({ date: date.toISOString().slice(0, 10), weekday, defaultSelected: weekday < 5 });
  }
  return days;
}

export function prepareRehearsalPoll({ title, start, end, selected }, participants) {
  const name = title.trim();
  const dates = rehearsalDays(start, end).filter(day => selected.has(day.date)).map(day => day.date);
  const voters = Object.keys(participants);
  if (!name || name.length > 120 || !dates.length || !voters.length) return undefined;
  return { title: name, start, end, dates, participants, voters, votes: {}, revision: 1 };
}

export function rehearsalDateResult(poll, date) {
  const names = poll.voters.filter(email => poll.votes[email]?.includes(date)).map(email => poll.participants[email]);
  return { names, unanimous: poll.voters.length > 0 && names.length === poll.voters.length };
}

import { pollDateLabel } from './gig-poll.mjs';

const rehearsalDateFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
});

export function rehearsalDateLabel(date) {
  return rehearsalDateFormat.format(new Date(date + 'T00:00:00Z'));
}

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

export function rehearsalResultShareText(poll) {
  const dates = poll.dates.filter(date => rehearsalDateResult(poll, date).unanimous)
    .map(rehearsalDateLabel);
  return dates.length ? [`Ergebnis ${poll.title}:`, ...dates].join('\n') : '';
}

export function rehearsalShareText(poll, link, comment = '', reminder = false) {
  const missing = poll.voters.filter(email => !Object.hasOwn(poll.votes, email))
    .map(email => poll.participants[email]).sort((a, b) => a.localeCompare(b, 'de'));
  if (reminder && !missing.length) return '';
  const period = poll.start === poll.end ? `am ${pollDateLabel(poll.start)}`
    : `vom ${pollDateLabel(poll.start)} bis ${pollDateLabel(poll.end)}`;
  const subject = `„${poll.title}“ ${period}`;
  const message = reminder ? [`${missing.join(', ')}, bitte noch abstimmen!`, subject]
    : [`Es gibt eine neue Probenumfrage für ${subject}.`];
  if (comment.trim()) message.push(comment.trim());
  message.push(`Hier abstimmen: ${link}`);
  return message.join('\n');
}

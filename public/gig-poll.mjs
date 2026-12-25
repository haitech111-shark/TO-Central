export function sameGigDates(first, second) {
  return first.date === second.date && (first.endDate || '') === (second.endDate || '');
}

export function pollDays(poll) {
  return poll.days ?? [poll.date];
}

export function pollSlot(poll, email, day = poll.date) {
  return poll.days ? `${day}:${email}` : email;
}

export function createPoll(gig, participants) {
  const poll = {
    title: gig.title, date: gig.date, participants, votes: {}, replacements: {},
    pending: Object.keys(participants), last: '', action: '', revision: 1, completedAt: null,
  };
  if (!gig.endDate) return poll;
  const days = [];
  const current = new Date(gig.date + 'T00:00:00Z');
  const end = new Date(gig.endDate + 'T00:00:00Z');
  while (current <= end) {
    days.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  Object.assign(poll, { endDate: gig.endDate, days, day: '',
    pending: days.flatMap(day => Object.keys(participants).map(email => `${day}:${email}`)) });
  return poll;
}

export function changePoll(poll, email, action, value, day = poll?.date) {
  if (!poll || poll.completedAt || !Object.hasOwn(poll.participants, email) || !pollDays(poll).includes(day)) return undefined;
  const slot = pollSlot(poll, email, day);
  const votes = { ...poll.votes };
  const replacements = { ...poll.replacements };
  if (action === 'vote' && ['yes', 'no'].includes(value)) votes[slot] = value;
  else if (action === 'replacement' && typeof value === 'string' && value.trim().length <= 120
    && (votes[slot] !== 'yes' || !value.trim())) {
    if (value.trim()) replacements[slot] = value.trim();
    else delete replacements[slot];
  } else return undefined;
  const pending = pollDays(poll).flatMap(date => Object.keys(poll.participants).map(member => pollSlot(poll, member, date)))
    .filter(key => votes[key] !== 'yes' && !replacements[key]);
  return { votes, replacements, pending, last: email, action, revision: poll.revision + 1, ...(poll.days ? { day } : {}) };
}

export function pollDateLabel(date) {
  return date ? date.split('-').reverse().join('.') : 'Datum offen';
}

export function gigDateRangeLabel({ date, endDate }) {
  return endDate ? `${pollDateLabel(date)}–${pollDateLabel(endDate)}` : pollDateLabel(date);
}

export function pollReminderText(poll, link) {
  const names = Object.entries(poll.participants)
    .filter(([email]) => pollDays(poll).some(day => {
      const slot = pollSlot(poll, email, day);
      return !poll.votes[slot] && !poll.replacements[slot];
    }))
    .map(([, alias]) => alias)
    .sort((a, b) => a.localeCompare(b, 'de'));
  if (!names.length) return '';
  return `${names.join(', ')}, bitte noch abstimmen!\n${poll.title}${pollEventDate(poll)}\n${link}`;
}

function pollEventDate(gig) {
  if (gig.endDate) return ` vom ${pollDateLabel(gig.date)} bis ${pollDateLabel(gig.endDate)}`;
  return gig.date ? ` am ${pollDateLabel(gig.date)}` : ' (Datum offen)';
}

export function pollShareText(poll, link) {
  return `Es gibt eine neue Umfrage für „${poll.title}“${pollEventDate(poll)}. Hier abstimmen: ${link}`;
}

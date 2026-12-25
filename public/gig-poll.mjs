export function createPoll(gig, participants) {
  return {
    title: gig.title, date: gig.date, participants, votes: {}, replacements: {},
    pending: Object.keys(participants), last: '', action: '', revision: 1, completedAt: null,
  };
}

export function changePoll(poll, email, action, value) {
  if (!poll || poll.completedAt || !Object.hasOwn(poll.participants, email)) return undefined;
  const votes = { ...poll.votes };
  const replacements = { ...poll.replacements };
  if (action === 'vote' && ['yes', 'no'].includes(value)) votes[email] = value;
  else if (action === 'replacement' && typeof value === 'string' && value.trim().length <= 120
    && (votes[email] !== 'yes' || !value.trim())) {
    if (value.trim()) replacements[email] = value.trim();
    else delete replacements[email];
  } else return undefined;
  const pending = Object.keys(poll.participants).filter(member => votes[member] !== 'yes' && !replacements[member]);
  return { votes, replacements, pending, last: email, action, revision: poll.revision + 1 };
}

export function pollDateLabel(date) {
  return date ? date.split('-').reverse().join('.') : 'Datum offen';
}

export function pollReminderText(poll, link) {
  const names = Object.entries(poll.participants)
    .filter(([email]) => !poll.votes[email] && !poll.replacements[email])
    .map(([, alias]) => alias)
    .sort((a, b) => a.localeCompare(b, 'de'));
  if (!names.length) return '';
  return `${names.join(', ')}, bitte noch abstimmen!\n${poll.title}${pollEventDate(poll.date)}\n${link}`;
}

function pollEventDate(date) {
  return date ? ` am ${pollDateLabel(date)}` : ' (Datum offen)';
}

export function pollShareText(poll, link) {
  return `Es gibt eine neue Umfrage für „${poll.title}“${pollEventDate(poll.date)}. Hier abstimmen: ${link}`;
}

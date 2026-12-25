const dayMs = 86400000;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function gigPlayDays(date, endDate = '') {
  const first = new Date(date + 'T00:00:00Z');
  const last = new Date((endDate || date) + 'T00:00:00Z');
  const count = (last - first) / dayMs + 1;
  if (!Number.isInteger(count) || count < 1 || count > 366) return [];
  return Array.from({ length: count }, (_, index) => new Date(+first + index * dayMs).toISOString().slice(0, 10));
}

export function validGigPlayTimes(playTimes, date, endDate) {
  if (!playTimes || typeof playTimes !== 'object' || Array.isArray(playTimes)) return false;
  const days = new Set(gigPlayDays(date, endDate));
  return Object.entries(playTimes).every(([day, value]) => {
    if (!days.has(day) || typeof value !== 'string') return false;
    const [start, end, extra] = value.split('/');
    return extra === undefined && time.test(start ?? '') && time.test(end ?? '');
  });
}

export function gigPlayTimeLabels({ date, endDate, playTimes }) {
  if (!playTimes || !Object.keys(playTimes).length) return [];
  return gigPlayDays(date, endDate).flatMap((day, index) => {
    if (typeof playTimes[day] !== 'string') return [];
    const [start, end] = playTimes[day].split('/');
    if (!time.test(start ?? '') || !time.test(end ?? '')) return [];
    return [`Tag ${index + 1}: ${start} bis ${end} Uhr`];
  });
}

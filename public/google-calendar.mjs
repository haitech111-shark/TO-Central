export const calendarEventsScope = 'https://www.googleapis.com/auth/calendar.events';

export function googleCalendar(token, beforeRequest, fetcher = fetch) {
  async function request(calendarId, method, suffix = '', query = {}, body, missingAllowed = false) {
    beforeRequest();
    const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events${suffix}`;
    const url = new URL(endpoint);
    url.search = new URLSearchParams(query);
    const response = await fetcher(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) throw new Error('Calendar authorization expired.', { cause: 'unauthorized' });
    if (response.status === 403) throw new Error('Calendar access denied.', { cause: 'forbidden' });
    if (response.status === 409) throw new Error('Calendar entry already exists.', { cause: 'conflict' });
    if (missingAllowed && [404, 410].includes(response.status)) return;
    if (!response.ok) throw new Error(`Calendar request failed (${response.status}).`);
    if (response.status !== 204) return response.json();
  }

  return {
    get: (calendarId, event) => request(calendarId, 'GET', `/${encodeURIComponent(event)}`, {}, undefined, true),
    async find(calendarId, gigId) {
      const { items = [], nextPageToken } = await request(calendarId, 'GET', '', {
        sharedExtendedProperty: `toCentralGigId=${gigId}`, showDeleted: 'false', maxResults: '5', fields: 'items(id),nextPageToken',
      });
      if (nextPageToken) throw new Error('Too many linked calendar events.');
      return items;
    },
    move: (calendarId, event, destination) => request(calendarId, 'POST', `/${encodeURIComponent(event)}/move`, { destination }),
    update: (calendarId, event, details) => request(calendarId, 'PATCH', `/${encodeURIComponent(event)}`, {}, details),
    create: (calendarId, details) => request(calendarId, 'POST', '', {}, details),
    remove: (calendarId, event) => request(calendarId, 'DELETE', `/${encodeURIComponent(event)}`, {}, undefined, true),
  };
}

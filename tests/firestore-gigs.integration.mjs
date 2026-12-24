import assert from 'node:assert/strict';

const project = process.env.GCLOUD_PROJECT;
const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.match(project ?? '', /^demo-[\w-]+$/);
assert.match(host ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
const root = `http://${host}/v1/projects/${project}/databases/(default)/documents`;

function memberToken(uid, email) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const issued = Math.floor(Date.now() / 1000);
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    iss: `https://securetoken.google.com/${project}`, aud: project,
    iat: issued, exp: issued + 3600, auth_time: issued, sub: uid, user_id: uid,
    firebase: { sign_in_provider: 'google.com', identities: {} }, email, email_verified: true,
  })}.`;
}

function fields(values) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => {
    const field = typeof value === 'string' ? { stringValue: value }
      : typeof value === 'boolean' ? { booleanValue: value }
      : typeof value === 'object' ? { mapValue: { fields: fields(value) } }
      : { integerValue: String(value) };
    return [key, field];
  }));
}

async function request(method, path, token, values, expected) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let body;
  if (values) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(path === ':commit' ? values : { fields: fields(values) });
  }
  const response = await fetch(`${root}${path === ':commit' ? '' : '/'}${path}`, { method, headers, body });
  assert.equal(response.status, expected, `${method} ${path}: ${await response.text()}`);
}

const member = memberToken('test-member', 'member@example.test');
const outsider = memberToken('test-outsider', 'outsider@example.test');
const gig = { title: 'Test gig', date: '', location: '', notes: '', status: 'inquiry', revision: 1 };
await request('PATCH', 'memberEmails/member@example.test', 'owner', { enabled: true }, 200);
await request('PATCH', 'gigs/first', member, gig, 200);
await request('GET', 'gigs/first', member, undefined, 200);
await request('GET', 'gigs', member, undefined, 200);
await request('PATCH', 'gigs/first', member, { ...gig, status: 'declined', revision: 2 }, 200);
await request('PATCH', 'gigs/first', member, gig, 403);
await request('PATCH', 'gigs/invalid', member, { ...gig, status: 'completed' }, 403);
await request('GET', 'gigs/first', outsider, undefined, 403);
await request('PATCH', 'gigs/second', outsider, gig, 403);
await request('GET', 'gigs', undefined, undefined, 403);
await request('DELETE', 'gigs/first', member, undefined, 403);

const admin = memberToken('test-admin', 'admin@example.test');
const settings = { inquiries: 'inquiries@example.test', confirmed: 'confirmed@example.test' };
await request('PATCH', 'members/test-admin', 'owner', { enabled: true, admin: true }, 200);
await request('PATCH', 'gigSettings/calendars', member, settings, 403);
await request('PATCH', 'gigSettings/calendars', admin, settings, 200);
await request('GET', 'gigSettings/calendars', member, undefined, 200);
await request('GET', 'gigSettings/calendars', outsider, undefined, 403);

const organization = memberToken('test-organization', 'orga@example.test');
const emailAdmin = memberToken('test-email-admin', 'email-admin@example.test');
await request('PATCH', 'memberEmails/orga@example.test', admin, { enabled: true, role: 'organization' }, 200);
await request('PATCH', 'memberEmails/email-admin@example.test', admin, { enabled: true, role: 'admin' }, 200);
await request('GET', 'gigs/first', organization, undefined, 200);
await request('GET', 'memberEmails', organization, undefined, 403);
await request('PATCH', 'memberEmails/orga@example.test', organization, { enabled: true, role: 'admin' }, 403);
await request('GET', 'memberEmails', emailAdmin, undefined, 200);
await request('PATCH', 'memberEmails/orga@example.test', emailAdmin, { enabled: true, role: 'member' }, 200);
await request('PATCH', 'memberEmails/email-admin@example.test', admin, { enabled: false, role: 'admin' }, 200);
await request('GET', 'memberEmails', emailAdmin, undefined, 403);

const sync = { token: '00000000-0000-4000-8000-000000000001', uid: 'test-member' };
const documentName = `projects/${project}/databases/(default)/documents/gigs/first`;
const lock = { writes: [{
  update: { name: documentName, fields: fields({ calendarSync: sync, calendarSyncedRevision: 0 }) },
  updateMask: { fieldPaths: ['calendarSync', 'calendarSyncedRevision'] },
  updateTransforms: [{ fieldPath: 'calendarSync.updatedAt', setToServerValue: 'REQUEST_TIME' }],
}] };
await request('POST', ':commit', member, lock, 200);
await request('POST', ':commit', member, lock, 403);
await request('PATCH', 'gigs/first?updateMask.fieldPaths=revision', member, { revision: 3 }, 403);

const finish = 'gigs/first?updateMask.fieldPaths=calendarSync&updateMask.fieldPaths=calendarSyncedRevision';
await request('PATCH', finish, admin, { calendarSyncedRevision: 2 }, 403);
await request('PATCH', finish, member, { calendarSyncedRevision: 2 }, 200);
await request('PATCH', 'gigs/first?updateMask.fieldPaths=revision', member, { revision: 3 }, 200);

const matrix = { writes: [{ update: { name: `projects/${project}/databases/(default)/documents/appSettings/areaAccess`, fields: {
  member: { arrayValue: { values: [] } }, organization: { arrayValue: { values: [{ stringValue: 'booking' }] } },
} } }] };
await request('POST', ':commit', member, matrix, 403);
await request('POST', ':commit', admin, matrix, 200);
await request('GET', 'gigs/first', member, undefined, 403);
await request('GET', 'gigs/first', admin, undefined, 200);
await request('PATCH', 'memberEmails/orga@example.test', admin, { enabled: true, role: 'organization' }, 200);
await request('GET', 'gigs/first', organization, undefined, 200);
await request('GET', 'plans/band', organization, undefined, 403);
await request('GET', 'appSettings/areaAccess', member, undefined, 200);
await request('GET', 'appSettings/areaAccess', outsider, undefined, 403);

matrix.writes[0].update.fields.member.arrayValue.values = [{ stringValue: 'gigs' }];
await request('POST', ':commit', admin, matrix, 200);
const privateDetails = { customer: 'Kunde', customerAddress: '', billingAddress: 'Rechnungsadresse', price: '1500 EUR', nextAction: '', revision: 1 };
await request('PATCH', 'gigPlanning/first', member, privateDetails, 403);
await request('PATCH', 'gigPlanning/first', organization, privateDetails, 200);
await request('GET', 'gigPlanning/first', member, undefined, 403);
await request('GET', 'gigPlanning/first', organization, undefined, 200);
const historyRoot = `projects/${project}/databases/(default)/documents/gigPlanning/first/history`;
const historyWrite = (id, values) => ({ update: { name: `${historyRoot}/${id}`, fields: fields(values) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] });
const note = { writes: [historyWrite('note-1', { type: 'note', text: 'Price negotiation', author: 'test-organization', authorName: 'Orga' })] };
await request('POST', ':commit', organization, note, 200);
await request('GET', 'gigPlanning/first/history', member, undefined, 403);
await request('GET', 'gigPlanning/first/history/note-1', member, undefined, 403);
await request('GET', 'gigPlanning/first/history/note-1', organization, undefined, 200);
await request('POST', ':commit', member, { writes: [historyWrite('note-2', { type: 'note', text: 'Unauthorized', author: 'test-member', authorName: 'Member' })] }, 403);
const statusEvent = historyWrite('status-4', { type: 'status', previousStatus: 'declined', status: 'confirmed', revision: 4, author: 'test-member', authorName: 'Member' });
await request('POST', ':commit', member, { writes: [statusEvent] }, 403);
await request('POST', ':commit', member, { writes: [{ update: { name: documentName, fields: fields({ status: 'confirmed', revision: 4 }) },
  updateMask: { fieldPaths: ['status', 'revision'] } }, statusEvent] }, 200);
await request('GET', 'gigPlanning/first/history/status-4', organization, undefined, 200);
await request('GET', 'gigPlanning/first/history/status-4', member, undefined, 403);
console.log('Gig, calendar and private planning rules verified.');

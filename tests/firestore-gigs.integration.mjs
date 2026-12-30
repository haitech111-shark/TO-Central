import assert from 'node:assert/strict';
import { changePoll, createPoll } from '../public/gig-poll.mjs';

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
      : value === null ? { nullValue: null }
      : Array.isArray(value) ? { arrayValue: { values: value.map(item => fields({ item }).item) } }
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
    body = JSON.stringify(path === ':commit' || path.endsWith(':runQuery') ? values : { fields: fields(values) });
  }
  const response = await fetch(`${root}${path.startsWith(':') ? '' : '/'}${path}`, { method, headers, body });
  const raw = await response.text();
  assert.equal(response.status, expected, `${method} ${path}: ${raw}`);
  return raw ? JSON.parse(raw) : {};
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
const editNote = (name, values) => ({ writes: [{ update: { name, fields: fields(values) },
  updateMask: { fieldPaths: Object.keys(values) } }] });
await request('POST', ':commit', member, editNote(`${historyRoot}/note-1`, { text: 'Changed' }), 403);
await request('POST', ':commit', organization, editNote(`${historyRoot}/note-1`, { authorName: 'Changed' }), 403);
await request('POST', ':commit', organization, editNote(`${historyRoot}/note-1`, { text: '' }), 403);
await request('POST', ':commit', organization, editNote(`${historyRoot}/note-1`, { text: 'Updated text' }), 200);
await request('POST', ':commit', member, { writes: [historyWrite('note-2', { type: 'note', text: 'Unauthorized', author: 'test-member', authorName: 'Member' })] }, 403);
const statusEvent = historyWrite('status-4', { type: 'status', previousStatus: 'declined', status: 'confirmed', revision: 4, author: 'test-member', authorName: 'Member' });
await request('POST', ':commit', member, { writes: [statusEvent] }, 403);
await request('POST', ':commit', member, { writes: [{ update: { name: documentName, fields: fields({ status: 'confirmed', revision: 4 }) },
  updateMask: { fieldPaths: ['status', 'revision'] } }, statusEvent] }, 200);
await request('GET', 'gigPlanning/first/history/status-4', organization, undefined, 200);
await request('GET', 'gigPlanning/first/history/status-4', member, undefined, 403);

const version = '00000000-0000-4000-8000-000000000002';
const planningDocument = `projects/${project}/databases/(default)/documents/gigPlanning/first`;
const restore = `${planningDocument}/restores/${version}`;
const stage = { writes: [{ update: { name: restore, fields: fields({ owner: 'test-organization' }) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] }] };
await request('POST', ':commit', member, stage, 403);
await request('POST', ':commit', organization, stage, 200);
const restoredNote = { update: { name: `${restore}/history/backup-0`, fields: {
  ...fields({ type: 'note', text: 'Restored text', author: 'original-user', authorName: 'Original author' }),
  createdAt: { timestampValue: '2021-01-02T03:04:05Z' },
} } };
await request('POST', ':commit', organization, { writes: [restoredNote] }, 200);
await request('GET', `gigPlanning/first/restores/${version}/history`, organization, undefined, 403);
const restoreGig = { update: { name: documentName, fields: fields({ ...gig, status: 'accepted', revision: 5, historyVersion: version }) },
  updateMask: { fieldPaths: ['title', 'date', 'location', 'notes', 'status', 'revision', 'historyVersion'] } };
const restoreDetails = { update: { name: planningDocument, fields: fields({ ...privateDetails, price: '1200 EUR', revision: 2 }) } };
await request('POST', ':commit', member, { writes: [restoreGig, restoreDetails] }, 403);
await request('POST', ':commit', organization, { writes: [restoreGig, restoreDetails] }, 200);
await request('GET', 'gigPlanning/first/history', organization, undefined, 403);
await request('GET', `gigPlanning/first/restores/${version}/history/backup-0`, organization, undefined, 200);
await request('POST', ':commit', organization, editNote(`${historyRoot}/note-1`, { text: 'Inactive note' }), 403);
await request('GET', `gigPlanning/first/restores/${version}/history`, member, undefined, 403);
await request('POST', ':commit', organization, { writes: [restoredNote] }, 403);
await request('POST', ':commit', organization, editNote(`${restore}/history/backup-0`, { text: 'Updated restored note' }), 200);
const nextStatus = historyWrite('status-6', { type: 'status', previousStatus: 'accepted', status: 'confirmed', revision: 6, author: 'test-member', authorName: 'Member' });
nextStatus.update.name = `${restore}/history/status-6`;
await request('POST', ':commit', member, { writes: [{ update: { name: documentName, fields: fields({ status: 'confirmed', revision: 6 }) },
  updateMask: { fieldPaths: ['status', 'revision'] } }, nextStatus] }, 200);

const missingVersion = '00000000-0000-4000-8000-000000000003';
const missingGig = `projects/${project}/databases/(default)/documents/gigs/missing`;
const missingPlanning = `projects/${project}/databases/(default)/documents/gigPlanning/missing`;
const missingStage = `${missingPlanning}/restores/${missingVersion}`;
stage.writes[0].update.name = missingStage;
await request('POST', ':commit', organization, stage, 200);
restoredNote.update.name = `${missingStage}/history/backup-0`;
await request('POST', ':commit', organization, { writes: [restoredNote] }, 200);
await request('POST', ':commit', organization, { writes: [
  { update: { name: missingGig, fields: fields({ ...gig, status: 'completed', historyVersion: missingVersion }) } },
  { update: { name: missingPlanning, fields: fields(privateDetails) } },
] }, 200);
await request('GET', `gigPlanning/missing/restores/${missingVersion}/history`, organization, undefined, 200);

const bobAddress = 'bob@example.test';
const claraAddress = 'clara@example.test';
const voterAddress = 'member@example.test';
const bob = memberToken('test-bob', bobAddress);
const otherMember = memberToken('test-other', 'other@example.test');
for (const address of [bobAddress, claraAddress, 'other@example.test']) {
  await request('PATCH', `memberEmails/${address}`, admin, { enabled: true }, 200);
}
const participants = { [claraAddress]: 'Clara', [voterAddress]: 'Alice', [bobAddress]: 'Bob' };
await request('PATCH', 'gigSettings/pollParticipants', member, { participants }, 403);
await request('PATCH', 'gigSettings/pollParticipants', admin, { participants }, 200);
const pollGig = { ...gig, date: '2027-06-21' };
await request('PATCH', 'gigs/poll-gig', member, pollGig, 200);
const prefix = `projects/${project}/databases/(default)/documents`;
const pollDocument = `${prefix}/gigPolls/poll-gig`;
const poll = { title: gig.title, date: pollGig.date, participants, votes: {}, replacements: {}, pending: Object.keys(participants),
  last: '', action: '', revision: 1, completedAt: null };
const openPoll = { writes: [{ update: { name: pollDocument, fields: fields(poll) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] },
{ update: { name: `${prefix}/gigPlanning/poll-gig/history/poll-open-1`, fields: fields({ type: 'details', text: 'Bandumfrage erstellt',
  author: 'test-organization', authorName: 'Orga' }) }, updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] }] };
await request('POST', ':commit', member, openPoll, 403);
await request('POST', ':commit', organization, openPoll, 200);
await request('GET', 'gigPolls/poll-gig', member, undefined, 200);
await request('GET', 'gigPolls/poll-gig', otherMember, undefined, 403);

function pollChange(update) {
  return { update: { name: pollDocument, fields: fields(update) }, updateMask: { fieldPaths: Object.keys(update) } };
}
function reasonWrite(email, text) {
  return { update: { name: `${pollDocument}/reasons/${email}`, fields: fields({ text }) } };
}
const yes = { votes: { [voterAddress]: 'yes' }, last: voterAddress, action: 'vote', pending: [bobAddress, claraAddress], revision: 2 };
await request('POST', ':commit', bob, { writes: [pollChange(yes)] }, 403);
await request('POST', ':commit', member, { writes: [pollChange({ ...yes, pending: [] })] }, 403);
await request('POST', ':commit', member, { writes: [pollChange(yes), reasonWrite(voterAddress, '')] }, 200);
const no = { votes: { ...yes.votes, [bobAddress]: 'no' }, last: bobAddress, action: 'vote', revision: 3 };
await request('POST', ':commit', bob, { writes: [pollChange(no), reasonWrite(bobAddress, 'Privater Grund')] }, 200);
await request('GET', `gigPolls/poll-gig/reasons/${bobAddress}`, bob, undefined, 200);
await request('GET', `gigPolls/poll-gig/reasons/${bobAddress}`, member, undefined, 403);
await request('GET', `gigPolls/poll-gig/reasons/${bobAddress}`, organization, undefined, 200);

const replacement = { replacements: { [bobAddress]: 'Marie' }, pending: [claraAddress], last: bobAddress, action: 'replacement', revision: 4 };
await request('POST', ':commit', bob, { writes: [pollChange(replacement)] }, 403);
await request('POST', ':commit', organization, { writes: [pollChange(replacement)] }, 200);
const finishPoll = { ...pollChange({ ...replacement, replacements: { ...replacement.replacements, [claraAddress]: 'Peter' },
  pending: [], last: claraAddress, revision: 5 }), updateTransforms: [{fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME'}] };
await request('POST', ':commit', organization, { writes: [finishPoll] }, 403);
const acceptGig = { update: { name: `${prefix}/gigs/poll-gig`, fields: fields({ status: 'accepted', revision: 2, pollAcceptedDate: pollGig.date }) },
  updateMask: { fieldPaths: ['status', 'revision', 'pollAcceptedDate'] } };
const history = { update: { name: `${prefix}/gigPlanning/poll-gig/history/status-2`, fields: fields({ type: 'status', previousStatus: 'inquiry',
  status: 'accepted', revision: 2, text: 'Umfrage erfolgreich', author: 'test-organization', authorName: 'Orga' }) },
updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] };
await request('POST', ':commit', organization, { writes: [finishPoll, acceptGig, history] }, 200);
await request('GET', 'gigPlanning/poll-gig/history/status-2', organization, undefined, 200);
await request('POST', ':commit', member, { writes: [pollChange({ ...yes, revision: 6 })] }, 403);

const checklist = { ...privateDetails, completedTasks: ['share-poll', 'notify-acceptance'] };
await request('PATCH', 'gigPlanning/poll-gig', member, checklist, 403);
await request('PATCH', 'gigPlanning/poll-gig', organization, { ...checklist, completedTasks: ['poll-success'] }, 403);
await request('PATCH', 'gigPlanning/poll-gig', organization, { ...checklist, completedTasks: ['share-poll','share-poll'] }, 403);
const taskHistory = { update: { name: `${prefix}/gigPlanning/poll-gig/history/task-1`, fields: fields({ type: 'task',
  text: 'Aufgabe erledigt: Bandumfrage in der Gruppe teilen', author: 'test-organization', authorName: 'Orga' }) },
updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] };
await request('POST', ':commit', organization, { writes: [
  { update: { name: `${prefix}/gigPlanning/poll-gig`, fields: fields(checklist) } }, taskHistory,
] }, 200);
await request('GET', 'gigPlanning/poll-gig/history/task-1', organization, undefined, 200);
await request('GET', 'gigPlanning/poll-gig/history/task-1', member, undefined, 403);
await request('PATCH', 'gigPlanning/poll-gig', organization, { ...checklist, completedTasks: ['notify-acceptance'], revision: 2 }, 200);

const ownAddress = 'admin@example.test';
const ownParticipants = { [ownAddress]: 'Admin' };
await request('PATCH', 'gigSettings/pollParticipants', admin, { participants: ownParticipants }, 200);
await request('PATCH', 'gigs/own-poll', admin, gig, 200);
const ownPollPath = `${prefix}/gigPolls/own-poll`;
await request('POST', ':commit', admin, { writes: [{
  update: { name: ownPollPath, fields: fields({ ...poll, date: '', participants: ownParticipants, pending: [ownAddress] }) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
}] }, 200);
const ownVote = { votes: { [ownAddress]: 'yes' }, pending: [], last: ownAddress, action: 'vote', revision: 2 };
await request('POST', ':commit', admin, { writes: [{
  update: { name: ownPollPath, fields: fields(ownVote) }, updateMask: { fieldPaths: Object.keys(ownVote) },
  updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
}, {
  update: { name: `${ownPollPath}/reasons/${ownAddress}`, fields: fields({ text: '' }) },
}, {
  update: { name: `${prefix}/gigs/own-poll`, fields: fields({ status: 'accepted', revision: 2, pollAcceptedDate: '' }) },
  updateMask: { fieldPaths: ['status', 'revision', 'pollAcceptedDate'] },
}, {
  update: { name: `${prefix}/gigPlanning/own-poll/history/status-2`, fields: fields({ type: 'status', previousStatus: 'inquiry',
    status: 'accepted', revision: 2, text: 'Umfrage erfolgreich', author: 'test-admin', authorName: 'Admin' }) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
}] }, 200);

const testGeneration = '00000000-0000-4000-8000-000000000042';
const sandboxRoot = `sandboxData/${testGeneration}`;
const activateSandbox = generation => ({ writes: [{
  update: { name: `${prefix}/sandboxSettings/current`, fields: fields({ generation }) },
  updateTransforms: [{ fieldPath: 'copiedAt', setToServerValue: 'REQUEST_TIME' }],
}] });
const sandboxDescriptor = generation => ({ writes: [{
  update: { name: `${prefix}/sandboxData/${generation}`, fields: fields({ owner: 'test-admin' }) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
}] });
await request('POST', ':commit', member, sandboxDescriptor(testGeneration), 403);
await request('POST', ':commit', admin, sandboxDescriptor(testGeneration), 200);
await request('PATCH', `${sandboxRoot}/gigs/first`, member, gig, 403);
await request('PATCH', `${sandboxRoot}/gigs/first`, admin, { ...gig, title: 'Test copy' }, 200);
await request('PATCH', `${sandboxRoot}/gigPlanning/first`, admin, { ...privateDetails, price: '1650 EUR' }, 200);
await request('PATCH', `${sandboxRoot}/gigSettings/pollParticipants`, admin, { participants: { [voterAddress]: 'Member' } }, 200);
await request('GET', `${sandboxRoot}/gigs/first`, member, undefined, 403);
await request('POST', ':commit', member, activateSandbox(testGeneration), 403);
await request('POST', ':commit', admin, activateSandbox(testGeneration), 200);
await request('GET', 'sandboxSettings/current', member, undefined, 200);
await request('GET', `${sandboxRoot}/gigs/first`, outsider, undefined, 403);
await request('GET', `${sandboxRoot}/gigPlanning/first`, member, undefined, 403);
await request('GET', `${sandboxRoot}/gigPlanning/first`, organization, undefined, 200);
await request('PATCH', `${sandboxRoot}/gigSettings/calendars`, admin, settings, 403);

const financeFixture = { entries: { booking: { date: '2026-12-30', cents: 10000, category: '' } } };
for (const base of ['finance', `${sandboxRoot}/finance`]) {
  await request('PATCH', `${base}/2026-12`, member, financeFixture, 403);
  await request('PATCH', `${base}/2026-12`, organization, financeFixture, 403);
  await request('PATCH', `${base}/2026-12`, admin, financeFixture, 200);
  await request('GET', `${base}/2026-12`, admin, undefined, 200);
  await request('GET', `${base}/2026-12`, member, undefined, 403);
  await request('GET', `${base}/2026-12`, outsider, undefined, 403);
  await request('PATCH', `${base}/invalid`, admin, financeFixture, 403);
  const balance = { entries: { date: '2026-12-30', cents: 245000 } };
  await request('PATCH', `${base}/balance`, member, balance, 403);
  await request('PATCH', `${base}/balance`, admin, financeFixture, 403);
  await request('PATCH', `${base}/balance`, admin, balance, 200);
  await request('GET', `${base}/balance`, member, undefined, 403);
  await request('GET', `${base}/balance`, admin, undefined, 200);
}

const sandboxPollName = `${prefix}/${sandboxRoot}/gigPolls/first`;
const sandboxPoll = { ...poll, title: 'Test copy', date: '', participants: { [voterAddress]: 'Member' }, pending: [voterAddress] };
await request('POST', ':commit', organization, { writes: [{
  update: { name: sandboxPollName, fields: fields(sandboxPoll) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
}] }, 200);
const sandboxVote = { ...ownVote, votes: { [voterAddress]: 'yes' }, last: voterAddress };
await request('POST', ':commit', member, { writes: [{
  update: { name: sandboxPollName, fields: fields(sandboxVote) }, updateMask: { fieldPaths: Object.keys(sandboxVote) },
  updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
}, {
  update: { name: `${sandboxPollName}/reasons/${voterAddress}`, fields: fields({ text: '' }) },
}, {
  update: { name: `${prefix}/${sandboxRoot}/gigs/first`, fields: fields({ status: 'accepted', revision: 2, pollAcceptedDate: '' }) },
  updateMask: { fieldPaths: ['status', 'revision', 'pollAcceptedDate'] },
}, {
  update: { name: `${prefix}/${sandboxRoot}/gigPlanning/first/history/status-2`, fields: fields({ type: 'status', previousStatus: 'inquiry',
    status: 'accepted', revision: 2, text: 'Umfrage erfolgreich', author: 'test-member', authorName: 'Member' }) },
  updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
}] }, 200);
const tested = await request('GET', `${sandboxRoot}/gigs/first`, member, undefined, 200);
const live = await request('GET', 'gigs/first', member, undefined, 200);
assert.equal(tested.fields.status.stringValue, 'accepted');
assert.equal(live.fields.status.stringValue, 'confirmed');
assert.equal(live.fields.title.stringValue, gig.title);
await request('GET', `${sandboxRoot}/gigPlanning/first/history/status-2`, organization, undefined, 200);

function deletionLock(scope, uid) {
  return { writes: [{ update: { name: `${prefix}/${scope}gigDeletion/first`,
    fields: fields({ uid, token: '00000000-0000-4000-8000-000000000101' }) },
    updateTransforms: [{ fieldPath: 'startedAt', setToServerValue: 'REQUEST_TIME' }] }] };
}
const cascade = (scope, paths) => ({ writes: [...paths, 'gigDeletion/first'].map(path => ({ delete: `${prefix}/${scope}${path}` })) });
await request('POST', ':commit', member, deletionLock('', 'test-member'), 403);
await request('POST', ':commit', organization, deletionLock(sandboxRoot + '/', 'test-organization'), 200);
const sandboxCascade = cascade(sandboxRoot + '/', ['gigs/first', 'gigPlanning/first', 'gigPlanning/first/history/status-2',
  'gigPolls/first', `gigPolls/first/reasons/${voterAddress}`]);
await request('POST', ':commit', member, sandboxCascade, 403);
await request('POST', ':commit', organization, sandboxCascade, 200);
await request('GET', `${sandboxRoot}/gigs/first`, member, undefined, 404);
await request('GET', 'gigs/first', member, undefined, 200);

await request('POST', ':commit', organization, deletionLock('', 'test-organization'), 200);
await request('GET', 'gigPlanning/first/restores', organization, undefined, 200);
await request('POST', ':commit', organization, { writes: [historyWrite('during-deletion', {
  type: 'note', text: 'Late entry', author: 'test-organization', authorName: 'Orga',
})] }, 403);
await request('POST', ':commit', organization, deletionLock('', 'test-organization'), 403);
await request('POST', ':commit', admin, cascade('', ['gigs/first']), 403);
await request('POST', ':commit', organization, { writes: [{ delete: prefix + '/gigDeletion/first' }] }, 200);

const newGeneration = '00000000-0000-4000-8000-000000000043';
await request('POST', ':commit', admin, sandboxDescriptor(newGeneration), 200);
await request('POST', ':commit', admin, activateSandbox(newGeneration), 200);
await request('GET', `${sandboxRoot}/gigs/first`, member, undefined, 403);
await request('PATCH', `${sandboxRoot}/gigs/first`, member, { ...gig, revision: 3 }, 403);
const bandEmail = 'toern.on.band@gmail.com';
const bandAdmin = memberToken('test-band-admin', bandEmail);
await request('PATCH', 'memberEmails/' + bandEmail, 'owner', { role: 'admin', enabled: true }, 200);
const restoreReceipt = { update: { name: prefix + '/backupOperations/productionRestore' },
  updateTransforms: [{ fieldPath: 'restoredAt', setToServerValue: 'REQUEST_TIME' }] };
const restoreWrites = { writes: [{ delete: prefix + '/gigs/first' }, { delete: prefix + '/finance/2026-12' }, restoreReceipt] };
await request('POST', ':commit', member, restoreWrites, 403);
await request('POST', ':commit', admin, restoreWrites, 403);
await request('POST', ':commit', bandAdmin, { writes: [restoreWrites.writes[0]] }, 403);
await request('POST', ':commit', bandAdmin, restoreWrites, 200);
await request('GET', 'finance/2026-12', bandAdmin, undefined, 404);
await request('GET', `${sandboxRoot}/finance/2026-12`, 'owner', undefined, 200);
await request('GET', 'gigs/first', member, undefined, 404);
for (const scope of ['', `sandboxData/${newGeneration}/`]) {
  const dailyParticipants = { [voterAddress]: 'Member' };
  await request('PATCH', scope + 'gigSettings/pollParticipants', admin, { participants: dailyParticipants }, 200);
  const event = { ...gig, date: '2027-06-21', endDate: '2027-06-23' };
  const gigName = prefix + '/' + scope + 'gigs/multi';
  await request('PATCH', scope + 'gigs/multi', member, { ...event, playTimes: ['19:30/02:00'] }, 403);
  await request('PATCH', scope + 'gigs/multi', member, { ...event, playTimes: { '2027-06-21': '19:30/02:00' } }, 200);
  await request('PATCH', scope + 'gigs/multi', member, { ...event, endDate: '2027-06-20', revision: 2 }, 403);
  const pollPath = scope + 'gigPolls/multi';
  const pollName = prefix + '/' + pollPath;
  const initial = createPoll(event, dailyParticipants);
  await request('POST', ':commit', organization, { writes: [{
    update: { name: pollName, fields: fields(initial) },
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
  }] }, 200);
  const comment = { update: { name: pollName, fields: fields({ comment: 'Bring the second setup on day two.' }) },
    updateMask: { fieldPaths: ['comment'] } };
  await request('POST', ':commit', member, { writes: [comment] }, 403);
  await request('POST', ':commit', organization, { writes: [comment] }, 200);
  const created = await request('GET', pollPath, member, undefined, 200);
  let state = initial;
  for (const [index, day] of initial.days.entries()) {
    const vote = index === 1 ? 'no' : 'yes';
    const updated = changePoll(state, voterAddress, 'vote', vote, day);
    state = { ...state, ...updated };
    const voteWrite = { update: { name: pollName, fields: fields(updated) }, updateMask: { fieldPaths: Object.keys(updated) } };
    const reason = { update: { name: `${pollName}/reasons/${day}:${voterAddress}`,
      fields: { ...fields({ text: 'Comment on this day' }), pollCreatedAt: created.fields.createdAt } } };
    await request('POST', ':commit', member, { writes: [voteWrite, reason] }, 200);
    await request('GET', `${pollPath}/reasons/${day}:${voterAddress}`, member, undefined, 200);
    await request('GET', `${pollPath}/reasons/${day}:${voterAddress}`, bob, undefined, 403);
    await request('GET', `${pollPath}/reasons/${day}:${voterAddress}`, organization, undefined, 200);
  }
  assert.equal((await request('GET', scope + 'gigs/multi', member, undefined, 200)).fields.status.stringValue, 'inquiry');
  const replacement = changePoll(state, voterAddress, 'replacement', 'Marie', initial.days[1]);
  const accepted = { status: 'accepted', revision: 2, pollAcceptedDate: event.date, pollAcceptedEndDate: event.endDate };
  await request('POST', ':commit', organization, { writes: [{
    update: { name: pollName, fields: fields(replacement) }, updateMask: { fieldPaths: Object.keys(replacement) },
    updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
  }, {
    update: { name: gigName, fields: fields(accepted) }, updateMask: { fieldPaths: Object.keys(accepted) },
  }] }, 200);
  assert.equal((await request('GET', scope + 'gigs/multi', member, undefined, 200)).fields.status.stringValue, 'accepted');
  const financials = { ...privateDetails, technologyNet: '450,00', priceTaxRate: 7, technologyTaxRate: 19, systemInPlace: true,
    customerEmails: 'contact@example.test, office@example.test', billingEmails: 'billing@example.test',
    sentContracts: 'https://drive.google.com/file/d/sent/view', signedContracts: 'https://drive.google.com/file/d/signed/view',
    contractFileNames: { 'https://drive.google.com/file/d/signed/view': 'signed.pdf' } };
  await request('PATCH', scope + 'gigPlanning/multi', member, financials, 403);
  await request('PATCH', scope + 'gigPlanning/multi', organization, { ...financials, priceTaxRate: -1 }, 403);
  await request('PATCH', scope + 'gigPlanning/multi', organization, { ...financials, systemInPlace: 'true' }, 403);
  await request('PATCH', scope + 'gigPlanning/multi', organization, { ...financials, customerEmails: ['contact@example.test'] }, 403);
  await request('PATCH', scope + 'gigPlanning/multi', organization, { ...financials, signedContracts: ['not a string'] }, 403);
  await request('PATCH', scope + 'gigPlanning/multi', organization, financials, 200);
  await request('GET', scope + 'gigPlanning/multi', member, undefined, 403);
  assert.equal((await request('GET', scope + 'gigPlanning/multi', organization, undefined, 200)).fields.technologyNet.stringValue, '450,00');
  const dictatedName = `${prefix}/${scope}gigPlanning/multi/history/dictated`;
  await request('POST', ':commit', organization, { writes: [{ update: { name: dictatedName,
    fields: fields({ type: 'dictated', text: 'Original dictation', author: 'test-organization', authorName: 'Orga' }) },
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] }] }, 200);
  await request('POST', ':commit', organization, editNote(dictatedName, { text: 'Corrected dictation' }), 200);
}
for (const scope of ['', `sandboxData/${newGeneration}/`]) {
  const pollPath = scope + 'rehearsalPolls/july';
  const contractSettings = scope + 'gigSettings/contractFolders';
  const folders = { sentContracts: { id: 'sent-folder', name: 'Sent' }, signedContracts: { id: 'signed-folder', name: 'Signed' } };
  await request('PATCH', contractSettings, organization, folders, 403);
  await request('PATCH', contractSettings, admin, { ...folders, signedContracts: folders.sentContracts }, 403);
  await request('PATCH', contractSettings, admin, folders, 200);
  await request('GET', contractSettings, member, undefined, 403);
  const savedFolders = await request('GET', contractSettings, organization, undefined, 200);
  assert.equal(savedFolders.fields.signedContracts.mapValue.fields.id.stringValue, 'signed-folder');
  const name = prefix + '/' + pollPath;
  const date = '2027-07-07';
  const rehearsal = { title: 'Probe', start: '2027-07-01', end: '2027-07-31',
    dates: [date], participants: { [voterAddress]: 'Member' }, voters: [voterAddress], votes: {}, revision: 1 };
  const create = { writes: [{ update: { name, fields: fields(rehearsal) },
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }] }] };
  await request('POST', ':commit', member, create, 403);
  await request('POST', ':commit', organization, create, 200);
  await request('GET', pollPath, member, undefined, 200);
  await request('GET', pollPath, bob, undefined, 403);
  const parent = scope ? scope.slice(0, -1) + ':runQuery' : ':runQuery';
  await request('POST', parent, member, { structuredQuery: {
    from: [{ collectionId: 'rehearsalPolls' }],
    where: { fieldFilter: { field: { fieldPath: 'voters' }, op: 'ARRAY_CONTAINS', value: { stringValue: voterAddress } } },
  } }, 200);
  const answer = votes => ({ writes: [{ update: { name, fields: fields({ votes, revision: 2 }) },
    updateMask: { fieldPaths: ['votes', 'revision'] } }] });
  await request('POST', ':commit', member, answer({ [voterAddress]: ['2027-07-08'] }), 403);
  await request('POST', ':commit', member, answer({ [bobAddress]: [date] }), 403);
  await request('POST', ':commit', bob, answer({ [voterAddress]: [date] }), 403);
  await request('POST', ':commit', member, answer({ [voterAddress]: [date] }), 200);
  const rename = { writes: [{ update: { name, fields: fields({ title: 'Probe im Juli', revision: 3 }) },
    updateMask: { fieldPaths: ['title', 'revision'] } }] };
  await request('POST', ':commit', member, rename, 403);
  await request('POST', ':commit', organization, rename, 200);
  const renamed = await request('GET', pollPath, member, undefined, 200);
  assert.equal(renamed.fields.title.stringValue, 'Probe im Juli');
  assert.equal(renamed.fields.votes.mapValue.fields[voterAddress].arrayValue.values[0].stringValue, date);
  await request('DELETE', pollPath, member, undefined, 403);
  await request('DELETE', pollPath, organization, undefined, 200);
  await request('GET', pollPath, organization, undefined, 404);
}
console.log('Production and sandbox rules verified, including rehearsal poll access and votes.');

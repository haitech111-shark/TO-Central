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

async function request(method, path, token, values, expected) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let body;
  if (values) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ fields: Object.fromEntries(Object.entries(values).map(([key, value]) => {
      const field = typeof value === 'string' ? { stringValue: value }
        : typeof value === 'boolean' ? { booleanValue: value } : { integerValue: String(value) };
      return [key, field];
    })) });
  }
  const response = await fetch(`${root}/${path}`, { method, headers, body });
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
console.log('Gig rules: allowed and denied reads and writes verified.');

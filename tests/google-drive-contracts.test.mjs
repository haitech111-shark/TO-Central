import assert from 'node:assert/strict';
import test from 'node:test';
import { changeGigContract } from '../public/gig-contracts.mjs';
import { connectContractDrive } from '../public/google-drive-contracts.mjs';

test('contract upload sends the file to the selected restricted folder', async () => {
  const file = new File(['contract bytes'], 'signed.pdf', { type: 'application/pdf' });
  let uploaded;
  const drive = connectContractDrive({ token: 'test' }, async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test');
    if (url.includes('/permissions?')) return Response.json({ permissions: [{ type: 'user' }] });
    if (options.method === 'POST') {
      uploaded = await options.body.text();
      return Response.json({ id: 'contract' });
    }
    return Response.json({ name: 'Signed', mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: true } });
  });
  const link = await drive.upload(file, 'signed-folder');
  assert.equal(link, 'https://drive.google.com/file/d/contract/view');
  assert.match(uploaded, /"parents":\["signed-folder"\]/);
  assert.match(uploaded, /contract bytes/);
  const linked = changeGigContract({}, 'signedContracts', link, false, file.name);
  assert.equal(linked.value, link);
  assert.deepEqual(linked.names, { [link]: 'signed.pdf' });
  const removed = changeGigContract({ signedContracts: link, contractFileNames: linked.names }, 'signedContracts', link, true);
  assert.equal(removed.value, '');
  assert.deepEqual(removed.names, {});
});

test('a publicly shared contract folder is rejected before upload', async () => {
  const drive = connectContractDrive({ token: 'test' }, async (url, options) => {
    assert.notEqual(options.method, 'POST');
    return Response.json(url.includes('/permissions?') ? { permissions: [{ type: 'anyone' }] }
      : { mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: true } });
  });
  await assert.rejects(() => drive.upload(new File(['file'], 'contract.pdf'), 'public-folder'),
    error => error.cause === 'public-folder');
});

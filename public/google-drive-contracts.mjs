import { chooseDriveFolder } from './google-drive-backups.mjs';

const driveFiles = 'https://www.googleapis.com/drive/v3/files';
const uploadFiles = 'https://www.googleapis.com/upload/drive/v3/files';

export function connectContractDrive(credentials, fetcher = fetch) {
  async function request(url, options = {}) {
    const response = await fetcher(url, { ...options, headers: {
      ...options.headers, Authorization: 'Bearer ' + credentials.token,
    } });
    if (!response.ok) throw new Error('Drive request failed.', { cause: response.status });
    return response;
  }

  async function checkFolder(id) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Invalid Drive folder ID.');
    const folder = await (await request(`${driveFiles}/${id}?supportsAllDrives=true&fields=name,mimeType,trashed,capabilities(canAddChildren)`)).json();
    if (folder.mimeType !== 'application/vnd.google-apps.folder' || folder.trashed || !folder.capabilities?.canAddChildren) {
      throw new Error('Writable Drive folder required.', { cause: 'folder' });
    }
    let token;
    do {
      const query = new URLSearchParams({ supportsAllDrives: 'true', fields: 'nextPageToken,permissions(type,deleted)' });
      if (token) query.set('pageToken', token);
      const access = await (await request(`${driveFiles}/${id}/permissions?${query}`)).json();
      if (access.permissions?.some(permission => !permission.deleted && ['anyone', 'domain'].includes(permission.type))) {
        throw new Error('Restricted Drive folder required.', { cause: 'public-folder' });
      }
      token = access.nextPageToken;
    } while (token);
    return { id, name: folder.name };
  }

  return {
    async chooseFolder(label) {
      const id = await chooseDriveFolder(credentials, `Drive-Ordner auswählen · ${label}`);
      return id ? checkFolder(id) : null;
    },
    checkFolder,
    async upload(file, folderId) {
      await checkFolder(folderId);
      const metadata = JSON.stringify({ name: file.name, parents: [folderId] });
      const mimeType = file.type || 'application/octet-stream';
      const fields = 'id,webViewLink,resourceKey';
      let response;
      if (file.size > 5 * 1024 * 1024) {
        const session = await request(`${uploadFiles}?uploadType=resumable&supportsAllDrives=true&fields=${fields}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': mimeType,
            'X-Upload-Content-Length': String(file.size) }, body: metadata,
        });
        const location = new URL(session.headers.get('Location'));
        if (location.origin !== new URL(uploadFiles).origin) throw new Error('Unexpected Drive upload endpoint.');
        response = await request(location, { method: 'PUT', headers: { 'Content-Type': mimeType }, body: file });
      } else {
        const boundary = 'tocentral-' + crypto.randomUUID();
        const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`
          + `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`, file, `\r\n--${boundary}--\r\n`]);
        response = await request(`${uploadFiles}?uploadType=multipart&supportsAllDrives=true&fields=${fields}`, {
          method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
        });
      }
      const saved = await response.json();
      if (!/^[\w-]+$/.test(saved.id ?? '')) throw new Error('Missing Drive file ID.');
      const url = new URL(saved.webViewLink ?? `https://drive.google.com/file/d/${saved.id}/view`);
      if (saved.resourceKey && !url.searchParams.has('resourcekey')) url.searchParams.set('resourcekey', saved.resourceKey);
      return url.href;
    },
  };
}

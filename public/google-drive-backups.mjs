const folderName = '22_Backups';
const marker = 'to-central-production';
const fileFields = 'id,name,createdTime';
const endpoint = 'https://www.googleapis.com/drive/v3';
let pickerReady;

export function prepareDrivePicker() {
  pickerReady ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.onload = () => window.gapi.load('picker', { callback: resolve, onerror: reject, timeout: 10000, ontimeout: reject });
    script.onerror = reject;
    document.head.append(script);
  }).catch(() => {
    pickerReady = undefined;
    throw new Error('Google Picker could not be loaded.');
  });
  return pickerReady;
}

export async function chooseDriveFolder({ token, apiKey, appId }, title) {
  await prepareDrivePicker();
  const picker = window.google.picker;
  return new Promise((resolve, reject) => {
    const view = new picker.DocsView(picker.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true);
    new picker.PickerBuilder().addView(view).setAppId(appId).setDeveloperKey(apiKey)
      .setOAuthToken(token).setOrigin(location.origin).setTitle(title)
      .setCallback(result => {
        if (result.action === picker.Action.PICKED) resolve(result.docs[0]?.id ?? null);
        if (result.action === picker.Action.CANCEL) resolve(null);
        if (result.action === picker.Action.ERROR) reject(new Error('Google Picker returned an error.'));
      }).build().setVisible(true);
  });
}

export function connectBackupDrive({ token, apiKey, appId }) {
  async function request(url, options = {}) {
    const response = await fetch(url, { ...options, headers: { ...options.headers, Authorization: 'Bearer ' + token } });
    if (!response.ok) throw new Error('Google Drive request failed (' + response.status + ').');
    return response.json();
  }

  async function list(query, fields, orderBy) {
    const parameters = new URLSearchParams({ q: 'trashed = false and ' + query, fields: `nextPageToken,files(${fields})`, pageSize: '100' });
    if (orderBy) parameters.set('orderBy', orderBy);
    const files = [];
    do {
      const { files: page, nextPageToken } = await request(endpoint + '/files?' + parameters);
      files.push(...(page ?? []));
      if (!nextPageToken) return files;
      parameters.set('pageToken', nextPageToken);
    } while (true);
  }

  async function openFolder(id) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Invalid Drive folder ID.');
    const folder = await request(endpoint + '/files/' + id + '?fields=name,mimeType,ownedByMe,trashed');
    if (folder.name !== folderName || folder.mimeType !== 'application/vnd.google-apps.folder'
      || !folder.ownedByMe || folder.trashed) throw new Error('Select the private 22_Backups folder owned by the band account.');
    const { permissions } = await request(endpoint + '/files/' + id + '/permissions?fields=permissions(role)');
    if (permissions?.some(permission => permission.role !== 'owner')) throw new Error('The 22_Backups folder must be private.');
    return {
      list: () => list(`'${id}' in parents and appProperties has { key='backupFormat' and value='${marker}' }`, fileFields, 'createdTime desc'),
      load: file => request(endpoint + '/files/' + encodeURIComponent(file) + '?alt=media'),
      async save(name, backup) {
        const boundary = 'tocentral-' + crypto.randomUUID();
        const metadata = { name: name + '.json', parents: [id], mimeType: 'application/json', appProperties: { backupFormat: marker } };
        const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
          + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(backup)}\r\n--${boundary}--\r\n`;
        return request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=' + fileFields,
          { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
      },
    };
  }

  return { chooseFolder: () => chooseDriveFolder({ token, apiKey, appId }, 'Ordner 22_Backups auswählen'), openFolder };
}

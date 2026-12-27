export const gigContractFields = Object.freeze({
  sentContracts: 'An Kunden gesendet',
  signedContracts: 'Unterschrieben zurück',
});

export function validContractFolders(folders) {
  return folders && typeof folders === 'object' && !Array.isArray(folders)
    && Object.entries(folders).every(([field, folder]) => Object.hasOwn(gigContractFields, field)
      && folder && Object.keys(folder).length === 2
      && typeof folder.id === 'string' && /^[\w-]{1,200}$/.test(folder.id)
      && typeof folder.name === 'string' && folder.name.length > 0 && folder.name.length <= 255)
    && (!folders.sentContracts || folders.sentContracts.id !== folders.signedContracts?.id);
}

export function sandboxContractFolder(field) {
  return { id: 'example-' + field, name: field === 'sentContracts' ? 'Gesendete Verträge (Test)' : 'Unterschriebene Verträge (Test)' };
}

export function splitContractLinks(value = '') {
  return value.split(/\r?\n/).map(link => link.trim()).filter(Boolean);
}

export function isContractLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    if (url.hostname === 'drive.google.com') {
      return /^\/file\/d\/[\w-]+(?:\/|$)/.test(url.pathname)
        || (url.pathname === '/open' && /^[\w-]+$/.test(url.searchParams.get('id') ?? ''));
    }
    return url.hostname === 'docs.google.com' && /^\/document\/d\/[\w-]+(?:\/|$)/.test(url.pathname);
  } catch {
    return false;
  }
}

export function changeGigContract(details, field, link, remove) {
  if (!Object.hasOwn(gigContractFields, field) || !isContractLink(link)) throw new Error('Invalid contract link.');
  const links = new Set(splitContractLinks(details[field]));
  if (remove) links.delete(link);
  else links.add(link);
  const value = [...links].join('\n');
  if (value.length > 4000) throw new Error('Too many links in this contract category.', { cause: 'limit' });
  if (value === (details[field] ?? '')) return undefined;
  return { field, value, text: `Verträge – ${gigContractFields[field]}: ${remove ? 'Zuordnung entfernt' : 'Datei zugeordnet'}.` };
}

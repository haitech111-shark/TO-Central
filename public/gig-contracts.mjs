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

export function validContractFileNames(names, details) {
  if (!names || typeof names !== 'object' || Array.isArray(names)) return false;
  const known = new Set(Object.keys(gigContractFields).flatMap(field => splitContractLinks(details[field])));
  return Object.entries(names).every(([link, name]) => known.has(link) && isContractLink(link)
    && typeof name === 'string' && name.trim().length > 0 && name.length <= 255 && !/[\r\n]/.test(name));
}

export function parseContractRows(value) {
  return splitContractLinks(value).map(row => {
    const separator = row.lastIndexOf(' | ');
    return separator < 0 ? { link: row, name: '' }
      : { link: row.slice(separator + 3).trim(), name: row.slice(0, separator).trim() };
  });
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

export function changeGigContract(details, field, link, remove, fileName) {
  if (!Object.hasOwn(gigContractFields, field) || !isContractLink(link)) throw new Error('Invalid contract link.');
  const links = new Set(splitContractLinks(details[field]));
  if (remove) links.delete(link);
  else links.add(link);
  const value = [...links].join('\n');
  if (value.length > 4000) throw new Error('Too many links in this contract category.', { cause: 'limit' });
  const names = { ...details.contractFileNames };
  if (remove && !Object.keys(gigContractFields).some(other => other !== field && splitContractLinks(details[other]).includes(link))) delete names[link];
  const cleanName = fileName?.replace(/[\r\n]/g, ' ').trim().slice(0, 255);
  if (!remove && cleanName) names[link] = cleanName;
  if (value === (details[field] ?? '') && names[link] === details.contractFileNames?.[link]) return undefined;
  return { field, value, names, text: `Verträge – ${gigContractFields[field]}: ${remove ? 'Zuordnung entfernt' : 'Datei zugeordnet'}.` };
}

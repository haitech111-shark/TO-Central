export const gigContractFields = Object.freeze({
  sentContracts: 'An Kunden gesendet',
  signedContracts: 'Unterschrieben zurück',
});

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

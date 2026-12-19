export const areaNames = Object.freeze({
  planer: 'Setlisten', leadsheets: 'Lead-Sheets', gigs: 'Gigs', booking: 'Gigplanung',
  technik: 'Technik', promo: 'Promo', finanzen: 'Finanzen',
});

export const defaultAccess = Object.freeze({
  member: ['planer', 'leadsheets', 'gigs', 'technik', 'promo'],
  organization: Object.keys(areaNames),
});

export function canAccessArea(matrix, role, area) {
  return role === 'admin' || (matrix?.[role] ?? defaultAccess[role] ?? []).includes(area);
}

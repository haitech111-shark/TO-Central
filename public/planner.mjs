export const sheetRoles = ['Default', 'Guitar', 'Bass', 'Drums', 'Vocal', 'Keys'];

export const markingPalette = [
  { id: 'red', name: 'Rot', label: 'Sängerin', color: '#ad2024' },
  { id: 'black', name: 'Schwarz', label: 'Keyboard / andere', color: '#141414' },
  { id: 'brown', name: 'Braun', label: 'Zu klären', color: '#784b00' },
  { id: 'blue', name: 'Blau', label: 'Blau', color: '#2455a1' },
  { id: 'green', name: 'Grün', label: 'Grün', color: '#196645' },
  { id: 'purple', name: 'Violett', label: 'Violett', color: '#73429b' },
  { id: 'orange', name: 'Orange', label: 'Orange', color: '#a34c0c' },
  { id: 'pink', name: 'Pink', label: 'Pink', color: '#a72c68' },
];

const legacyMarkings = new Map([['singer', 'red'], ['other', 'black'], ['review', 'brown']]);

export function markingId(song) {
  return song?.marking ?? legacyMarkings.get(song?.vocal) ?? 'black';
}

export function markings(plan) {
  return markingPalette.map(marking => ({
    ...marking, label: plan.markingLabels?.[marking.id] ?? marking.label,
  }));
}

export function removeSet(plan, setId) {
  if (!plan.sets.some(set => set.id === setId)) return plan;
  const next = { ...plan, sets: plan.sets.filter(set => set.id !== setId) };
  if (plan.collections) {
    next.collections = plan.collections.map(collection => collection.setIds.includes(setId)
      ? { ...collection, setIds: collection.setIds.filter(id => id !== setId) }
      : collection);
  }
  return next;
}

export function addSet(plan, set, collectionId) {
  const next = { ...plan, sets: [...plan.sets, set] };
  if (!collectionId || !plan.collections) return next;
  return {
    ...next,
    collections: plan.collections.map(collection => collection.id === collectionId
      ? { ...collection, setIds: [...collection.setIds, set.id] } : collection),
  };
}

export function collectionSets(plan, collectionId) {
  const collection = plan.collections?.find(item => item.id === collectionId);
  if (!collection) return plan.sets;
  const byId = new Map(plan.sets.map(set => [set.id, set]));
  return collection.setIds.map(id => byId.get(id));
}

export function saveCollection(plan, { id, title, setIds }) {
  const collections = plan.collections ?? [];
  const previous = collections.find(collection => collection.id === id);
  const knownSets = new Set(plan.sets.map(set => set.id));
  const selected = new Set(setIds.filter(setId => knownSets.has(setId)));
  const ordered = (previous?.setIds ?? []).filter(setId => selected.delete(setId));
  const collection = { id, title, setIds: [...ordered, ...selected] };
  return { ...plan, collections: previous
    ? collections.map(item => item === previous ? collection : item)
    : [...collections, collection] };
}

export function setOverviewPosition(plan, setId, position, collectionId) {
  const visible = collectionSets(plan, collectionId);
  const index = visible.findIndex(set => set.id === setId);
  if (index < 0 || !Number.isInteger(position) || position < 1
    || position > visible.length || position === index + 1) return plan;
  const sets = [...visible];
  const [set] = sets.splice(index, 1);
  sets.splice(position - 1, 0, set);
  if (collectionId && plan.collections?.some(item => item.id === collectionId)) {
    return { ...plan, collections: plan.collections.map(item => item.id === collectionId
      ? { ...item, setIds: sets.map(set => set.id) } : item) };
  }
  return { ...plan, sets };
}

export function overviewColumns(sets) {
  const columnCount = Math.min(3, Math.ceil(sets.length / 3));
  const baseSize = columnCount ? Math.floor(sets.length / columnCount) : 0;
  let start = 0;
  return Array.from({ length: columnCount }, (_, index) => {
    const end = start + baseSize + Number(index < sets.length % columnCount);
    const column = sets.slice(start, end);
    start = end;
    return column;
  });
}

export const defaultSongDuration = 4;

export function validSongDuration(value) {
  return Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER / 100
    && Math.round(value * 100) / 100 === value;
}

export function setDurationMinutesLabel(set, songs) {
  const hundredths = set.entries.reduce((sum, entry) =>
    sum + Math.round((songs.get(entry.songId)?.durationMinutes ?? defaultSongDuration) * 100), 0);
  return `${(hundredths / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} Min.`;
}

export function setDurationLabel(set, songs) {
  return `Dauer: ${setDurationMinutesLabel(set, songs)}`;
}

export function readPlan(value) {
  const isTitle = value => typeof value === 'string' && value.trim().length > 0;
  if (value?.version !== 1 || !isTitle(value.id) || !Array.isArray(value.songs) || !Array.isArray(value.sets)) {
    throw new Error('Unsupported plan format.');
  }
  const ids = new Set();
  for (const song of value.songs) {
    if (!isTitle(song?.id) || ids.has(song.id) || !isTitle(song.title)
      || (song.comment !== undefined && (typeof song.comment !== 'string' || song.comment.length > 300))
      || (song.durationMinutes !== undefined && !validSongDuration(song.durationMinutes))
      || (song.gemaEntries !== undefined && (!Array.isArray(song.gemaEntries) || song.gemaEntries.some(entry =>
        !entry || typeof entry.title !== 'string' || typeof entry.artist !== 'string'
        || entry.title.length > 200 || entry.artist.length > 200 || !(entry.title.trim() || entry.artist.trim()))))
      || (song.marking === undefined ? !legacyMarkings.has(song.vocal)
        : !markingPalette.some(marking => marking.id === song.marking))) {
      throw new Error('Invalid song.');
    }
    ids.add(song.id);
  }
  if (value.markingLabels !== undefined && (!value.markingLabels || typeof value.markingLabels !== 'object'
    || Array.isArray(value.markingLabels) || Object.entries(value.markingLabels).some(([id, label]) =>
      !markingPalette.some(marking => marking.id === id) || !isTitle(label) || label.length > 30))) {
    throw new Error('Invalid marking labels.');
  }
  for (const set of value.sets) {
    if (!isTitle(set?.id) || ids.has(set.id) || !isTitle(set.title) || !Array.isArray(set.entries)) {
      throw new Error('Invalid set.');
    }
    ids.add(set.id);
    for (const entry of set.entries) {
      if (!isTitle(entry?.id) || ids.has(entry.id) || !value.songs.some(song => song.id === entry.songId)) {
        throw new Error('Invalid set entry.');
      }
      ids.add(entry.id);
    }
  }
  if (value.collections !== undefined) {
    const setIds = new Set(value.sets.map(set => set.id));
    if (!Array.isArray(value.collections)) throw new Error('Invalid collections.');
    for (const collection of value.collections) {
      if (!isTitle(collection?.id) || ids.has(collection.id) || !isTitle(collection.title)
        || !Array.isArray(collection.setIds) || new Set(collection.setIds).size !== collection.setIds.length
        || collection.setIds.some(id => !setIds.has(id))) {
        throw new Error('Invalid collection.');
      }
      ids.add(collection.id);
    }
  }
  return value;
}

export function placeSong(plan, { songId, sourceSetId, entryId, targetSetId, beforeId, newId }) {
  const target = plan.sets.find(set => set.id === targetSetId);
  const source = plan.sets.find(set => set.id === sourceSetId);
  const entry = entryId
    ? source?.entries.find(entry => entry.id === entryId)
    : plan.songs.some(song => song.id === songId) && { id: newId, songId };
  if (!target || !entry || entry.id === beforeId
    || (beforeId && !target.entries.some(entry => entry.id === beforeId))) return plan;

  return {
    ...plan,
    sets: plan.sets.map(set => {
      if (set !== source && set !== target) return set;
      const entries = set.entries.filter(existing => existing.id !== entry.id);
      if (set === target) {
        const index = beforeId ? entries.findIndex(entry => entry.id === beforeId) : entries.length;
        entries.splice(index, 0, entry);
      }
      return { ...set, entries };
    }),
  };
}

export function exportRows(plan, setIds, role, sheets) {
  const byId = new Map(plan.songs.map(song => [song.id, song]));
  return plan.sets.filter(set => setIds.has(set.id)).map(set => ({
    title: set.title,
    rows: set.entries.map(entry => {
      const song = byId.get(entry.songId);
      const preferred = sheets.get(JSON.stringify([plan.id, song.id, role]));
      const fallback = sheets.get(JSON.stringify([plan.id, song.id, 'Default']));
      return { ...song, sheet: preferred ?? fallback, source: preferred ? role : fallback ? 'Default' : null };
    }),
  }));
}

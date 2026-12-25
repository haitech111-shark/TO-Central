import assert from 'node:assert/strict';
import test from 'node:test';
import { demo } from '../public/demo.mjs';
import { addSet, collectionSets, exportRows, markingId, markings, overviewColumns, placeSong, readPlan, removeSet, saveCollection, setDurationLabel, setOverviewPosition } from '../public/planner.mjs';
import { makeOverviewPdf } from '../public/overview-pdf.mjs';

test('marking labels are configurable while legacy songs retain their colors', () => {
  const plan = structuredClone(demo);
  plan.markingLabels = { red: 'Lead Vocal', blue: 'Gast' };
  plan.songs[1] = { id: plan.songs[1].id, title: 'Gastlied', marking: 'blue' };
  assert.equal(readPlan(plan), plan);
  assert.equal(markingId(plan.songs[0]), 'red');
  assert.equal(markingId(plan.songs[1]), 'blue');
  assert.equal(markings(plan).find(marking => marking.id === 'red').label, 'Lead Vocal');
  assert.equal(markings(plan).length, 8);
  assert.throws(() => readPlan({ ...plan, markingLabels: { unknown: 'Test' } }), /Invalid marking labels/);
});

test('optional GEMA pairs survive plan serialization and the set total counts repeated and legacy entries', () => {
  const plan = structuredClone(demo);
  const [medley, legacy] = plan.songs;
  medley.durationMinutes = 5.25;
  medley.gemaEntries = [{ title: 'First track', artist: 'First artist' }, { title: 'Second track', artist: 'Second artist' }];
  const stored = readPlan(JSON.parse(JSON.stringify(plan)));
  assert.deepEqual(stored.songs[0].gemaEntries, medley.gemaEntries);
  assert.equal(stored.songs[0].title, medley.title);
  const set = { entries: [medley.id, legacy.id, medley.id].map(songId => ({ songId })) };
  assert.equal(setDurationLabel(set, new Map(plan.songs.map(song => [song.id, song]))), 'Dauer: 14,5 Min.');
  assert.throws(() => readPlan({ ...plan, songs: [{ ...medley, durationMinutes: -1 }, ...plan.songs.slice(1)] }), /Invalid song/);
});

test('the overview PDF places the duration below the display name and omits GEMA metadata', async () => {
  const song = { id: 'song', title: '90er Medley', vocal: 'singer', durationMinutes: 5.5,
    gemaEntries: [{ title: 'Individual track', artist: 'The Artist' }] };
  const printed = [];
  const font = {
    getCharacterSet: () => Array.from({ length: 256 }, (_, index) => index),
    widthOfTextAtSize: text => text.length * 5,
  };
  const pdfLib = {
    PDFDocument: { create: async () => ({
      embedFont: async () => font,
      addPage: () => ({ drawRectangle() {}, drawText: (text, options) => printed.push({ text, ...options }) }),
      save: () => new Uint8Array(),
    }) }, StandardFonts: {}, rgb() {},
  };
  await makeOverviewPdf(pdfLib, { songs: [song, { id: 'outside', title: 'Other song', marking: 'orange' }],
    sets: [{ title: 'Block A', entries: [{ songId: song.id }] }] }, 'Schützenfest');
  assert.deepEqual(printed.map(row => row.text), ['Törn On! / Schützenfest', 'Sängerin', 'Block A', '1. 90er Medley', 'Dauer: 5,5 Min.']);
  assert.equal(printed[0].y, printed[1].y);
  assert.ok(printed[1].x > printed[0].x + font.widthOfTextAtSize(printed[0].text, printed[0].size));
});

test('deleting a set removes all collection references and preserves repertoire songs', () => {
  const setId = demo.sets[0].id;
  const plan = saveCollection(demo, { id: 'event', title: 'Event', setIds: [setId, demo.sets[1].id] });
  const deleted = removeSet(plan, setId);
  assert.deepEqual(deleted.sets, demo.sets.slice(1));
  assert.deepEqual(collectionSets(deleted, 'event'), [demo.sets[1]]);
  assert.equal(deleted.songs, demo.songs);
  assert.equal(readPlan(deleted), deleted);
});

test('new sets take the next output position globally and in the active collection', () => {
  const plan = saveCollection(demo, { id: 'event', title: 'Event', setIds: [demo.sets[1].id] });
  const set = { id: 'new-set', title: 'New Set', entries: [] };
  const updated = addSet(plan, set, 'event');
  assert.deepEqual(updated.sets, [...demo.sets, set]);
  assert.deepEqual(collectionSets(updated, 'event'), [demo.sets[1], set]);
});

test('a shared set can hold a different position in every collection', () => {
  const setId = demo.sets[2].id;
  const plan = saveCollection(saveCollection(demo, {
    id: 'festival', title: 'Festival', setIds: [demo.sets[0].id, setId],
  }), { id: 'carnival', title: 'Carnival', setIds: [demo.sets[1].id, setId] });
  const updated = setOverviewPosition(plan, setId, 1, 'carnival');
  for (const [collectionId, index] of [[undefined, 2], ['festival', 1], ['carnival', 0]]) {
    assert.equal(collectionSets(updated, collectionId)[index].id, setId);
  }
});

test('overview positions move a set and flow down each column before moving right', () => {
  const plan = { ...demo, sets: Array.from({ length: 6 }, (_, index) => ({ id: String(index + 1) })) };
  const changed = setOverviewPosition(plan, '6', 2);
  assert.deepEqual(overviewColumns(changed.sets).map(column => column.map(set => set.id)), [
    ['1', '6', '2'], ['3', '4', '5'],
  ]);
  assert.equal(plan.sets[5].id, '6');
  assert.equal(setOverviewPosition(plan, '6', 7), plan);
});

test('moving an entry between sets preserves its identity and leaves the original plan intact', () => {
  const [source, target] = demo.sets;
  const entry = source.entries[0];
  const moved = placeSong(demo, {
    sourceSetId: source.id,
    entryId: entry.id,
    targetSetId: target.id,
    beforeId: target.entries[0].id,
  });
  assert.equal(moved.sets[1].entries[0], entry);
  assert.equal(moved.sets[0].entries.length, source.entries.length - 1);
  assert.equal(source.entries[0], entry);
  assert.equal(readPlan(moved), moved);
});

test('adding a repertoire song twice creates independent set entries', () => {
  const [set] = demo.sets;
  const add = { songId: '1', targetSetId: set.id };
  const first = placeSong(demo, { ...add, newId: 'repeat-one' });
  const second = placeSong(first, { ...add, newId: 'repeat-two' });
  assert.deepEqual(second.sets[0].entries.slice(-2).map(entry => entry.id), ['repeat-one', 'repeat-two']);
});

test('sheet selection follows plan order and prefers the requested role before Default', () => {
  const [first, second] = demo.sets;
  const sheets = new Map([
    [JSON.stringify([demo.id, '1', 'Guitar']), 'guitar'],
    [JSON.stringify([demo.id, '1', 'Default']), 'unused default'],
    [JSON.stringify([demo.id, '2', 'Default']), 'default'],
    [JSON.stringify(['another-plan', '3', 'Guitar']), 'unrelated sheet'],
  ]);
  const selection = exportRows(demo, new Set([second.id, first.id]), 'Guitar', sheets);
  assert.deepEqual(selection.map(set => set.title), [first.title, second.title]);
  assert.deepEqual(selection[0].rows.map(row => row.source), ['Guitar', 'Default', null]);
});

test('import rejects broken entry references', () => {
  const invalid = structuredClone(demo);
  invalid.sets[0].entries[0].songId = 'unknown';
  assert.throws(() => readPlan(invalid), /Invalid set entry/);
});

test('import accepts optional song comments and rejects invalid comment values', () => {
  const plan = structuredClone(demo);
  plan.songs[0].comment = 'Nach dem Refrain abbrechen';
  assert.equal(readPlan(plan).songs[0].comment, 'Nach dem Refrain abbrechen');
  assert.equal(readPlan(plan).songs[1].comment, undefined);
  plan.songs[0].comment = 42;
  assert.throws(() => readPlan(plan), /Invalid song/);
});

test('collections share sets but maintain individual membership and order', () => {
  const [first, second, third] = demo.sets;
  const carnival = { id: 'carnival', title: 'Karnevalsparty', setIds: [first.id, second.id] };
  const plan = saveCollection(demo, carnival);
  const reordered = setOverviewPosition(plan, second.id, 1, carnival.id);
  const edited = saveCollection(reordered, { ...carnival, setIds: [first.id, second.id, third.id] });
  assert.deepEqual(collectionSets(edited, carnival.id), [second, first, third]);
  assert.equal(edited.sets, demo.sets);
  assert.equal(readPlan(edited), edited);
  assert.throws(() => readPlan({ ...edited, collections: [{ ...carnival, setIds: ['missing'] }] }), /Invalid collection/);
});

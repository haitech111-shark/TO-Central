const songs = [
  ['1', 'Neonlichter', 'singer'], ['2', 'Bis zum Morgen', 'other'],
  ['3', 'Stadt aus Gold', 'singer'], ['4', 'Auf dem Heimweg', 'other'],
  ['5', 'Immer weiter', 'singer'], ['6', 'Letzter Tanz', 'other'],
  ['7', 'Ein neuer Tag', 'singer'], ['8', 'Alles dreht sich', 'other'],
];

export const demo = {
  version: 1,
  id: 'to-central-demo',
  songs: songs.map(([id, title, vocal]) => ({ id, title, vocal })),
  sets: [
    ['Eröffnungstanz', ['1', '2', '3']],
    ['Party', ['4', '5', '8']],
    ['Zugaben', ['6', '7']],
  ].map(([title, ids], index) => ({
    id: 'set-' + index,
    title,
    entries: ids.map(songId => ({ id: 'entry-' + songId, songId })),
  })),
};

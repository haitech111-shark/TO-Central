import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../firestore.rules', import.meta.url);
const source = await readFile(file, 'utf8');
const begin = '    // BEGIN GENERATED SANDBOX RULES';
const end = '    // END GENERATED SANDBOX RULES';
const start = source.indexOf(begin);
const finish = source.indexOf(end, start);
if (start < 0 || finish < 0) throw new Error('Missing sandbox rule boundaries.');

const blocks = source.slice(0, start).split(/(?=^    (?:match|function) )/m);
const headings = [
  'match /plannerPresence/', 'match /plannerState/', 'function currentEditor(',
  'match /gigSettings/pollParticipants', 'match /gigSettings/contractFolders', 'match /gigDeletion/', 'match /gigPolls/', 'match /gigs/',
  'match /gigPlanning/', 'match /plans/band', 'match /rehearsalPolls/', 'match /finance/',
];
const copies = headings.map(heading => {
  const block = blocks.find(value => value.startsWith('    ' + heading));
  if (!block) throw new Error(`Missing production rules for ${heading}.`);
  return block.trimEnd()
    .replace(/\/documents\/(?=plannerState\/|gigSettings\/|gigDeletion\/|gigPolls\/|gigs\/|gigPlanning\/)/g, '/documents/sandboxData/$(generation)/')
    .replace(/\bcurrentEditor\(/g, 'sandboxEditor(')
    .replace(/(allow [\w, ]+: if )([^;]+);/g, '$1sandboxActive() && ($2);')
    .replace(/^(?=\S| +\S)/gm, '  ');
});

const generated = `${begin}
    // Run node scripts/sync-sandbox-rules.mjs after changing the production data rules.
    function sandboxPointer() {
      return /databases/$(database)/documents/sandboxSettings/current;
    }

    match /sandboxSettings/current {
      allow get: if bandMember();
      allow create, update: if membershipAdmin()
        && request.resource.data.keys().hasOnly(['generation', 'copiedAt'])
        && request.resource.data.generation is string && request.resource.data.generation.size() == 36
        && request.resource.data.copiedAt == request.time
        && get(/databases/$(database)/documents/sandboxData/$(request.resource.data.generation)).data.owner == request.auth.uid;
    }

    match /sandboxData/{generation} {
      function sandboxActive() {
        return exists(sandboxPointer()) && get(sandboxPointer()).data.generation == generation;
      }

      allow create: if membershipAdmin() && generation.size() == 36
        && request.resource.data.keys().hasOnly(['owner', 'createdAt'])
        && request.resource.data.owner == request.auth.uid && request.resource.data.createdAt == request.time;

      match /{collection}/{record}/{rest=**} {
        allow create, update: if !sandboxActive() && membershipAdmin()
          && get(/databases/$(database)/documents/sandboxData/$(generation)).data.owner == request.auth.uid;
      }

${copies.join('\n\n')}
    }
${end}`;

const updated = source.slice(0, start) + generated + source.slice(finish + end.length);
if (process.argv.includes('--check')) {
  if (updated !== source) throw new Error('Sandbox rules are out of date. Run node scripts/sync-sandbox-rules.mjs.');
} else if (updated !== source) await writeFile(file, updated, 'utf8');

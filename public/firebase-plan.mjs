import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import {
  collection, deleteDoc, deleteField, doc, getDocFromServer, getDocsFromServer, getFirestore, onSnapshot,
  query, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { readPlan } from './planner.mjs';
import { bookingKind, financeCategoryBranch, mergeBookings, sandboxBooking, validBookingSplit,
  validFinanceBalance, validFinanceCategory } from './finances.mjs';
import { needsCalendarSync } from './gig-calendar.mjs';
import { calendarEventsScope } from './google-calendar.mjs';
import { changeGigChecklist, preparePlanning, statusHistory } from './gigs.mjs';
import { changeGigContract, sandboxContractFolder, validContractFolders } from './gig-contracts.mjs';
import { changePoll, createPoll, pollSlot, sameGigDates } from './gig-poll.mjs';
import { sandboxGig, sandboxHistory, sandboxPlanning, sandboxPoll, sandboxReason } from './sandbox.mjs';
import { backupTimestampFields, createProductionBackup, readProductionBackup } from './production-backup.mjs';
import { prepareRehearsalPoll } from './rehearsal-polls.mjs';

function packBackupDocument(source) {
  const { calendarSync, historyVersion, ...data } = source;
  for (const field of backupTimestampFields) {
    if (data[field] instanceof Timestamp) data[field] = data[field].toMillis();
  }
  return data;
}

function compareBackupDocument(data) {
  return JSON.stringify(data, (_key, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
}

export async function connectPlan({ sandbox = false } = {}) {
  const response = await fetch('/__/firebase/init.json');
  if (!response.ok) throw new Error('Firebase configuration unavailable.');
  const config = await response.json();
  if (config.projectId !== 'to-zentrale' || !config.apiKey) throw new Error('Unexpected Firebase configuration.');
  const app = initializeApp({
    ...config,
    appId: config.appId ?? '1:188456451809:web:a70a7b5acbab849fc5c1a0',
  });
  const auth = getAuth(app);
  const database = getFirestore(app);
  let sandboxGeneration;
  const sandboxPointer = doc(database, 'sandboxSettings', 'current');
  function dataPath(segments) {
    if (!sandbox) return segments;
    if (!sandboxGeneration) throw new Error('No sandbox snapshot is active.');
    return ['sandboxData', sandboxGeneration, ...segments];
  }
  const dataDoc = (...segments) => doc(database, ...dataPath(segments));
  const dataCollection = (...segments) => collection(database, ...dataPath(segments));
  const planReference = () => dataDoc('plans', 'band');
  const editorReference = () => dataDoc('plannerState', 'editor');
  const presence = () => dataCollection('plannerPresence');
  const finances = () => dataCollection('finance');
  function calendarRef() {
    if (sandbox) throw new Error('Google Calendar is unavailable in the sandbox.');
    return doc(database, 'gigSettings', 'calendars');
  }
  function productionOnly() {
    if (sandbox) throw new Error('Production settings cannot be edited in the sandbox.');
  }
  const accessReference = doc(database, 'appSettings', 'areaAccess');
  const pollSettings = () => dataDoc('gigSettings', 'pollParticipants');
  const contractSettings = () => dataDoc('gigSettings', 'contractFolders');
  const leaseMs = 90000;
  const fresh = record => record?.updatedAt?.toMillis() > Date.now() - leaseMs;
  const historyEntry = data => ({ ...data, author: auth.currentUser.uid,
    authorName: (auth.currentUser.displayName ?? 'Bandmitglied').slice(0, 120), createdAt: serverTimestamp() });
  const planningRef = id => dataDoc('gigPlanning', id);
  const restoreRef = (id, version) => doc(planningRef(id), 'restores', version);
  const historyRef = (id, version) => version
    ? collection(restoreRef(id, version), 'history') : collection(planningRef(id), 'history');
  const historyRecords = snapshot => snapshot.docs.map(record => {
    const data = record.data();
    return { ...data, id: record.id, createdAt: data.createdAt.toMillis() };
  });

  async function exportGig(initial) {
    const id = initial.id;
    const gigRef = dataDoc('gigs', id);
    let gig = initial;
    for (let attempt = 0; attempt < 2; attempt++) {
      const details = (await getDocFromServer(planningRef(id))).data() ?? {};
      const history = historyRecords(await getDocsFromServer(historyRef(id, gig.historyVersion)));
      const [current, currentDetails] = await Promise.all([getDocFromServer(gigRef), getDocFromServer(planningRef(id))]);
      if (gig.revision === current.data()?.revision && details.revision === currentDetails.data()?.revision) return { gig, details, history };
      gig = { ...current.data(), id };
    }
    throw new Error('Gig changed during backup.');
  }

  async function copyProductionToSandbox(report) {
    if (!sandbox) throw new Error('Switch to the sandbox before refreshing its data.');
    const owner = auth.currentUser.uid;
    const baseline = (await getDocFromServer(sandboxPointer)).data()?.generation;
    const generation = crypto.randomUUID();
    const target = doc(database, 'sandboxData', generation);
    await setDoc(target, { owner, createdAt: serverTimestamp() });
    let batch = writeBatch(database);
    let queued = 0;
    async function flush() {
      if (!queued) return;
      if (auth.currentUser?.uid !== owner) throw new Error('The active user changed during the copy.');
      await batch.commit();
      batch = writeBatch(database);
      queued = 0;
    }
    async function stage(segments, data) {
      batch.set(doc(target, ...segments), data);
      queued++;
      if (queued >= 80) await flush();
    }
    const [setlist, gigs, settings, rehearsals, contractFolders] = await Promise.all([
      getDocFromServer(doc(database, 'plans', 'band')),
      getDocsFromServer(collection(database, 'gigs')),
      getDocFromServer(doc(database, 'gigSettings', 'pollParticipants')),
      getDocsFromServer(collection(database, 'rehearsalPolls')),
      getDocFromServer(doc(database, 'gigSettings', 'contractFolders')),
    ]);
    if (setlist.exists()) await stage(['plans', 'band'], setlist.data());
    const exampleDate = new Date().toISOString().slice(0, 10);
    await stage(['finance', exampleDate.slice(0, 7)], { entries: {
      exampleIncome: { ...sandboxBooking({ date: exampleDate, cents: 1, category: '' }),
        comment: 'Beispiel: Eintrittsbändchen',
        parts: [{ cents: 30000, category: 'exampleFees' }, { cents: 15000, category: '' }] },
      exampleExpense: sandboxBooking({ date: exampleDate, cents: -1, category: '' }),
    } });
    await stage(['finance', 'categories'], { entries: { exampleFees: { name: 'Beispiel-Gage', kind: 'income', parent: '' } } });
    await stage(['finance', 'balance'], { entries: { date: exampleDate, cents: 245000 } });
    if (settings.exists()) await stage(['gigSettings', 'pollParticipants'], settings.data());
    if (contractFolders.exists()) await stage(['gigSettings', 'contractFolders'], Object.fromEntries(
      Object.keys(contractFolders.data()).map(field => [field, sandboxContractFolder(field)]),
    ));
    for (const rehearsal of rehearsals.docs) await stage(['rehearsalPolls', rehearsal.id], rehearsal.data());
    for (const [index, record] of gigs.docs.entries()) {
      report(index, gigs.size);
      const { id } = record;
      const gig = record.data();
      const detailsReference = doc(database, 'gigPlanning', id);
      const historyReference = gig.historyVersion
        ? collection(detailsReference, 'restores', gig.historyVersion, 'history') : collection(detailsReference, 'history');
      const [details, history, poll] = await Promise.all([
        getDocFromServer(detailsReference), getDocsFromServer(historyReference), getDocFromServer(doc(database, 'gigPolls', id)),
      ]);
      await stage(['gigs', id], sandboxGig(gig, index));
      if (details.exists()) await stage(['gigPlanning', id], sandboxPlanning(details.data(), index));
      for (const event of history.docs) await stage(['gigPlanning', id, 'history', event.id], sandboxHistory(event.data()));
      if (poll.exists()) {
        await stage(['gigPolls', id], sandboxPoll(poll.data()));
        const reasons = await getDocsFromServer(collection(database, 'gigPolls', id, 'reasons'));
        for (const reason of reasons.docs) await stage(['gigPolls', id, 'reasons', reason.id], sandboxReason(reason.data()));
      }
    }
    await flush();
    await runTransaction(database, async transaction => {
      const current = (await transaction.get(sandboxPointer)).data()?.generation;
      if (current !== baseline) throw new Error('The sandbox was refreshed by another administrator.');
      if (auth.currentUser?.uid !== owner) throw new Error('The active user changed during the copy.');
      transaction.set(sandboxPointer, { generation, copiedAt: serverTimestamp() });
    });
    return gigs.size;
  }

  async function productionDocuments(forRestore = false) {
    productionOnly();
    const records = new Map();
    function include(snapshot, path = snapshot.ref.path) {
      if (!snapshot.exists()) return;
      records.set(path, packBackupDocument(snapshot.data()));
    }
    const [setlist, gigs, participants, calendars, rehearsals, contractFolders] = await Promise.all([
      getDocFromServer(planReference()), getDocsFromServer(dataCollection('gigs')),
      getDocFromServer(pollSettings()), getDocFromServer(calendarRef()),
      getDocsFromServer(dataCollection('rehearsalPolls')),
      getDocFromServer(contractSettings()),
    ]);
    for (const snapshot of [setlist, participants, calendars, contractFolders]) include(snapshot);
    for (const rehearsal of rehearsals.docs) include(rehearsal);
    for (const snapshot of (await getDocsFromServer(finances())).docs) include(snapshot);
    for (const gig of gigs.docs) {
      const { historyVersion, calendarSync } = gig.data();
      if (forRestore && fresh(calendarSync)) throw new Error('A calendar update is in progress.');
      include(gig);
      const [details, history, poll] = await Promise.all([
        getDocFromServer(planningRef(gig.id)), getDocsFromServer(historyRef(gig.id, forRestore ? undefined : historyVersion)),
        getDocFromServer(dataDoc('gigPolls', gig.id)),
      ]);
      include(details);
      include(poll);
      for (const event of history.docs) include(event, `gigPlanning/${gig.id}/history/${event.id}`);
      if (poll.exists()) {
        const reasons = await getDocsFromServer(dataCollection('gigPolls', gig.id, 'reasons'));
        for (const reason of reasons.docs) include(reason);
      }
    }
    return records;
  }

  async function authorizeDriveFiles() {
    productionOnly();
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    const result = await reauthenticateWithPopup(auth.currentUser, provider);
    const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
    if (!token) throw new Error('Drive authorization unavailable.');
    return { token, apiKey: config.apiKey, appId: config.messagingSenderId ?? '188456451809' };
  }

  return {
    observeUser: callback => onAuthStateChanged(auth, callback),
    watchGigPollList(callback, error) {
      return onSnapshot(dataCollection('gigPolls'), { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
          callback(snapshot.docs.map(record => ({ ...record.data(), id: record.id })));
        }
      }, error);
    },
    watchRehearsalPolls(organizer, callback, error) {
      const polls = dataCollection('rehearsalPolls');
      const email = auth.currentUser.email.toLowerCase();
      const source = organizer ? polls : query(polls, where('voters', 'array-contains', email));
      return onSnapshot(source, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
          callback(snapshot.docs.map(record => ({ ...record.data(), id: record.id })));
        }
      }, error);
    },
    createRehearsalPoll(input) {
      return runTransaction(database, async transaction => {
        const participants = (await transaction.get(pollSettings())).data()?.participants ?? {};
        const poll = prepareRehearsalPoll(input, participants);
        if (!poll) return false;
        transaction.set(doc(dataCollection('rehearsalPolls')), { ...poll, createdAt: serverTimestamp() });
        return true;
      });
    },
    async readRehearsalPoll(id) {
      const snapshot = await getDocFromServer(dataDoc('rehearsalPolls', id));
      return snapshot.exists() ? { ...snapshot.data(), id } : undefined;
    },
    renameRehearsalPoll(id, title, expectedTitle) {
      return runTransaction(database, async transaction => {
        const reference = dataDoc('rehearsalPolls', id);
        const poll = (await transaction.get(reference)).data();
        if (!poll || poll.title !== expectedTitle) return false;
        transaction.update(reference, { title, revision: poll.revision + 1 });
        return true;
      });
    },
    deleteRehearsalPoll: id => deleteDoc(dataDoc('rehearsalPolls', id)),
    saveRehearsalVote(id, dates, expected) {
      const email = auth.currentUser.email.toLowerCase();
      return runTransaction(database, async transaction => {
        const reference = dataDoc('rehearsalPolls', id);
        const poll = (await transaction.get(reference)).data();
        if (!poll || !poll.voters.includes(email) || dates.some(date => !poll.dates.includes(date))) return false;
        if (JSON.stringify(poll.votes[email]) !== JSON.stringify(expected)) return false;
        transaction.update(reference, { votes: { ...poll.votes, [email]: dates }, revision: poll.revision + 1 });
        return true;
      });
    },
    async authorizeDrive() {
      productionOnly();
      if (auth.currentUser?.email?.toLowerCase() !== 'toern.on.band@gmail.com') {
        throw new Error('Sign in to TO-Central with the band account.');
      }
      return authorizeDriveFiles();
    },
    authorizeContractDrive: authorizeDriveFiles,
    watchContractFolders(callback, error) {
      return onSnapshot(contractSettings(), { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) callback(snapshot.data() ?? {});
      }, error);
    },
    readContractFolders: async () => (await getDocFromServer(contractSettings())).data() ?? {},
    saveContractFolder(field, folder, expectedId) {
      return runTransaction(database, async transaction => {
        const reference = contractSettings();
        const current = (await transaction.get(reference)).data() ?? {};
        if (current[field]?.id !== expectedId) return false;
        const next = { ...current, [field]: folder };
        if (!validContractFolders(next)) throw new Error('Separate valid Drive folders are required.', { cause: 'contract-config' });
        transaction.set(reference, next);
        return true;
      });
    },
    async loadFinances() {
      const { docs } = await getDocsFromServer(finances());
      const categories = docs.find(record => record.id === 'categories')?.data().entries ?? {};
      const balance = docs.find(record => record.id === 'balance')?.data().entries;
      const rows = docs.filter(record => !['categories', 'balance'].includes(record.id)).flatMap(record =>
        Object.entries(record.data().entries).map(([id, row]) => ({
          ...row, month: record.id, id, category: Object.hasOwn(categories, row.category) ? row.category : '',
        })));
      return { categories, rows, balance };
    },
    async saveFinanceBalance(balance) {
      if (!validFinanceBalance(balance)) throw new Error('Invalid bank balance.');
      await setDoc(dataDoc('finance', 'balance'), { entries: balance });
    },
    async importFinances(rows) {
      const months = new Map();
      const occurrences = new Map();
      for (const { identity, ...row } of rows) {
        const occurrence = (occurrences.get(identity) ?? 0) + 1;
        occurrences.set(identity, occurrence);
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([identity, occurrence])));
        const key = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
        const month = row.date.slice(0, 7);
        if (!months.has(month)) months.set(month, {});
        months.get(month)[key] = sandbox ? sandboxBooking(row) : row;
      }
      let added = 0;
      for (const [month, incoming] of months) {
        const reference = dataDoc('finance', month);
        added += await runTransaction(database, async transaction => {
          const current = (await transaction.get(reference)).data()?.entries;
          const result = mergeBookings(current, incoming);
          if (new TextEncoder().encode(JSON.stringify(result.entries)).length > 700000) {
            throw new Error('Monthly booking storage limit exceeded.');
          }
          if (result.added) transaction.set(reference, { entries: result.entries });
          return result.added;
        });
      }
      return added;
    },
    async saveFinanceCategory(id, category, editing = false) {
      const reference = dataDoc('finance', 'categories');
      await runTransaction(database, async transaction => {
        const entries = (await transaction.get(reference)).data()?.entries ?? {};
        if (Object.hasOwn(entries, id) !== editing || !validFinanceCategory(entries, id, category)) {
          throw new Error('Invalid booking category.');
        }
        transaction.set(reference, { entries: { ...entries, [id]: category } });
      });
    },
    async deleteFinanceCategory(id, expectedBranch) {
      const reference = dataDoc('finance', 'categories');
      await runTransaction(database, async transaction => {
        const entries = (await transaction.get(reference)).data()?.entries ?? {};
        const branch = financeCategoryBranch(entries, id);
        if (branch.length !== expectedBranch.length || branch.some((key, index) => key !== expectedBranch[index])) {
          throw new Error('Booking category hierarchy changed.');
        }
        for (const key of branch) delete entries[key];
        transaction.set(reference, { entries });
      });
    },
    async assignFinanceCategories(rows, category, newCategory) {
      const months = new Map();
      for (const { month, id, category: previous } of rows) {
        if (!months.has(month)) months.set(month, []);
        months.get(month).push({ id, previous });
      }
      if (!months.size || months.size >= 500) throw new Error('Invalid booking selection.');
      const categoryReference = dataDoc('finance', 'categories');
      const references = [...months.keys()].map(month => dataDoc('finance', month));
      await runTransaction(database, async transaction => {
        const [categorySnapshot, ...snapshots] = await Promise.all(
          [categoryReference, ...references].map(reference => transaction.get(reference)));
        const categories = categorySnapshot.data()?.entries ?? {};
        if (newCategory && (Object.hasOwn(categories, category) || !validFinanceCategory(categories, category, newCategory))) {
          throw new Error('Invalid booking category assignment.');
        }
        const selected = newCategory ?? categories[category];
        for (const [index, [month, bookings]] of [...months].entries()) {
          const entries = snapshots[index].data()?.entries ?? {};
          for (const { id, previous } of bookings) {
            const row = entries[id];
            const current = row && Object.hasOwn(categories, row.category) ? row.category : '';
            if (!row || row.parts || current !== previous || (category && selected?.kind !== bookingKind(row.cents))) {
              throw new Error('The bookings or categories changed.');
            }
            entries[id] = { ...row, category };
          }
          transaction.set(references[index], { entries });
        }
        if (newCategory) transaction.set(categoryReference, { entries: { ...categories, [category]: newCategory } });
      });
    },
    async saveFinanceComment(booking, comment) {
      if (typeof comment !== 'string' || comment.length > 1000) throw new Error('Invalid booking comment.');
      const reference = dataDoc('finance', booking.month);
      await runTransaction(database, async transaction => {
        const entries = (await transaction.get(reference)).data()?.entries ?? {};
        const row = entries[booking.id];
        if (!row || (row.comment ?? '') !== (booking.comment ?? '')) throw new Error('Booking comment changed.');
        const next = { ...row };
        if (comment) next.comment = comment;
        else delete next.comment;
        const updated = { ...entries, [booking.id]: next };
        if (new TextEncoder().encode(JSON.stringify(updated)).length > 700000) {
          throw new Error('Monthly booking storage limit exceeded.');
        }
        transaction.set(reference, { entries: updated });
      });
    },
    async saveFinanceSplit(booking, parts) {
      const reference = dataDoc('finance', booking.month);
      await runTransaction(database, async transaction => {
        const [snapshot, categorySnapshot] = await Promise.all([
          transaction.get(reference), transaction.get(dataDoc('finance', 'categories')),
        ]);
        const entries = snapshot.data()?.entries ?? {};
        const row = entries[booking.id];
        const categories = categorySnapshot.data()?.entries ?? {};
        const currentCategory = row && Object.hasOwn(categories, row.category) ? row.category : '';
        if (!row || row.cents !== booking.cents || currentCategory !== booking.category
          || compareBackupDocument(row.parts) !== compareBackupDocument(booking.parts)) {
          throw new Error('Booking changed.');
        }
        if (parts && (!validBookingSplit(row.cents, parts) || parts.some(part =>
          part.category && categories[part.category]?.kind !== bookingKind(row.cents)))) {
          throw new Error('Invalid booking split.');
        }
        const next = { ...row };
        if (parts) next.parts = parts;
        else delete next.parts;
        const updated = { ...entries, [booking.id]: next };
        if (new TextEncoder().encode(JSON.stringify(updated)).length > 700000) {
          throw new Error('Monthly booking storage limit exceeded.');
        }
        transaction.set(reference, { entries: updated });
      });
    },
    async exportProduction() {
      const backup = createProductionBackup(await productionDocuments());
      return { ...backup, includesFinances: true };
    },
    async restoreProduction(backup) {
      const next = readProductionBackup(backup);
      const current = await productionDocuments(true);
      if (!next.has('finance/balance')) current.delete('finance/balance');
      if (!backup.includesFinances) {
        for (const path of current.keys()) if (path.startsWith('finance/')) current.delete(path);
      }
      if (!next.has('gigSettings/contractFolders')) current.delete('gigSettings/contractFolders');
      const paths = [...new Set([...current.keys(), ...next.keys()])];
      if (paths.length >= 500) throw new Error('This backup exceeds the atomic restore limit of 499 data documents.');
      await runTransaction(database, async transaction => {
        const references = paths.map(path => doc(database, path));
        const snapshots = await Promise.all(references.map(reference => transaction.get(reference)));
        for (const [index, path] of paths.entries()) {
          const previous = snapshots[index].data();
          if (fresh(previous?.calendarSync) || compareBackupDocument(previous && packBackupDocument(previous))
            !== compareBackupDocument(current.get(path))) throw new Error('Production data changed during restore.');
          if (!next.has(path)) {
            transaction.delete(references[index]);
            continue;
          }
          const restored = { ...next.get(path) };
          for (const field of backupTimestampFields) {
            if (restored[field] != null) restored[field] = Timestamp.fromMillis(restored[field]);
          }
          if (restored.revision !== undefined) restored.revision = Math.max(restored.revision, previous?.revision ?? 0) + 1;
          transaction.set(references[index], restored);
        }
        transaction.set(doc(database, 'backupOperations', 'productionRestore'), { restoredAt: serverTimestamp() });
      });
    },
    async initializeSandbox() {
      sandboxGeneration = (await getDocFromServer(sandboxPointer)).data()?.generation;
      return sandboxGeneration;
    },
    watchSandbox(callback, error) {
      return onSnapshot(sandboxPointer, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) callback(snapshot.data()?.generation);
      }, error);
    },
    copyProductionToSandbox,
    readAccessMatrix: async () => (await getDocFromServer(accessReference)).data(),
    saveAccessMatrix(matrix) {
      productionOnly();
      return setDoc(accessReference, matrix);
    },
    async readPollParticipants() { return (await getDocFromServer(pollSettings())).data()?.participants ?? {}; },
    savePollParticipants: participants => setDoc(pollSettings(), { participants }),
    watchGigPoll(id, receive, onError) {
      const handles = [];
      const listen = (reference, callback) => handles.push(onSnapshot(reference, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) callback(snapshot);
      }, onError));
      const reference = dataDoc('gigPolls', id);
      listen(reference, snapshot => receive('poll', snapshot.data() ?? null));
      listen(dataDoc('gigs', id), snapshot => receive('gig', snapshot.data() ?? null));
      return () => handles.forEach(cancel => cancel());
    },
    async readPollReason(id, poll, email, day) {
      const record = (await getDocFromServer(dataDoc('gigPolls', id, 'reasons', pollSlot(poll, email, day)))).data();
      return record && (!record.pollCreatedAt || record.pollCreatedAt.isEqual(poll.createdAt)) ? record.text : '';
    },
    async readPollReasons(id, poll) {
      const records = await getDocsFromServer(dataCollection('gigPolls', id, 'reasons'));
      return Object.fromEntries(records.docs.filter(record => !record.data().pollCreatedAt
        || record.data().pollCreatedAt.isEqual(poll.createdAt)).map(record => [record.id, record.data().text]));
    },
    savePollComment: (id, comment) => updateDoc(dataDoc('gigPolls', id), { comment }),
    createGigPoll: id => runTransaction(database, async transaction => {
      const reference = dataDoc('gigPolls', id);
      const [gigSnapshot, existing, config] = await Promise.all([
        transaction.get(dataDoc('gigs', id)), transaction.get(reference), transaction.get(pollSettings()),
      ]);
      const gig = gigSnapshot.data();
      const participants = config.data()?.participants ?? {};
      if (gig?.status !== 'inquiry') return 'closed';
      if (existing.exists() && sameGigDates(existing.data(), gig)) return 'exists';
      if (!Object.keys(participants).length) return 'no-participants';
      const revision = (existing.data()?.revision ?? 0) + 1;
      transaction.set(reference, { ...createPoll(gig, participants), revision, createdAt: serverTimestamp() });
      transaction.set(doc(historyRef(id, gig.historyVersion), `poll-open-${revision}`), historyEntry({
        type: 'details', text: existing.exists() ? 'Bandumfrage für das neue Datum gestartet' : 'Bandumfrage erstellt',
      }));
      return true;
    }),
    updateGigPoll: (id, email, action, value, reason = '', day) => runTransaction(database, async transaction => {
      const reference = dataDoc('gigPolls', id);
      const gigReference = dataDoc('gigs', id);
      const [pollSnapshot, gigSnapshot] = await Promise.all([transaction.get(reference), transaction.get(gigReference)]);
      const gig = gigSnapshot.data();
      const current = pollSnapshot.data();
      const updated = changePoll(current, email, action, value, day);
      if (!updated || gig?.status !== 'inquiry' || !sameGigDates(gig, current)) return 'closed';
      const complete = !updated.pending.length;
      if (complete && fresh(gig.calendarSync)) return 'calendar-busy';
      transaction.update(reference, { ...updated, completedAt: complete ? serverTimestamp() : null });
      if (action === 'vote') transaction.set(doc(reference, 'reasons', pollSlot(current, email, day)),
        { text: reason, pollCreatedAt: current.createdAt });
      if (complete) {
        const accepted = { status: 'accepted', revision: gig.revision + 1 };
        transaction.update(gigReference, { ...accepted, pollAcceptedDate: gig.date, pollAcceptedEndDate: gig.endDate || '' });
        transaction.set(doc(historyRef(id, gig.historyVersion), `status-${accepted.revision}`), historyEntry({
          type: 'status', previousStatus: 'inquiry', ...accepted, text: 'Umfrage erfolgreich',
        }));
      }
      return true;
    }),
    watchCalendarConfig: (callback, error) => onSnapshot(calendarRef(), { includeMetadataChanges: true }, snapshot => {
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) callback(snapshot.data());
    }, error),
    readCalendarConfig: async () => (await getDocFromServer(calendarRef())).data(),
    saveCalendarConfig: config => setDoc(calendarRef(), config),
    async authorizeCalendar() {
      if (sandbox) throw new Error('Google Calendar is unavailable in the sandbox.');
      const provider = new GoogleAuthProvider();
      provider.addScope(calendarEventsScope);
      const result = await reauthenticateWithPopup(auth.currentUser, provider);
      const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
      if (!token) throw new Error('Calendar authorization unavailable.');
      return token;
    },
    watchGigs: (callback, error) => onSnapshot(dataCollection('gigs'), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      callback(snapshot.docs.map(record => ({ ...record.data(), id: record.id })));
    }, error),
    async exportGigs() {
      const snapshot = await getDocsFromServer(dataCollection('gigs'));
      const result = [];
      for (const record of snapshot.docs) result.push(await exportGig({ ...record.data(), id: record.id }));
      return result;
    },
    async deleteGig(id, expectedRevision, clearCalendar) {
      const owner = auth.currentUser.uid;
      const token = crypto.randomUUID();
      const lockRef = dataDoc('gigDeletion', id);
      const gigRef = dataDoc('gigs', id);
      const started = Date.now();
      const current = await runTransaction(database, async transaction => {
        const [gigSnapshot, lockSnapshot] = await Promise.all([transaction.get(gigRef), transaction.get(lockRef)]);
        const gig = gigSnapshot.data();
        if (!gig) return 'missing';
        if (gig.revision !== expectedRevision) return 'changed';
        if (fresh(gig.calendarSync) || lockSnapshot.data()?.startedAt?.toMillis() > Date.now() - 120000) return 'busy';
        transaction.set(lockRef, { uid: owner, token, startedAt: serverTimestamp() });
        return gig;
      });
      if (typeof current === 'string') return current;

      let deleted = false;
      try {
        const details = planningRef(id);
        const poll = dataDoc('gigPolls', id);
        const [history, restores, reasons] = await Promise.all([
          getDocsFromServer(historyRef(id)), getDocsFromServer(collection(details, 'restores')),
          getDocsFromServer(collection(poll, 'reasons')),
        ]);
        const versions = new Set(restores.docs.map(record => record.id));
        if (current.historyVersion) versions.add(current.historyVersion);
        const olderHistory = await Promise.all([...versions].map(version => getDocsFromServer(historyRef(id, version))));
        const references = [gigRef, details, poll, lockRef,
          ...[history, restores, reasons, ...olderHistory].flatMap(snapshot => snapshot.docs.map(record => record.ref))];
        if (references.length > 500) return 'too-large';
        function checkLease() {
          if (auth.currentUser?.uid !== owner || Date.now() - started > 105000) throw new Error('Gig deletion lease expired.');
        }
        checkLease();
        if (!sandbox) await clearCalendar(current, (await getDocFromServer(calendarRef())).data(), checkLease);
        checkLease();
        await runTransaction(database, async transaction => {
          if ((await transaction.get(lockRef)).data()?.token !== token) throw new Error('Gig deletion lease lost.');
          for (const reference of references) transaction.delete(reference);
        });
        deleted = true;
        return 'deleted';
      } finally {
        if (!deleted && auth.currentUser?.uid === owner) {
          await runTransaction(database, async transaction => {
            if ((await transaction.get(lockRef)).data()?.token === token) transaction.delete(lockRef);
          }).catch(() => {});
        }
      }
    },
    async restoreGig(record) {
      const { id, ...gig } = record.gig;
      const version = crypto.randomUUID();
      const uid = auth.currentUser.uid;
      const reference = dataDoc('gigs', id);
      const initial = await getDocFromServer(reference);
      if (fresh(initial.data()?.calendarSync)) return 'calendar-busy';
      await setDoc(restoreRef(id, version), { owner: uid, createdAt: serverTimestamp() });
      const target = historyRef(id, version);
      for (let start = 0; start < record.history.length; start += 100) {
        const batch = writeBatch(database);
        for (const [offset, entry] of record.history.slice(start, start + 100).entries()) {
          batch.set(doc(target, `backup-${start + offset}`), { ...entry, createdAt: Timestamp.fromMillis(entry.createdAt) });
        }
        await batch.commit();
      }
      return runTransaction(database, async transaction => {
        const current = (await transaction.get(reference)).data();
        if (fresh(current?.calendarSync)) return 'calendar-busy';
        if (current?.revision !== initial.data()?.revision) return 'changed';
        const details = (await transaction.get(planningRef(id))).data();
        const restored = { ...gig, revision: (current?.revision ?? 0) + 1, historyVersion: version };
        if (current?.endDate && restored.endDate === undefined) restored.endDate = '';
        if (current?.playTimes && restored.playTimes === undefined) restored.playTimes = {};
        if (current) transaction.update(reference, restored);
        else transaction.set(reference, restored);
        transaction.set(planningRef(id), { ...record.details, revision: (details?.revision ?? 0) + 1 });
        return true;
      });
    },
    saveGig: (id, gig, expectedRevision) => runTransaction(database, async transaction => {
      const reference = dataDoc('gigs', id);
      const current = await transaction.get(reference);
      const data = current.data();
      if ((data?.revision ?? 0) !== expectedRevision) return false;
      if (fresh(data?.calendarSync)) return 'calendar-busy';
      if (data) transaction.update(reference, gig);
      else transaction.set(reference, gig);
      const event = statusHistory(gig, data);
      if (event) transaction.set(doc(historyRef(id, data?.historyVersion), `status-${gig.revision}`), historyEntry(event));
      return true;
    }),
    watchGigPlanning(id, version, onChange, onError) {
      let details, history;
      const publish = () => { if (details && history) onChange({ details, history }); };
      const unsubscribes = [
        onSnapshot(dataDoc('gigPlanning', id), { includeMetadataChanges: true }, snapshot => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          details = snapshot.data() ?? {};
          publish();
        }, onError),
        onSnapshot(historyRef(id, version), { includeMetadataChanges: true }, snapshot => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          history = historyRecords(snapshot);
          publish();
        }, onError),
      ];
      return () => unsubscribes.forEach(cancel => cancel());
    },
    saveGigPlanning: (id, details, expectedRevision, changes, eventId) => runTransaction(database, async transaction => {
      const reference = dataDoc('gigPlanning', id);
      const current = (await transaction.get(reference)).data();
      if ((current?.revision ?? 0) !== expectedRevision) return false;
      const gig = (await transaction.get(dataDoc('gigs', id))).data();
      transaction.set(reference, details);
      transaction.set(doc(historyRef(id, gig.historyVersion), eventId), historyEntry({ type: 'details', text: changes.join('\n') }));
      return true;
    }),
    saveGigChecklist: (id, task, done, eventId) => runTransaction(database, async transaction => {
      const reference = planningRef(id);
      const [gigSnapshot, detailsSnapshot] = await Promise.all([
        transaction.get(dataDoc('gigs', id)), transaction.get(reference),
      ]);
      const gig = gigSnapshot.data();
      const result = gig && changeGigChecklist(gig, detailsSnapshot.data() ?? {}, task, done);
      if (!result) return false;
      if (result.unchanged) return true;
      transaction.set(reference, result.details);
      transaction.set(doc(historyRef(id, gig.historyVersion), eventId), historyEntry({ type: 'task', text: result.text }));
      return true;
    }),
    updateGigContract: (id, field, link, remove, eventId, fileName) => runTransaction(database, async transaction => {
      const reference = planningRef(id);
      const [gigSnapshot, detailsSnapshot] = await Promise.all([
        transaction.get(dataDoc('gigs', id)), transaction.get(reference),
      ]);
      const gig = gigSnapshot.data();
      if (!gig) return false;
      const current = detailsSnapshot.data() ?? {};
      const change = changeGigContract(current, field, link, remove, fileName);
      if (!change) return true;
      if (detailsSnapshot.exists()) {
        transaction.update(reference, { [field]: change.value, contractFileNames: change.names, revision: current.revision + 1 });
      } else {
        const { details } = preparePlanning({ [field]: change.value, contractFileNames: change.names });
        transaction.set(reference, details);
      }
      transaction.set(doc(historyRef(id, gig.historyVersion), eventId), historyEntry({ type: 'details', text: change.text }));
      return true;
    }),
    addGigNote: (id, eventId, type, text) => runTransaction(database, async transaction => {
      const gig = (await transaction.get(dataDoc('gigs', id))).data();
      transaction.set(doc(historyRef(id, gig.historyVersion), eventId), historyEntry({ type, text }));
    }),
    editGigNote: (id, version, original, text) => runTransaction(database, async transaction => {
      const gig = (await transaction.get(dataDoc('gigs', id))).data();
      if (!gig || gig.historyVersion !== version) return false;
      const reference = doc(historyRef(id, version), original.id);
      const current = (await transaction.get(reference)).data();
      if (!current || !['note', 'dictated'].includes(current.type)
        || current.type !== original.type || current.text !== original.text) return false;
      transaction.update(reference, { text });
      return true;
    }),
    beginCalendarSync: (id, token) => runTransaction(database, async transaction => {
      if (sandbox) return;
      const reference = dataDoc('gigs', id);
      const gig = (await transaction.get(reference)).data();
      if (!gig || !needsCalendarSync(gig)) return;
      if (fresh(gig.calendarSync)) return 'busy';
      transaction.update(reference, {
        calendarSync: { token, uid: auth.currentUser.uid, updatedAt: serverTimestamp() },
        calendarSyncedRevision: gig.calendarSyncedRevision ?? 0,
      });
      return { ...gig, id };
    }),
    finishCalendarSync: (id, token, success) => runTransaction(database, async transaction => {
      if (sandbox) return false;
      const reference = dataDoc('gigs', id);
      const gig = (await transaction.get(reference)).data();
      if (gig?.calendarSync?.token !== token || gig.calendarSync.uid !== auth.currentUser?.uid) return false;
      transaction.update(reference, {
        calendarSync: deleteField(),
        ...(success ? { calendarSyncedRevision: gig.revision } : {}),
      });
      return true;
    }),
    signIn: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),
    async readMemberProfile(uid) {
      const state = (await getDocFromServer(doc(database, 'members', uid))).data();
      const email = auth.currentUser?.emailVerified && auth.currentUser.email?.toLowerCase();
      const membership = email ? (await getDocFromServer(doc(database, 'memberEmails', email))).data() : undefined;
      const uidAdmin = state?.enabled === true && state.admin === true;
      const admin = uidAdmin || (membership?.enabled === true && membership.role === 'admin');
      return { enabled: state?.enabled === true || membership?.enabled === true, admin, uidAdmin,
        organization: admin || (membership?.enabled === true && membership.role === 'organization'), alias: state?.alias ?? membership?.alias ?? '' };
    },
    async setOwnAlias(uid, alias) {
      productionOnly();
      const profile = doc(database, 'members', uid);
      if ((await getDocFromServer(profile)).exists()) return updateDoc(profile, { alias });
      return updateDoc(doc(database, 'memberEmails', auth.currentUser.email.toLowerCase()), { alias });
    },
    async listMembers() {
      const snapshot = await getDocsFromServer(collection(database, 'memberEmails'));
      return snapshot.docs.map(record => ({ email: record.id, ...record.data() }));
    },
    setMemberAccess(email, enabled, alias, role) {
      productionOnly();
      return setDoc(doc(database, 'memberEmails', email),
        { enabled, ...(alias === undefined ? {} : { alias }), ...(role === undefined ? {} : { role }) }, { merge: true });
    },
    setMemberRole(email, role) {
      productionOnly();
      return updateDoc(doc(database, 'memberEmails', email), { role });
    },
    setMemberAlias(email, alias) {
      productionOnly();
      return updateDoc(doc(database, 'memberEmails', email), { alias });
    },
    startPresence(account, onChange, onError) {
      const { uid } = account;
      const ownPresence = doc(presence(), uid);
      let ownAlias;
      let sharedAlias;
      const currentAlias = () => (ownAlias || sharedAlias || account.displayName?.trim() || 'Bandmitglied').slice(0, 60);
      let people;
      let editor;
      let editorLoaded = false;
      let stopped = false;
      let heartbeat;
      let claiming = false;

      async function claim(mode) {
        if (stopped || claiming) return false;
        claiming = true;
        try {
          return await runTransaction(database, async transaction => {
            const current = (await transaction.get(editorReference())).data();
            if (stopped || (mode === 'automatic' && fresh(current))
              || (mode === 'renew' && (!fresh(current) || current.uid !== uid))) return false;
            transaction.set(editorReference(), { uid, updatedAt: serverTimestamp() });
            return true;
          });
        } finally {
          claiming = false;
        }
      }

      function publish() {
        if (stopped || !people || !editorLoaded) return;
        const active = people.filter(fresh);
        const editorUid = fresh(editor) ? editor.uid : undefined;
        onChange(active, editorUid);
        if (!editorUid && active.length === 1 && active[0].uid === uid) {
          void claim('automatic').catch(onError);
        }
      }

      function pulse() {
        if (stopped || heartbeat) return;
        const alias = currentAlias();
        heartbeat = setDoc(ownPresence, { alias, updatedAt: serverTimestamp() })
          .then(() => !stopped && editor?.uid === uid && fresh(editor) && claim('renew'))
          .catch(onError)
          .finally(() => {
            heartbeat = undefined;
            if (alias !== currentAlias()) pulse();
          });
      }

      const unsubscribe = [
        onSnapshot(presence(), { includeMetadataChanges: true }, snapshot => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          people = snapshot.docs.map(record => ({ uid: record.id, ...record.data() }));
          publish();
        }, onError),
        onSnapshot(editorReference(), { includeMetadataChanges: true }, snapshot => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          editor = snapshot.data();
          editorLoaded = true;
          publish();
        }, onError),
        onSnapshot(doc(database, 'members', uid), snapshot => {
          const previousAlias = currentAlias();
          ownAlias = snapshot.data()?.alias?.trim();
          if (currentAlias() !== previousAlias) pulse();
        }, onError),
      ];
      if (account.emailVerified && account.email) {
        unsubscribe.push(onSnapshot(doc(database, 'memberEmails', account.email.toLowerCase()), snapshot => {
          const previousAlias = currentAlias();
          sharedAlias = snapshot.data()?.alias?.trim();
          if (currentAlias() !== previousAlias) pulse();
        }, onError));
      }
      const heartbeatTimer = setInterval(pulse, 25000);
      const freshnessTimer = setInterval(publish, 3000);
      pulse();

      function stop() {
        stopped = true;
        clearInterval(heartbeatTimer);
        clearInterval(freshnessTimer);
        unsubscribe.forEach(cancel => cancel());
      }

      return {
        stop,
        takeOver: () => claim('manual'),
        async leave() {
          stop();
          await Promise.race([
            Promise.allSettled([
              deleteDoc(ownPresence),
              runTransaction(database, async transaction => {
                if ((await transaction.get(editorReference())).data()?.uid === uid) {
                  transaction.delete(editorReference());
                }
              }),
            ]),
            new Promise(resolve => setTimeout(resolve, 750)),
          ]);
        },
      };
    },
    watch: (callback, error) => onSnapshot(planReference(), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      if (!snapshot.exists()) {
        callback(null, 0);
        return;
      }
      try {
        const { plan, revision } = snapshot.data();
        callback(readPlan(JSON.parse(plan)), revision);
      } catch (failure) {
        error(failure);
      }
    }, error),
    async save(plan, expectedRevision) {
      const serialized = JSON.stringify(readPlan(plan));
      if (serialized.length > 250000) throw new Error('Shared plan exceeds size limit.');
      return runTransaction(database, async transaction => {
        const editor = (await transaction.get(editorReference())).data();
        if (editor?.uid !== auth.currentUser?.uid || !fresh(editor)) return 'editor';
        const current = await transaction.get(planReference());
        const revision = current.exists() ? current.data().revision : 0;
        if (revision !== expectedRevision) return false;
        transaction.set(planReference(), { plan: serialized, revision: revision + 1 });
        return true;
      });
    },
  };
}

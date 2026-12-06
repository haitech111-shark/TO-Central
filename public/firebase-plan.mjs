import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import {
  collection, doc, getDocFromServer, getDocsFromServer, getFirestore, onSnapshot, runTransaction, setDoc,
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { readPlan } from './planner.mjs';

export async function connectPlan() {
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
  const reference = doc(database, 'plans', 'band');

  return {
    observeUser: callback => onAuthStateChanged(auth, callback),
    signIn: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),
    async canManageMembers(uid) {
      const state = (await getDocFromServer(doc(database, 'members', uid))).data();
      return state?.enabled === true && state.admin === true;
    },
    async listMembers() {
      const snapshot = await getDocsFromServer(collection(database, 'memberEmails'));
      return snapshot.docs.map(record => ({ email: record.id, enabled: record.data().enabled }));
    },
    setMemberAccess: (email, enabled) => setDoc(doc(database, 'memberEmails', email), { enabled }),
    watch: (callback, error) => onSnapshot(reference, { includeMetadataChanges: true }, snapshot => {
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
        const current = await transaction.get(reference);
        const revision = current.exists() ? current.data().revision : 0;
        if (revision !== expectedRevision) return false;
        transaction.set(reference, { plan: serialized, revision: revision + 1 });
        return true;
      });
    },
  };
}

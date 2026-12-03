import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const databaseId = import.meta.env.VITE_FIRESTORE_DATABASE_ID;
const db = databaseId
  ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, databaseId)
  : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });

export { app, auth, db, googleProvider };

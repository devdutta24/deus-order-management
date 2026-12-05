import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getFirestore, setDoc } from 'firebase/firestore';

function loadEnvFile(path) {
  const text = readFileSync(path, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const index = trimmed.indexOf('=');
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile('.env.production');

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID
};

const adminUid = process.env.DEUS_FIRST_ADMIN_UID;
const adminEmail = process.env.DEUS_FIRST_ADMIN_EMAIL;
const adminName = process.env.DEUS_FIRST_ADMIN_NAME || 'Admin';
const adminPassword = process.env.DEUS_FIRST_ADMIN_PASSWORD;

if (!adminUid || !adminEmail || !adminPassword) {
  console.error('Missing DEUS_FIRST_ADMIN_UID, DEUS_FIRST_ADMIN_EMAIL, or DEUS_FIRST_ADMIN_PASSWORD.');
  process.exit(1);
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
await setDoc(doc(db, 'users', adminUid), {
  uid: adminUid,
  email: adminEmail.toLowerCase(),
  displayName: adminName,
  role: 'Admin',
  active: true
});

console.log('First Admin document created/updated for ' + adminEmail + ' (' + adminUid + ').');

import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  enableIndexedDbPersistence,
  getFirestore
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'deus-local-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'deus-local-sandbox.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'deus-local-sandbox',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'deus-local-sandbox.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:deus-local-sandbox'
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

declare global {
  interface Window {
    __DEUS_FIREBASE_EMULATOR_CONNECTED__?: boolean;
  }
}

let emulatorConnected = false;

export function isFirebaseEmulatorMode() {
  return import.meta.env.VITE_USE_FIREBASE_EMULATORS !== 'false';
}

export function connectFirebaseSandbox() {
  if (emulatorConnected || (typeof window !== 'undefined' && window.__DEUS_FIREBASE_EMULATOR_CONNECTED__)) return;
  if (!isFirebaseEmulatorMode()) return;
  const emulatorHost = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
  try {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('already') && !message.includes('emulator')) throw error;
  }
  try {
    connectFirestoreEmulator(db, emulatorHost, 8080);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('already') && !message.includes('emulator')) throw error;
  }
  emulatorConnected = true;
  if (typeof window !== 'undefined') window.__DEUS_FIREBASE_EMULATOR_CONNECTED__ = true;
}

export async function enableOfflinePersistence() {
  try {
    await enableIndexedDbPersistence(db);
  } catch {
    // Multi-tab or unsupported-browser failures should not block the staff UI.
  }
}

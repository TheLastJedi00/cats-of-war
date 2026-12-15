import { cert, getApps, initializeApp, type App, type ServiceAccount } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getDatabase, type Database } from "firebase-admin/database";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

function parseServiceAccount(raw: string): ServiceAccount {
  const trimmed = raw.trim();
  const unwrapped =
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
      ? trimmed.slice(1, -1)
      : trimmed;
  return JSON.parse(unwrapped) as ServiceAccount;
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT ||
      process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
}

export function getFirebaseApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;

  const databaseURL = process.env.FIREBASE_DATABASE_URL;
  const rawAccount = process.env.FIREBASE_SERVICE_ACCOUNT;

  if (rawAccount) {
    const account = parseServiceAccount(rawAccount);
    return initializeApp({
      credential: cert(account),
      ...(databaseURL ? { databaseURL } : {}),
    });
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || "demo-cats-of-war";
  return initializeApp({
    projectId,
    ...(databaseURL ? { databaseURL } : {}),
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(getFirebaseApp());
}

export function getAdminRtdb(): Database {
  return getDatabase(getFirebaseApp());
}

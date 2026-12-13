import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, inMemoryPersistence, initializeAuth, type Auth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { EMULATOR_HOST, EMULATOR_PORTS, EMULATOR_PROJECT_ID } from "../../src/firebase.config";

const AUTH_URL = `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`;
let count = 0;

export interface EmulatorClient {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
  database: Database;
  close(): Promise<void>;
}

/** Um "jogador": app Firebase próprio, ligado aos emuladores. Cada chamada é uma sessão nova. */
export function emulatorClient(): EmulatorClient {
  const app = initializeApp(
    {
      apiKey: "demo-api-key",
      projectId: EMULATOR_PROJECT_ID,
      databaseURL: `http://${EMULATOR_HOST}:${EMULATOR_PORTS.database}?ns=${EMULATOR_PROJECT_ID}-default-rtdb`,
    },
    `cliente-${++count}`,
  );
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, AUTH_URL, { disableWarnings: true });
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, EMULATOR_HOST, EMULATOR_PORTS.firestore);
  const database = getDatabase(app);
  connectDatabaseEmulator(database, EMULATOR_HOST, EMULATOR_PORTS.database);
  return { app, auth, firestore, database, close: () => deleteApp(app) };
}

/** Apaga todas as contas do emulador de Auth. */
export async function clearAuthAccounts(): Promise<void> {
  await fetch(`${AUTH_URL}/emulator/v1/projects/${EMULATOR_PROJECT_ID}/accounts`, { method: "DELETE" });
}

export interface OobCode {
  email: string;
  oobCode: string;
  oobLink: string;
  requestType: string;
}

/** Códigos de e-mail (verificação etc.) que o emulador "enviou". */
export async function oobCodes(email?: string): Promise<OobCode[]> {
  const res = await fetch(`${AUTH_URL}/emulator/v1/projects/${EMULATOR_PROJECT_ID}/oobCodes`);
  const { oobCodes: codes } = (await res.json()) as { oobCodes: OobCode[] };
  return email ? codes.filter((c) => c.email === email) : codes;
}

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

const DB_URL = `http://${EMULATOR_HOST}:${EMULATOR_PORTS.database}`;

/** Apaga todo o Realtime Database do emulador. */
export async function clearDatabase(): Promise<void> {
  await fetch(`${DB_URL}/.json?ns=${EMULATOR_PROJECT_ID}-default-rtdb`, {
    method: "DELETE",
    headers: { Authorization: "Bearer owner" },
  });
}

/** Lê um caminho do Realtime Database ignorando as regras. */
export async function readAsAdmin<T = unknown>(path: string): Promise<T> {
  const res = await fetch(`${DB_URL}/${path}.json?ns=${EMULATOR_PROJECT_ID}-default-rtdb`, {
    headers: { Authorization: "Bearer owner" },
  });
  return (await res.json()) as T;
}

async function authCall(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${AUTH_URL}/identitytoolkit.googleapis.com/v1/${path}?key=demo-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${path}: ${JSON.stringify(json)}`);
  return json;
}

/** Cria uma conta já confirmada no emulador e devolve um cliente logado nela. */
export async function verifiedClient(name: string): Promise<EmulatorClient & { uid: string }> {
  const email = `${name.toLowerCase()}@cats.test`;
  const password = `${name}-senha-1`;
  const { localId } = (await authCall("accounts:signUp", { email, password })) as { localId: string };
  await authCall(`projects/${EMULATOR_PROJECT_ID}/accounts:update`, { localId, emailVerified: true, displayName: name });
  const client = emulatorClient();
  const { signInWithEmailAndPassword } = await import("firebase/auth");
  await signInWithEmailAndPassword(client.auth, email, password);
  return { ...client, uid: localId };
}

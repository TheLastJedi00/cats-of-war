import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, inMemoryPersistence, initializeAuth, type Auth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { EMULATOR_HOST, EMULATOR_PORTS, EMULATOR_PROJECT_ID } from "../../src/firebase.config";
import { DB_URL, TEST_DB_NS, TEST_PROJECT_ID, uniqueEmail } from "./test-project";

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
      projectId: TEST_PROJECT_ID,
      databaseURL: `${DB_URL}?ns=${TEST_DB_NS}`,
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

export interface OobCode {
  email: string;
  oobCode: string;
  oobLink: string;
  requestType: string;
}

/** Códigos de e-mail (verificação etc.) que o emulador "enviou". As contas ficam no projeto padrão do emulador. */
export async function oobCodes(email?: string): Promise<OobCode[]> {
  const res = await fetch(`${AUTH_URL}/emulator/v1/projects/${EMULATOR_PROJECT_ID}/oobCodes`);
  const { oobCodes: codes } = (await res.json()) as { oobCodes: OobCode[] };
  return email ? codes.filter((c) => c.email === email) : codes;
}

/** Apaga o Realtime Database do projeto de testes. */
export async function clearDatabase(): Promise<void> {
  await fetch(`${DB_URL}/.json?ns=${TEST_DB_NS}`, {
    method: "DELETE",
    headers: { Authorization: "Bearer owner" },
  });
}

/** Lê um caminho do Realtime Database ignorando as regras. */
export async function readAsAdmin<T = unknown>(path: string): Promise<T> {
  const res = await fetch(`${DB_URL}/${path}.json?ns=${TEST_DB_NS}`, {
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

/** Cria uma conta já confirmada (e-mail único) e devolve um cliente logado nela. */
export async function verifiedClient(name: string): Promise<EmulatorClient & { uid: string }> {
  const email = uniqueEmail(name);
  const password = `${name}-senha-1`;
  const { localId } = (await authCall("accounts:signUp", { email, password })) as { localId: string };
  await authCall(`projects/${EMULATOR_PROJECT_ID}/accounts:update`, { localId, emailVerified: true, displayName: name });
  const client = emulatorClient();
  const { signInWithEmailAndPassword } = await import("firebase/auth");
  await signInWithEmailAndPassword(client.auth, email, password);
  return { ...client, uid: localId };
}

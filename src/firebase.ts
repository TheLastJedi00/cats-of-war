import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { EMULATOR_HOST, EMULATOR_PORTS, resolveFirebaseConfig } from "./firebase.config";

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
  database: Database;
  useEmulators: boolean;
  /** Sessão por aba (dev): a sessão fica no sessionStorage. */
  perTab: boolean;
}

function createFirebase(): FirebaseServices | null {
  const config = resolveFirebaseConfig({ ...import.meta.env, DEV: import.meta.env.DEV });
  if (!config) return null;

  const app = initializeApp(config.options);
  // Sessão por aba (dev): 3 abas = 3 jogadores. Senão, a sessão fica salva no navegador.
  const auth = initializeAuth(app, {
    persistence: config.perTab ? browserSessionPersistence : [indexedDBLocalPersistence, browserLocalPersistence],
    // Janela do Google (spec 026): sem ele, initializeAuth não abre popups.
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const firestore = getFirestore(app);
  const database = getDatabase(app);

  if (config.useEmulators) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
    connectFirestoreEmulator(firestore, EMULATOR_HOST, EMULATOR_PORTS.firestore);
    connectDatabaseEmulator(database, EMULATOR_HOST, EMULATOR_PORTS.database);
  }

  return { app, auth, firestore, database, useEmulators: config.useEmulators, perTab: config.perTab };
}

/** Serviços do Firebase, ou null se o app não estiver configurado. */
export const firebase = createFirebase();

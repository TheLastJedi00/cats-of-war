import type { FirebaseOptions } from "firebase/app";

/** Projeto usado nos emuladores: o prefixo "demo-" impede qualquer acesso ao projeto real. */
export const EMULATOR_PROJECT_ID = "demo-cats-of-war";

export const EMULATOR_PORTS = { auth: 9099, firestore: 8080, database: 9000 } as const;
export const EMULATOR_HOST = "127.0.0.1";

export interface FirebaseEnv {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_DATABASE_URL?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_USE_EMULATORS?: string;
  VITE_AUTH_PER_TAB?: string;
  DEV?: boolean;
}

export interface ResolvedFirebaseConfig {
  options: FirebaseOptions;
  useEmulators: boolean;
  /** true: cada aba guarda o próprio login (só em dev). */
  perTab: boolean;
}

/**
 * Monta a configuração do Firebase a partir das variáveis do Vite.
 * Emuladores e sessão por aba só valem em dev. Sem as variáveis obrigatórias, devolve null.
 */
export function resolveFirebaseConfig(env: FirebaseEnv): ResolvedFirebaseConfig | null {
  const dev = env.DEV === true;
  const useEmulators = dev && env.VITE_USE_EMULATORS === "true";
  const perTab = dev && env.VITE_AUTH_PER_TAB === "true";

  if (useEmulators) {
    return {
      useEmulators,
      perTab,
      options: {
        apiKey: env.VITE_FIREBASE_API_KEY || "demo-api-key",
        authDomain: `${EMULATOR_PROJECT_ID}.firebaseapp.com`,
        projectId: EMULATOR_PROJECT_ID,
        databaseURL: `http://${EMULATOR_HOST}:${EMULATOR_PORTS.database}?ns=${EMULATOR_PROJECT_ID}-default-rtdb`,
        appId: env.VITE_FIREBASE_APP_ID || "demo-app",
      },
    };
  }

  const { VITE_FIREBASE_API_KEY: apiKey, VITE_FIREBASE_PROJECT_ID: projectId } = env;
  const { VITE_FIREBASE_DATABASE_URL: databaseURL, VITE_FIREBASE_APP_ID: appId } = env;
  if (!apiKey || !projectId || !databaseURL || !appId) return null;

  return {
    useEmulators,
    perTab,
    options: {
      apiKey,
      projectId,
      databaseURL,
      appId,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    },
  };
}

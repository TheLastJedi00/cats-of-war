import { EMULATOR_HOST, EMULATOR_PORTS } from "../../src/firebase.config";

/**
 * Os testes usam um projeto próprio nos emuladores (Firestore e Realtime Database),
 * para não apagar os dados do `npm run emulators` de desenvolvimento.
 * O emulador de Auth não separa contas por projeto nas chamadas do SDK: por isso os testes
 * criam contas com e-mail único e nunca apagam todas.
 */
export const TEST_PROJECT_ID = "demo-cats-of-war-test";
export const TEST_DB_NS = `${TEST_PROJECT_ID}-default-rtdb`;
export const DB_URL = `http://${EMULATOR_HOST}:${EMULATOR_PORTS.database}`;
export const FIRESTORE_URL = `http://${EMULATOR_HOST}:${EMULATOR_PORTS.firestore}`;

let seq = 0;
/** E-mail que não se repete entre execuções dos testes. */
export function uniqueEmail(name: string): string {
  return `${name.toLowerCase()}.${Date.now().toString(36)}${(seq++).toString(36)}@cats.test`;
}

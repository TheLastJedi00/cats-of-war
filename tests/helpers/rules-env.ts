import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment, type TokenOptions } from "@firebase/rules-unit-testing";
import { EMULATOR_HOST, EMULATOR_PORTS } from "../../src/firebase.config";
import { TEST_PROJECT_ID } from "./test-project";

/** Ambiente de teste com as regras do repositório carregadas nos emuladores. */
export function createRulesEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: {
      host: EMULATOR_HOST,
      port: EMULATOR_PORTS.firestore,
      rules: readFileSync("firestore.rules", "utf8"),
    },
    database: {
      host: EMULATOR_HOST,
      port: EMULATOR_PORTS.database,
      rules: readFileSync("database.rules.json", "utf8"),
    },
  });
}

/** Token de um usuário com e-mail confirmado (o padrão dos testes). */
export const verified = (email = "gato@cats.test"): TokenOptions => ({ email, email_verified: true });

/** Token de um usuário que ainda não confirmou o e-mail. */
export const unverified = (email = "novo@cats.test"): TokenOptions => ({ email, email_verified: false });

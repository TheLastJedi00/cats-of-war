import { afterAll, beforeAll, describe, it } from "vitest";
import { assertFails, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv, verified } from "../helpers/rules-env";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createRulesEnv();
});

afterAll(async () => {
  await env.cleanup();
});

describe("o que não tem regra fica fechado", () => {
  it("Firestore: coleção desconhecida", async () => {
    const db = env.authenticatedContext("alice", verified()).firestore();
    await assertFails(db.doc("segredos/x").get());
    await assertFails(db.doc("segredos/x").set({ a: 1 }));
  });

  it("Realtime Database: caminho desconhecido", async () => {
    const db = env.authenticatedContext("alice", verified()).database();
    await assertFails(db.ref("segredos").get());
    await assertFails(db.ref("segredos/x").set(1));
  });

  it("visitante sem login não lê nada", async () => {
    const ctx = env.unauthenticatedContext();
    await assertFails(ctx.firestore().doc("users/alice").get());
    await assertFails(ctx.database().ref("rooms").get());
  });
});

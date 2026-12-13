import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv, unverified } from "../helpers/rules-env";
import { createUpdate, dbAs, joinUpdate, pos, seedRoom } from "../helpers/rtdb-fixtures";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearDatabase();
  await seedRoom(env, { id: "r1", code: "KTZQ", players: { chico: "alice" } });
});
afterAll(async () => {
  await env.cleanup();
});

describe("e-mail não confirmado não joga online", () => {
  const db = () => dbAs(env, "novo", unverified("novo@cats.test"));

  it("não cria sala", async () => {
    await assertFails(db().ref().update(createUpdate("r2", "novo", "chico", "BRSX")));
  });

  it("não entra em sala", async () => {
    await assertFails(db().ref().update(joinUpdate("r1", "novo", "nezuko")));
  });

  it("não procura salas nem códigos", async () => {
    await assertFails(db().ref("rooms/r1").get());
    await assertFails(db().ref("codes/KTZQ").get());
    await assertFails(db().ref("rooms").orderByChild("lobby").equalTo("public:open").limitToFirst(20).get());
  });

  it("integrante que perdeu a confirmação não grava posição", async () => {
    await assertFails(dbAs(env, "alice", unverified("alice@cats.test")).ref("roomPos/r1/alice").set(pos()));
  });

  it("visitante sem login não lê nada", async () => {
    await assertFails(env.unauthenticatedContext().database().ref("rooms/r1").get());
  });
});

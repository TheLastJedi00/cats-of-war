import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv } from "../helpers/rules-env";
import { dbAs, pos, seedRoom } from "../helpers/rtdb-fixtures";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearDatabase();
  await seedRoom(env, { id: "r1", players: { chico: "alice", nezuko: "bob" } });
});
afterAll(async () => {
  await env.cleanup();
});

describe("integrantes (roomPlayers)", () => {
  it("integrantes leem a lista da sala; quem é de fora, não", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("roomPlayers/r1").get());
    await assertFails(dbAs(env, "carol").ref("roomPlayers/r1").get());
  });

  it("cada um altera só o próprio 'Pronto'", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("roomPlayers/r1/alice/ready").set(true));
    await assertFails(dbAs(env, "alice").ref("roomPlayers/r1/bob/ready").set(true));
  });

  it("não se coloca na lista sem ocupar uma vaga", async () => {
    await assertFails(
      dbAs(env, "carol").ref("roomPlayers/r1/carol").set({ name: "carol", character: "neskau", ready: false, joinedAt: 1 }),
    );
  });

  it("nome com 3 a 16 caracteres e ready booleano", async () => {
    await assertFails(dbAs(env, "alice").ref("roomPlayers/r1/alice/name").set("Al"));
    await assertFails(dbAs(env, "alice").ref("roomPlayers/r1/alice/ready").set("sim"));
  });

  it("não troca o gato para um que não ocupa", async () => {
    await assertFails(dbAs(env, "alice").ref("roomPlayers/r1/alice/character").set("neskau"));
  });
});

describe("posições (roomPos)", () => {
  it("cada integrante grava a própria posição", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("roomPos/r1/alice").set(pos()));
  });

  it("não grava a posição de outra pessoa", async () => {
    await assertFails(dbAs(env, "alice").ref("roomPos/r1/bob").set(pos()));
  });

  it("quem é de fora não grava nem lê posições", async () => {
    await assertFails(dbAs(env, "carol").ref("roomPos/r1/carol").set(pos()));
    await assertFails(dbAs(env, "carol").ref("roomPos/r1").get());
  });

  it("integrantes leem as posições da sala", async () => {
    await assertSucceeds(dbAs(env, "bob").ref("roomPos/r1").get());
  });

  it("valida números e animação", async () => {
    await assertFails(dbAs(env, "alice").ref("roomPos/r1/alice").set(pos({ anim: "dance" })));
    await assertFails(dbAs(env, "alice").ref("roomPos/r1/alice").set(pos({ x: "100" })));
    await assertFails(dbAs(env, "alice").ref("roomPos/r1/alice").set({ x: 1, y: 2 }));
    await assertSucceeds(dbAs(env, "alice").ref("roomPos/r1/alice").set(pos({ anim: "run_left", vx: -120, seq: 9 })));
  });
});

describe("resumo da sala e sala atual", () => {
  it("qualquer jogador logado lê o resumo de uma sala (vagas e estado)", async () => {
    await assertSucceeds(dbAs(env, "carol").ref("rooms/r1").get());
  });

  it("a busca rápida só lista salas públicas abertas, com limite", async () => {
    const db = dbAs(env, "carol");
    await assertSucceeds(db.ref("rooms").orderByChild("lobby").equalTo("public:open").limitToFirst(20).get());
    await assertFails(db.ref("rooms").get());
    await assertFails(db.ref("rooms").orderByChild("lobby").equalTo("private:open").limitToFirst(20).get());
    await assertFails(db.ref("rooms").orderByChild("lobby").equalTo("public:open").limitToFirst(500).get());
  });

  it("cada um lê e grava só a própria sala atual", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("userRoom/alice").get());
    await assertFails(dbAs(env, "alice").ref("userRoom/bob").get());
    await assertFails(dbAs(env, "carol").ref("userRoom/carol").set("r1"));
  });
});

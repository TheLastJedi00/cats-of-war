import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv } from "../helpers/rules-env";
import { TS, createUpdate, dbAs, joinUpdate, leaveUpdate, seedRoom } from "../helpers/rtdb-fixtures";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearDatabase();
});
afterAll(async () => {
  await env.cleanup();
});

describe("criar sala", () => {
  it("cria a sala já ocupando a vaga do próprio gato", async () => {
    await assertSucceeds(dbAs(env, "alice").ref().update(createUpdate("r1", "alice", "chico")));
  });

  it("não cria sala ocupando a vaga com outra pessoa", async () => {
    const u = createUpdate("r1", "alice", "chico");
    (u["rooms/r1"] as { slots: Record<string, string> }).slots = { chico: "bob" };
    await assertFails(dbAs(env, "alice").ref().update(u));
  });

  it("não cria sala com mais de uma vaga para si", async () => {
    const u = createUpdate("r1", "alice", "chico");
    (u["rooms/r1"] as { slots: Record<string, string> }).slots = { chico: "alice", nezuko: "alice" };
    await assertFails(dbAs(env, "alice").ref().update(u));
  });

  it("não sobrescreve uma sala que já existe", async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" } });
    await assertFails(dbAs(env, "bob").ref().update(createUpdate("r1", "bob", "nezuko", "QQQQ")));
  });

  it("sala nova começa aberta", async () => {
    const u = createUpdate("r1", "alice", "chico");
    Object.assign(u["rooms/r1"] as object, { status: "starting", lobby: "private:starting" });
    await assertFails(dbAs(env, "alice").ref().update(u));
  });
});

describe("ocupar vaga", () => {
  beforeEach(async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" } });
  });

  it("ocupa uma vaga vazia", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(joinUpdate("r1", "bob", "nezuko")));
  });

  it("não ocupa uma vaga ocupada", async () => {
    await assertFails(dbAs(env, "bob").ref().update(joinUpdate("r1", "bob", "chico")));
  });

  it("o gato do jogador precisa ser o da vaga", async () => {
    const u = joinUpdate("r1", "bob", "nezuko");
    (u["roomPlayers/r1/bob"] as { character: string }).character = "neskau";
    await assertFails(dbAs(env, "bob").ref().update(u));
  });

  it("não ocupa vaga em nome de outra pessoa", async () => {
    await assertFails(dbAs(env, "bob").ref().update(joinUpdate("r1", "carol", "nezuko")));
  });

  it("não segura duas vagas", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(joinUpdate("r1", "bob", "nezuko")));
    await assertFails(dbAs(env, "bob").ref("rooms/r1/slots/neskau").set("bob"));
  });

  it("só existem os 3 gatos do jogo", async () => {
    await assertFails(
      dbAs(env, "bob")
        .ref()
        .update({
          "rooms/r1/slots/garfield": "bob",
          "roomPlayers/r1/bob": { username: "bob", character: "garfield", ready: false, joinedAt: TS() },
          "userRoom/bob": "r1",
        }),
    );
  });

  it("não entra depois que a contagem começou", async () => {
    await seedRoom(env, { id: "r2", code: "WXYZ", status: "starting", startsAt: Date.now() + 3000, players: { chico: "alice" } });
    await assertFails(dbAs(env, "bob").ref().update(joinUpdate("r2", "bob", "nezuko")));
  });

  it("não entra em sala que não existe", async () => {
    await assertFails(dbAs(env, "bob").ref().update(joinUpdate("nao-existe", "bob", "nezuko")));
  });

  it("troca de gato numa escrita só", async () => {
    await assertSucceeds(
      dbAs(env, "alice")
        .ref()
        .update({
          "rooms/r1/slots/nezuko": "alice",
          "rooms/r1/slots/chico": null,
          "roomPlayers/r1/alice/character": "nezuko",
          "roomPlayers/r1/alice/ready": false,
        }),
    );
  });
});

describe("liberar vaga", () => {
  beforeEach(async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice", nezuko: "bob" } });
  });

  it("sai da sala liberando a própria vaga", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(leaveUpdate("r1", "bob", "nezuko")));
  });

  it("não libera a vaga de outra pessoa", async () => {
    await assertFails(dbAs(env, "bob").ref("rooms/r1/slots/chico").remove());
  });

  it("não tira outra pessoa da sala", async () => {
    await assertFails(dbAs(env, "bob").ref().update(leaveUpdate("r1", "alice", "chico")));
  });
});

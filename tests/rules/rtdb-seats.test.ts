// Spec 022: vagas da sala (seats) separadas dos gatos (slots). Entra-se na sala sem gato
// e o gato é travado depois, na seleção.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv } from "../helpers/rules-env";
import { createUpdate, dbAs, enterUpdate, leaveUpdate, pickUpdate, seedRoom } from "../helpers/rtdb-fixtures";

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

const start = (startsAt = Date.now() + 3000) => ({ status: "starting", lobby: "public:starting", startsAt });

describe("criar sala sem gato", () => {
  it("cria a sala só com a vaga 0", async () => {
    await assertSucceeds(dbAs(env, "alice").ref().update(createUpdate("r1", "alice", null)));
  });

  it("não cria sala com a vaga de outra pessoa", async () => {
    const u = createUpdate("r1", "alice", null);
    (u["rooms/r1"] as { seats: Record<string, string> }).seats = { 0: "bob" };
    await assertFails(dbAs(env, "alice").ref().update(u));
  });

  it("não cria sala com duas vagas para si", async () => {
    const u = createUpdate("r1", "alice", null);
    (u["rooms/r1"] as { seats: Record<string, string> }).seats = { 0: "alice", 1: "alice" };
    await assertFails(dbAs(env, "alice").ref().update(u));
  });
});

describe("entrar na sala (vaga)", () => {
  beforeEach(async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" } });
  });

  it("entra numa vaga livre sem gato", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(enterUpdate("r1", "bob", "1")));
  });

  it("não entra numa vaga ocupada", async () => {
    await assertFails(dbAs(env, "bob").ref().update(enterUpdate("r1", "bob", "0")));
  });

  it("só existem as vagas 0, 1 e 2", async () => {
    await assertFails(dbAs(env, "bob").ref().update(enterUpdate("r1", "bob", "3")));
  });

  it("a 4ª pessoa não entra", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(enterUpdate("r1", "bob", "1")));
    await assertSucceeds(dbAs(env, "carol").ref().update(enterUpdate("r1", "carol", "2")));
    for (const seat of ["0", "1", "2"]) await assertFails(dbAs(env, "dan").ref().update(enterUpdate("r1", "dan", seat)));
  });

  it("não segura duas vagas", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(enterUpdate("r1", "bob", "1")));
    await assertFails(dbAs(env, "bob").ref("rooms/r1/seats/2").set("bob"));
  });

  it("não entra na lista de integrantes sem vaga", async () => {
    await assertFails(dbAs(env, "bob").ref("roomPlayers/r1/bob").set({ username: "bob", ready: false, joinedAt: 1 }));
  });

  it("não pega vaga sem entrar na lista de integrantes", async () => {
    await assertFails(dbAs(env, "bob").ref("rooms/r1/seats/1").set("bob"));
  });

  it("não entra depois que a contagem começou", async () => {
    await seedRoom(env, { id: "r2", code: "WXYZ", status: "starting", startsAt: Date.now() + 3000, players: { chico: "alice" } });
    await assertFails(dbAs(env, "bob").ref().update(enterUpdate("r2", "bob", "1")));
  });

  it("não ocupa vaga em nome de outra pessoa", async () => {
    await assertFails(dbAs(env, "bob").ref().update(enterUpdate("r1", "carol", "1")));
  });
});

describe("travar o gato (seleção)", () => {
  beforeEach(async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" }, pickers: ["bob", "carol"] });
  });

  it("quem tem vaga trava um gato livre", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(pickUpdate("r1", "bob", "nezuko")));
  });

  it("não trava um gato já travado", async () => {
    await assertFails(dbAs(env, "bob").ref().update(pickUpdate("r1", "bob", "chico")));
  });

  it("dois confirmando o mesmo gato: só o primeiro leva", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(pickUpdate("r1", "bob", "neskau")));
    await assertFails(dbAs(env, "carol").ref().update(pickUpdate("r1", "carol", "neskau")));
  });

  it("quem não tem vaga não trava gato", async () => {
    await assertFails(
      dbAs(env, "dan")
        .ref()
        .update({
          "rooms/r1/slots/nezuko": "dan",
          "roomPlayers/r1/dan": { username: "dan", character: "nezuko", ready: false, joinedAt: 1 },
        }),
    );
  });

  it("quem escolhe aparece na lista sem gato", async () => {
    const snap = await assertSucceeds(dbAs(env, "alice").ref("roomPlayers/r1/bob").get());
    expect(snap.val().character).toBeUndefined();
  });
});

describe("contagem com alguém escolhendo", () => {
  it("não começa enquanto alguém está sem gato", async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice", nezuko: "bob" }, pickers: ["carol"], ready: true });
    await assertFails(dbAs(env, "alice").ref("rooms/r1").update(start()));
  });

  it("começa quando todos travaram e estão prontos", async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice", nezuko: "bob" }, ready: true });
    await assertSucceeds(dbAs(env, "alice").ref("rooms/r1").update(start()));
  });

  it("dois escolhendo não contam como 2 jogadores", async () => {
    await seedRoom(env, { id: "r1", players: {}, pickers: ["alice", "bob"], ready: true });
    await assertFails(dbAs(env, "alice").ref("rooms/r1").update(start()));
  });
});

describe("sair da sala", () => {
  beforeEach(async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" }, pickers: ["bob"] });
  });

  it("quem escolhe sai liberando a vaga", async () => {
    await assertSucceeds(dbAs(env, "bob").ref().update(leaveUpdate("r1", "bob", null, "1")));
  });

  it("não libera a vaga de outra pessoa", async () => {
    await assertFails(dbAs(env, "bob").ref("rooms/r1/seats/0").remove());
  });

  it("não apaga a sala com outra pessoa só na vaga (sem gato)", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.database().ref().update({ "rooms/r1/slots/chico": null, "roomPlayers/r1/alice/character": null });
    });
    await assertFails(dbAs(env, "alice").ref("rooms/r1").remove());
  });
});

describe("presença (presence)", () => {
  it("cada um grava a própria presença", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("presence/alice").set({ s: "online", at: { ".sv": "timestamp" } }));
    await assertFails(dbAs(env, "alice").ref("presence/bob").set({ s: "online", at: { ".sv": "timestamp" } }));
  });

  it("só os estados online, room e match", async () => {
    for (const s of ["online", "room", "match"]) {
      await assertSucceeds(dbAs(env, "alice").ref("presence/alice").set({ s, at: { ".sv": "timestamp" } }));
    }
    await assertFails(dbAs(env, "alice").ref("presence/alice").set({ s: "away", at: { ".sv": "timestamp" } }));
    await assertFails(dbAs(env, "alice").ref("presence/alice").set({ s: "online", at: { ".sv": "timestamp" }, room: "r1" }));
  });

  it("qualquer um lê a presença de uma pessoa; ninguém lista todas", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("presence/alice").set({ s: "room", at: { ".sv": "timestamp" } }));
    const snap = await assertSucceeds(dbAs(env, "bob").ref("presence/alice").get());
    expect(snap.val().s).toBe("room");
    await assertFails(dbAs(env, "bob").ref("presence").get());
  });

  it("apaga a própria presença (offline)", async () => {
    await assertSucceeds(dbAs(env, "alice").ref("presence/alice").set({ s: "online", at: { ".sv": "timestamp" } }));
    await assertSucceeds(dbAs(env, "alice").ref("presence/alice").remove());
  });
});

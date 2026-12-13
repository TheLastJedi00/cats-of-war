import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv } from "../helpers/rules-env";
import { createUpdate, dbAs, seedRoom } from "../helpers/rtdb-fixtures";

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

const FULL = { chico: "alice", nezuko: "bob", neskau: "carol" } as const;
const start = (startsAt = Date.now() + 3000) => ({ status: "starting", lobby: "public:starting", startsAt });

describe("códigos de sala", () => {
  it("4 letras de A a Z, sem I e O", async () => {
    for (const code of ["ABCI", "ABCO", "abcd", "ABC", "ABCDE", "AB1D"]) {
      await assertFails(dbAs(env, "alice").ref().update(createUpdate(`r-${code}`, "alice", "chico", code)));
    }
  });

  it("não reaproveita um código em uso", async () => {
    await seedRoom(env, { id: "r1", code: "KTZQ" });
    await assertFails(dbAs(env, "bob").ref().update(createUpdate("r2", "bob", "chico", "KTZQ")));
  });

  it("o código aponta para uma sala com esse mesmo código", async () => {
    const u = createUpdate("r1", "alice", "chico", "BRSX");
    u["codes/BRSX"] = "outra-sala";
    await assertFails(dbAs(env, "alice").ref().update(u));
  });

  it("qualquer jogador logado procura um código; ninguém lista todos", async () => {
    await seedRoom(env, { id: "r1", code: "KTZQ" });
    const snap = await assertSucceeds(dbAs(env, "dan").ref("codes/KTZQ").get());
    expect(snap.val()).toBe("r1");
    await assertFails(dbAs(env, "dan").ref("codes").get());
  });

  it("código e visibilidade não mudam depois de criados", async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" } });
    await assertFails(dbAs(env, "alice").ref("rooms/r1/code").set("WXYZ"));
    await assertFails(dbAs(env, "alice").ref("rooms/r1/visibility").set("private"));
  });
});

describe("estado da sala", () => {
  it("contagem começa com 3 vagas ocupadas e todos prontos", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true });
    await assertSucceeds(dbAs(env, "bob").ref("rooms/r1").update(start()));
  });

  it("contagem começa com apenas 2 vagas ocupadas e ambos prontos", async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice", nezuko: "bob" }, ready: true });
    await assertSucceeds(dbAs(env, "bob").ref("rooms/r1").update(start()));
  });

  it("não começa com alguém sem 'Pronto'", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.database().ref("roomPlayers/r1/carol/ready").set(false);
    });
    await assertFails(dbAs(env, "bob").ref("rooms/r1").update(start()));

    await seedRoom(env, { id: "r2", code: "WXYZ", players: { chico: "alice", nezuko: "bob" }, ready: true });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.database().ref("roomPlayers/r2/bob/ready").set(false);
    });
    await assertFails(dbAs(env, "alice").ref("rooms/r2").update(start()));
  });

  it("não começa com apenas 1 jogador", async () => {
    await seedRoom(env, { id: "r1", players: { chico: "alice" }, ready: true });
    await assertFails(dbAs(env, "alice").ref("rooms/r1").update(start()));
  });

  it("startsAt fica a ~3 s do horário do servidor", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true });
    await assertFails(dbAs(env, "bob").ref("rooms/r1").update(start(Date.now() + 60_000)));
    await assertFails(dbAs(env, "bob").ref("rooms/r1").update(start(Date.now() - 1000)));
  });

  it("quem é de fora não muda o estado", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true });
    await assertFails(dbAs(env, "dan").ref("rooms/r1").update(start()));
  });

  it("lobby acompanha visibilidade e estado", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true });
    await assertFails(dbAs(env, "bob").ref("rooms/r1").update({ ...start(), lobby: "public:open" }));
  });

  it("qualquer integrante cancela a contagem", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true, status: "starting", startsAt: Date.now() + 3000 });
    await assertSucceeds(
      dbAs(env, "carol").ref().update({
        "rooms/r1/status": "open",
        "rooms/r1/lobby": "public:open",
        "rooms/r1/startsAt": null,
        "roomPlayers/r1/carol/ready": false,
      }),
    );
  });

  it("a partida só começa depois do startsAt", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true, status: "starting", startsAt: Date.now() + 60_000 });
    await assertFails(dbAs(env, "alice").ref("rooms/r1").update({ status: "started", lobby: "public:started" }));

    await seedRoom(env, { id: "r2", code: "WXYZ", players: FULL, ready: true, status: "starting", startsAt: Date.now() - 100 });
    await assertSucceeds(dbAs(env, "alice").ref("rooms/r2").update({ status: "started", lobby: "public:started" }));
  });

  it("não pula de aberta para começada", async () => {
    await seedRoom(env, { id: "r1", players: FULL, ready: true });
    await assertFails(dbAs(env, "alice").ref("rooms/r1").update({ status: "started", lobby: "public:started" }));
  });
});

describe("apagar sala", () => {
  it("o último a sair apaga a sala e o código", async () => {
    await seedRoom(env, { id: "r1", code: "KTZQ", players: { chico: "alice" } });
    await assertSucceeds(
      dbAs(env, "alice").ref().update({
        "rooms/r1": null,
        "codes/KTZQ": null,
        "roomPlayers/r1/alice": null,
        "roomPos/r1/alice": null,
        "userRoom/alice": null,
      }),
    );
  });

  it("não apaga uma sala com outros jogadores", async () => {
    await seedRoom(env, { id: "r1", code: "KTZQ", players: { chico: "alice", nezuko: "bob" } });
    await assertFails(dbAs(env, "alice").ref().update({ "rooms/r1": null, "codes/KTZQ": null }));
  });

  it("qualquer jogador logado apaga uma sala vazia (quem caiu deixou para trás)", async () => {
    await seedRoom(env, { id: "r1", code: "KTZQ", players: {} });
    await assertSucceeds(dbAs(env, "dan").ref().update({ "rooms/r1": null, "codes/KTZQ": null }));
  });

  it("não apaga o código de uma sala que continua existindo", async () => {
    await seedRoom(env, { id: "r1", code: "KTZQ", players: { chico: "alice" } });
    await assertFails(dbAs(env, "alice").ref("codes/KTZQ").remove());
  });
});

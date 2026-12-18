import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { createRulesEnv } from "../helpers/rules-env";
import { dbAs, leaveUpdate, pos, seedRoom } from "../helpers/rtdb-fixtures";

/** Partida (spec 009): roomMatch/{roomId}. alice é a anfitriã; bob joga; carol é de fora. */
let env: RulesTestEnvironment;

const M = "roomMatch/r1";
const plan = { seed: 7, h1: "porta", h2: "janela|cozinha" };
const roach = (o: Record<string, unknown> = {}) => ({ x: 100, y: 200, l: 0, s: "wander", h: 60, f: 1, ...o });
const hit = (uid: string, o: Record<string, unknown> = {}) => ({ uid, type: "hit", cat: "chico", roach: "h0-porta-0", dmg: 25, t: 1, ...o });

async function seedHost(uid = "alice") {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.database().ref(`${M}/host`).set(uid);
  });
}

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearDatabase();
  await seedRoom(env, { id: "r1", status: "started", players: { chico: "alice", nezuko: "bob" } });
});
afterAll(async () => {
  await env.cleanup();
});

describe("partida: leitura e anfitrião", () => {
  it("integrantes leem a partida; quem é de fora, não", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(M).get());
    await assertFails(dbAs(env, "carol").ref(M).get());
  });

  it("integrante assume a vaga de anfitrião vazia, com o próprio uid", async () => {
    await assertFails(dbAs(env, "alice").ref(`${M}/host`).set("bob"));
    await assertFails(dbAs(env, "carol").ref(`${M}/host`).set("carol"));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/host`).set("alice"));
  });

  it("não toma o lugar de um anfitrião que ainda está na sala; toma o de quem saiu", async () => {
    await seedHost("alice");
    await assertFails(dbAs(env, "bob").ref(`${M}/host`).set("bob"));
    await assertSucceeds(dbAs(env, "alice").ref().update(leaveUpdate("r1", "alice", "chico")));
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/host`).set("bob"));
  });

  it("o anfitrião apaga a própria vaga (ao cair), mesmo já fora da sala", async () => {
    await seedHost("alice");
    await assertFails(dbAs(env, "bob").ref(`${M}/host`).remove());
    await assertSucceeds(dbAs(env, "alice").ref().update(leaveUpdate("r1", "alice", "chico")));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/host`).remove());
  });
});

describe("partida: o que só o anfitrião grava", () => {
  beforeEach(async () => {
    await seedHost("alice");
  });

  it("plano da noite: só o anfitrião, uma vez", async () => {
    await assertFails(dbAs(env, "bob").ref(`${M}/plan`).set(plan));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/plan`).set(plan));
    await assertFails(dbAs(env, "alice").ref(`${M}/plan`).set({ ...plan, seed: 8 }));
  });

  it("plano precisa de seed e das entradas", async () => {
    await assertFails(dbAs(env, "alice").ref(`${M}/plan`).set({ seed: 7 }));
    await assertFails(dbAs(env, "alice").ref(`${M}/plan`).set({ ...plan, h1: "telhado" }));
  });

  it("baratas, tempo, placar e fim: só o anfitrião", async () => {
    const write = (uid: string) =>
      dbAs(env, uid)
        .ref(M)
        .update({ t: 12.5, "roaches/h0-porta-0": roach(), score: { killed: 1, byCat: {} }, ended: true });
    await assertFails(write("bob"));
    await assertSucceeds(write("alice"));
  });

  it("barata com campos válidos: estado conhecido, altura 0 a 2 e faixa da investida opcional", async () => {
    const db = dbAs(env, "alice");
    await assertSucceeds(db.ref(`${M}/roaches/a`).set(roach({ s: "windup", ax: 1, ay: 2, bx: 3, by: 4 })));
    await assertSucceeds(db.ref(`${M}/roaches/a`).remove());
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ s: "voando" })));
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ l: 3 })));
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ x: "longe" })));
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ asas: true })));
  });
});

describe("partida: ações, ataques e bagunça", () => {
  beforeEach(async () => {
    await seedHost("alice");
  });

  it("integrante manda ação com o próprio uid; não em nome de outro; quem é de fora, não", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/actions/a1`).set(hit("bob")));
    await assertFails(dbAs(env, "bob").ref(`${M}/actions/a2`).set(hit("alice")));
    await assertFails(dbAs(env, "carol").ref(`${M}/actions/a3`).set(hit("carol")));
  });

  it("ação com tipo e gato válidos", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/actions/a1`).set(hit("bob", { type: "status", status: "taunt", secs: 3, dmg: null })));
    await assertFails(dbAs(env, "bob").ref(`${M}/actions/a2`).set(hit("bob", { type: "cura" })));
    await assertFails(dbAs(env, "bob").ref(`${M}/actions/a3`).set(hit("bob", { cat: "garfield" })));
  });

  it("ninguém altera uma ação; só o anfitrião apaga as já aplicadas", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/actions/a1`).set(hit("bob")));
    await assertFails(dbAs(env, "bob").ref(`${M}/actions/a1`).set(hit("bob", { dmg: 999 })));
    await assertFails(dbAs(env, "bob").ref(`${M}/actions/a1`).remove());
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/actions/a1`).remove());
  });

  it("ataques de barata: só o anfitrião manda; só o gato atingido apaga", async () => {
    const bite = { roach: "h0-porta-0", kind: "bite", base: 10, t: 1 };
    await assertFails(dbAs(env, "bob").ref(`${M}/bites/alice/b1`).set(bite));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/bites/bob/b1`).set(bite));
    await assertFails(dbAs(env, "alice").ref(`${M}/bites/bob/b2`).set({ ...bite, kind: "abraço" }));
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/bites/bob/b1`).remove());
  });

  it("bagunça: integrante publica com o próprio uid e não sobrescreve", async () => {
    const tip = { uid: "bob", k: "tip", id: "cadeira1", dir: 1, t: 2 };
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/mess/m1`).set(tip));
    await assertFails(dbAs(env, "bob").ref(`${M}/mess/m1`).set({ ...tip, dir: -1 }));
    await assertFails(dbAs(env, "bob").ref(`${M}/mess/m2`).set({ ...tip, uid: "alice" }));
    await assertFails(dbAs(env, "bob").ref(`${M}/mess/m3`).set({ ...tip, k: "incendio" }));
  });

  it("sons (sfx): integrante publica com o próprio uid, som válido e sem sobrescrever", async () => {
    const s = { uid: "bob", s: "atk_unhada_na_sombra", t: 3.5 };
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/sfx/s1`).set(s));
    await assertFails(dbAs(env, "bob").ref(`${M}/sfx/s1`).set({ ...s, s: "jump" }));
    await assertFails(dbAs(env, "bob").ref(`${M}/sfx/s2`).set({ ...s, uid: "alice" }));
    await assertFails(dbAs(env, "carol").ref(`${M}/sfx/s3`).set({ ...s, uid: "carol" }));
    await assertFails(dbAs(env, "bob").ref(`${M}/sfx/s4`).set({ ...s, s: "som_invalido" }));
    await assertFails(dbAs(env, "bob").ref(`${M}/sfx/s5`).set({ ...s, extra: 1 }));
  });

  it("spec 024: só o anfitrião escreve bell, whim e score ampliado; integrante manda tag e mess_pts", async () => {
    const bell = { active: true, holder: "alice", holderCat: "chico", x: 736, y: 448, level: 2, immuneUntil: 29, finished: false };
    await assertFails(dbAs(env, "bob").ref(`${M}/bell`).set(bell));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/bell`).set(bell));

    const whim = { id: "w0-guizo_quente", index: 0, kind: "guizo_quente", name: "Guizo Quente", rule: "Segure", phase: "active", startsAt: 55, endsAt: 75, target: 0, pointsAwarded: 0 };
    await assertFails(dbAs(env, "bob").ref(`${M}/whim`).set(whim));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/whim`).set(whim));

    await assertSucceeds(
      dbAs(env, "alice")
        .ref(`${M}/score`)
        .set({
          killed: 5,
          fastClearSec: 12,
          byCat: {
            chico: { killed: 5, damage: 100, faints: 0, chineladas: 1, dodges: 2, damageTaken: 30, taunts: 1, crits: 1, messPct: 15, whimsWon: 1, whimPoints: 60, bellSec: 10, bellBonus: 0 },
          },
        }),
    );

    await assertSucceeds(dbAs(env, "bob").ref(`${M}/actions/tag1`).set({ uid: "bob", type: "tag", cat: "nezuko", t: 30 }));
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/actions/mess1`).set({ uid: "bob", type: "mess_pts", cat: "nezuko", pct: 20, t: 31 }));
  });
});

describe("partida: posição com HP e limpeza", () => {
  it("a posição leva o HP (0 ou mais)", async () => {
    await assertSucceeds(dbAs(env, "bob").ref("roomPos/r1/bob").set(pos({ hp: 0 })));
    await assertSucceeds(dbAs(env, "bob").ref("roomPos/r1/bob").set(pos({ hp: 630 })));
    await assertFails(dbAs(env, "bob").ref("roomPos/r1/bob").set(pos({ hp: -1 })));
  });

  it("a partida só é apagada junto com a sala", async () => {
    await seedHost("alice");
    await assertFails(dbAs(env, "alice").ref(M).remove());
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.database().ref().update({ "rooms/r1/slots/nezuko": null, "rooms/r1/seats/1": null, "roomPlayers/r1/bob": null });
    });
    await assertSucceeds(dbAs(env, "alice").ref().update({ "rooms/r1": null, "codes/KTZQ": null, "roomPlayers/r1/alice": null, [M]: null }));
  });
});

describe("partida: Cabral e Coraline (spec 027)", () => {
  const item = (uid: string, o: Record<string, unknown> = {}) => ({ uid, k: "caca", v: 1, x: 300, y: 200, l: 0, t: 40, ...o });

  beforeEach(async () => {
    await env.clearDatabase();
    await seedRoom(env, { id: "r1", status: "started", players: { cabral: "alice", coraline: "bob" } });
    await seedHost("alice");
  });

  it("os gatos novos mandam ações, a Lentidão e a invocação dos filhotes", async () => {
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/actions/a1`).set(hit("alice", { cat: "cabral", type: "status", status: "slow", secs: 2, dmg: null })));
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/actions/a2`).set({ uid: "bob", type: "summon", cat: "coraline", t: 50 }));
    await assertFails(dbAs(env, "bob").ref(`${M}/actions/a3`).set(hit("bob", { cat: "coraline", type: "status", status: "lento", secs: 2, dmg: null })));
  });

  it("placar aceita os 5 gatos", async () => {
    const line = { killed: 1, damage: 10, faints: 0, chineladas: 0 };
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/score`).set({ killed: 2, byCat: { cabral: line, coraline: line } }));
  });

  it("sons novos dos golpes e de comer item", async () => {
    for (const [i, som] of ["atk_patada_cabral", "atk_patada_coraline", "atk_bola_de_pelo", "atk_bote_na_presa", "atk_surto_laranja", "atk_presente_da_rua", "atk_sopro_protetor", "atk_ninhada_em_acao", "item_comer"].entries())
      await assertSucceeds(dbAs(env, "bob").ref(`${M}/sfx/n${i}`).set({ uid: "bob", s: som, t: 60 + i }));
  });

  it("itens: integrante larga com o próprio uid, sem sobrescrever e sem já vir comido", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/items/i1`).set(item("bob")));
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/items/i2`).set(item("bob", { k: "petisco", v: 0 })));
    await assertFails(dbAs(env, "bob").ref(`${M}/items/i1`).set(item("bob", { x: 1 })));
    await assertFails(dbAs(env, "bob").ref(`${M}/items/i3`).set(item("alice")));
    await assertFails(dbAs(env, "bob").ref(`${M}/items/i4`).set(item("bob", { by: "bob" })));
    await assertFails(dbAs(env, "bob").ref(`${M}/items/i5`).set(item("bob", { k: "pizza" })));
    await assertFails(dbAs(env, "bob").ref(`${M}/items/i6`).set(item("bob", { extra: 1 })));
    await assertFails(dbAs(env, "carol").ref(`${M}/items/i7`).set(item("carol")));
  });

  it("itens: quem come marca o próprio uid, uma vez só", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/items/i1`).set(item("bob")));
    await assertFails(dbAs(env, "alice").ref(`${M}/items/i1/by`).set("bob"));
    await assertFails(dbAs(env, "carol").ref(`${M}/items/i1/by`).set("carol"));
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/items/i1/by`).set("alice"));
    await assertFails(dbAs(env, "bob").ref(`${M}/items/i1/by`).set("bob"));
    await assertFails(dbAs(env, "alice").ref(`${M}/items/i1/by`).remove());
  });

  it("itens: só quem largou apaga", async () => {
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/items/i1`).set(item("bob")));
    await assertFails(dbAs(env, "alice").ref(`${M}/items/i1`).remove());
    await assertSucceeds(dbAs(env, "bob").ref(`${M}/items/i1`).remove());
  });
});

describe("partida: mariposas (spec 030)", () => {
  beforeEach(async () => {
    await seedHost("alice");
  });

  it("plano leva o tier (1 a 7) da patente do anfitrião", async () => {
    const db = dbAs(env, "alice");
    await assertFails(db.ref(`${M}/plan`).set({ ...plan, tier: 0 }));
    await assertFails(db.ref(`${M}/plan`).set({ ...plan, tier: 8 }));
    await assertFails(db.ref(`${M}/plan`).set({ ...plan, tier: 2.5 }));
    await assertSucceeds(db.ref(`${M}/plan`).set({ ...plan, tier: 2 }));
  });

  it("mob com o mob, o pó e o estado interrupted", async () => {
    const db = dbAs(env, "alice");
    await assertSucceeds(db.ref(`${M}/roaches/h0-janela-m0`).set(roach({ m: "mariposa", l: 2, s: "interrupted", px: 10, py: 20, pl: 1, pt: 12.5 })));
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ m: "vespa" })));
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ pl: 3 })));
    await assertFails(db.ref(`${M}/roaches/b`).set(roach({ pt: "agora" })));
  });

  it("Pó das Asas: mordida dust com a tontura (0 a 3 s)", async () => {
    const bite = { roach: "h0-janela-m0", kind: "dust", base: 0, t: 1, stun: 1 };
    await assertSucceeds(dbAs(env, "alice").ref(`${M}/bites/bob/d1`).set(bite));
    await assertFails(dbAs(env, "alice").ref(`${M}/bites/bob/d2`).set({ ...bite, stun: 9 }));
    await assertFails(dbAs(env, "alice").ref(`${M}/bites/bob/d3`).set({ ...bite, kind: "ferrao" }));
  });

  it("placar leva killPoints e byMob", async () => {
    const db = dbAs(env, "alice");
    await assertSucceeds(db.ref(`${M}/score`).set({ killed: 3, killPoints: 40, byMob: { barata: 1, mariposa: 2 }, byCat: {} }));
    await assertFails(db.ref(`${M}/score`).set({ killed: 3, byMob: { vespa: 1 }, byCat: {} }));
    await assertFails(db.ref(`${M}/score`).set({ killed: 3, killPoints: "muitos", byCat: {} }));
  });
});

import { describe, expect, it } from "vitest";
import { ROACH_ENTRIES } from "../data/house";
import { makePlan, PREP_S, HOUR_S, schedule } from "./night";
import { MatchSim, type SimCat } from "./sim";

const PLAN = makePlan(3);
const DT = 1 / 30;
const H0 = PREP_S;

const cat = (o: Partial<SimCat> = {}): SimCat => ({
  uid: "u1",
  cat: "chico",
  x: 5000,
  y: 5000,
  level: 0,
  detection: 124,
  hidden: false,
  airborne: false,
  fainted: false,
  ...o,
});

function run(sim: MatchSim, from: number, to: number, cats: SimCat[] | ((t: number) => SimCat[]) = [cat()]) {
  const bites = [];
  let t = from;
  while (t < to - 1e-9) {
    t += DT;
    bites.push(...sim.step(t, DT, typeof cats === "function" ? cats(t) : cats).bites);
  }
  return { bites, t };
}

describe("simulação do anfitrião: hordas", () => {
  it("nada nasce no Anoitecendo; a 1ª barata sai às 00:00 pela entrada sorteada", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 - 0.1);
    expect(sim.alive).toBe(0);
    run(sim, H0 - 0.1, H0 + 0.05);
    expect(sim.alive).toBe(1);
    const [r] = sim.roaches();
    const entry = ROACH_ENTRIES.find((e) => e.id === PLAN.h1[0])!;
    expect(Math.hypot(r.x - entry.at.x, r.y - entry.at.y)).toBeLessThan(8);
  });

  it("segue a fila do plano: 10 na 1ª horda", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 10);
    expect(sim.alive).toBe(10);
    expect(sim.spawned).toBe(10);
  });
});

describe("simulação do anfitrião: ações dos gatos", () => {
  it("golpe tira HP; derrotada sai e conta para quem bateu", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    sim.apply({ type: "hit", uid: "u1", cat: "nezuko", roach: r.id, dmg: 31 }, H0 + 0.1);
    expect(sim.roach(r.id)!.hp).toBe(60 - 31);
    sim.apply({ type: "hit", uid: "u1", cat: "nezuko", roach: r.id, dmg: 31 }, H0 + 0.2);
    expect(sim.alive).toBe(0);
    expect(sim.score.killed).toBe(1);
    // O dano que passa do HP que sobrava não conta.
    expect(sim.score.byCat.nezuko).toMatchObject({ killed: 1, damage: 60 });
    // Golpe atrasado numa barata que já caiu não conta de novo.
    sim.apply({ type: "hit", uid: "u2", cat: "chico", roach: r.id, dmg: 31 }, H0 + 0.3);
    expect(sim.score.killed).toBe(1);
  });

  it("chinelada conta como chinelada", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    sim.apply({ type: "hit", uid: "u1", cat: "chico", roach: r.id, dmg: 999, chinelo: true }, H0 + 0.1);
    expect(sim.score.byCat.chico).toMatchObject({ killed: 1, chineladas: 1 });
  });

  it("Ninhada (spec 027): os filhotes batem nas baratas perto do parceiro e o crédito vai para quem invocou", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    // A dona longe; o aliado em cima da barata (que fica atordoada para não sair do lugar).
    const cats = [cat({ uid: "cora", cat: "neskau", x: 5000, y: 5000 }), cat({ uid: "u2", cat: "chico", x: r.x + 18, y: r.y - 8 })];
    sim.apply({ type: "status", uid: "u2", cat: "chico", roach: r.id, status: "stun", secs: 5 }, H0 + 0.05);
    run(sim, H0 + 0.05, H0 + 0.1, cats);
    sim.apply({ type: "summon", uid: "cora", cat: "neskau" }, H0 + 0.1);
    expect(sim.litter("cora")?.kittens.map((k) => k.partner)).toEqual(["u2"]);
    run(sim, H0 + 0.1, H0 + 2, cats);
    expect(sim.score.byCat.neskau.damage).toBeGreaterThan(0);
    expect(sim.score.byCat.chico.damage).toBe(0);
    run(sim, H0 + 2, H0 + 10.5, cats);
    expect(sim.litter("cora")).toBeUndefined();
  });

  it("status: Lentidão (spec 027) chega na IA da barata", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    sim.apply({ type: "status", uid: "u1", cat: "chico", roach: r.id, status: "slow", secs: 2 }, H0 + 0.1);
    expect(sim.roach(r.id)?.has("slow", H0 + 1)).toBe(true);
    expect(sim.roach(r.id)?.has("slow", H0 + 2.2)).toBe(false);
  });

  it("status: atordoada para; provocada vai atrás de quem provocou, mesmo longe", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    // O provocador fica longe, para o lado de dentro da sala; o outro gato fica perto.
    const dir = r.x < 1024 ? 1 : -1;
    const near = cat({ uid: "u1", cat: "chico", x: r.x, y: r.y + (r.y < 480 ? 60 : -60) });
    const far = cat({ uid: "u2", cat: "neskau", x: r.x + dir * 400, y: r.y });
    sim.apply({ type: "status", uid: "u2", cat: "neskau", roach: r.id, status: "taunt", secs: 3 }, H0 + 0.1);
    const x0 = sim.roach(r.id)!.x;
    run(sim, H0 + 0.05, H0 + 1, [near, far]);
    expect((sim.roach(r.id)!.x - x0) * dir).toBeGreaterThan(20);
    sim.apply({ type: "status", uid: "u1", cat: "chico", roach: r.id, status: "stun", secs: 1 }, H0 + 1);
    const x1 = sim.roach(r.id)!.x;
    run(sim, H0 + 1, H0 + 1.5, [near, far]);
    expect(sim.roach(r.id)!.x).toBeCloseTo(x1, 0);
  });

  it("desmaio conta no placar do gato", () => {
    const sim = new MatchSim(PLAN);
    sim.apply({ type: "faint", uid: "u1", cat: "neskau" }, 3);
    expect(sim.score.byCat.neskau.faints).toBe(1);
  });

  it("persegue o gato mais perto que percebe e ignora desmaiado e escondido", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    // Quem está a 90 px: ela empina (0,5 s) e investe na direção dele.
    const dy = r.y < 480 ? 90 : -90;
    const out = run(sim, H0 + 0.05, H0 + 1.2, [
      cat({ uid: "a", x: r.x + 50, y: r.y, fainted: true }),
      cat({ uid: "b", x: r.x - 50, y: r.y, hidden: true }),
      cat({ uid: "c", cat: "nezuko", x: r.x, y: r.y + dy }),
    ]);
    expect(out.bites.every((b) => b.to === "c")).toBe(true);
    expect((sim.roach(r.id)!.y - r.y) * Math.sign(dy)).toBeGreaterThan(30);
  });
});

describe("simulação do anfitrião: mordidas, rede e amanhecer", () => {
  it("mordida e investida viram ataques para o gato certo", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 0.05);
    const [r] = sim.roaches();
    const victim = cat({ uid: "v", cat: "neskau", x: r.x + 8, y: r.y });
    const out = run(sim, H0 + 0.05, H0 + 3, [victim, cat({ uid: "far" })]);
    expect(out.bites.length).toBeGreaterThan(0);
    expect(out.bites.every((b) => b.to === "v")).toBe(true);
    expect(out.bites.map((b) => b.kind)).toContain("bite");
    expect(out.bites[0].base).toBe(10);
  });

  it("snapshot: na primeira vez manda todas; depois só as que mudaram e as que saíram", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 1.3);
    const a = sim.snapshot();
    expect(Object.keys(a.set)).toHaveLength(3);
    expect(a.t).toBeCloseTo(H0 + 1.3, 1);
    expect(Object.keys(sim.snapshot().set)).toHaveLength(0);
    const [r] = sim.roaches();
    sim.apply({ type: "hit", uid: "u", cat: "chico", roach: r.id, dmg: 999 }, H0 + 1.4);
    const b = sim.snapshot();
    expect(b.removed).toEqual([r.id]);
    run(sim, H0 + 1.3, H0 + 1.5);
    expect(Object.keys(sim.snapshot().set).length).toBeGreaterThan(0);
  });

  it("retoma do último snapshot (troca de anfitrião) sem repetir nem perder baratas", () => {
    const sim = new MatchSim(PLAN);
    run(sim, 0, H0 + 4);
    const [dead] = sim.roaches();
    sim.apply({ type: "hit", uid: "u", cat: "chico", roach: dead.id, dmg: 999 }, H0 + 4);
    const snap = sim.snapshot(true);
    const next = MatchSim.resume(PLAN, snap.t, snap.set, sim.score.toJSON());
    expect(next.alive).toBe(sim.alive);
    expect(next.score.killed).toBe(1);
    expect(next.roach(dead.id)).toBeUndefined();
    run(next, snap.t, H0 + HOUR_S + 30);
    const firstTwo = schedule(PLAN).filter((s) => s.horde <= 1).length;
    expect(next.spawned).toBe(firstTwo);
    expect(next.alive).toBe(firstTwo - 1);
  });

  it("ao amanhecer as baratas vão embora e a noite acaba", () => {
    const sim = new MatchSim(PLAN);
    // A 1ª horda se espalha pela sala.
    run(sim, 0, H0 + 20, []);
    const end = PREP_S + 4 * HOUR_S;
    // Pula direto para o fim da noite: as baratas que faltavam nascem de uma vez.
    run(sim, end - 0.05, end + 0.05, []);
    expect(sim.alive).toBeGreaterThan(0);
    run(sim, end + 0.05, end + 25, []);
    expect(sim.alive).toBe(0);
    expect(sim.ended).toBe(true);
  });

  it("spec 024: credita limpeza rápida de horda, Guizo Dourado (multi), tapa de gato e críticos", () => {
    const sim = new MatchSim(PLAN);
    // Nasce toda a 1ª horda (10 baratas em ~6s)
    run(sim, 0, H0 + 7, []);
    expect(sim.alive).toBe(10);
    for (const r of sim.roaches()) {
      sim.apply({ type: "hit", uid: "u1", cat: "chico", roach: r.id, dmg: 999, crit: true }, H0 + 8);
    }
    // Um passo com 0 vivas aos H0 + 10 → sobram 50s até a 2ª horda
    sim.step(H0 + 10, 0.1, []);
    expect(sim.score.fastClearSec).toBe(50);
    expect(sim.score.byCat.chico.crits).toBe(10);

    // Guizo nasce aos H0 + 15 na mesa (736, 448, level 2)
    const c1 = cat({ uid: "u1", cat: "chico", x: 736, y: 448, level: 2 });
    const c2 = cat({ uid: "u2", cat: "neskau", x: 750, y: 448, level: 2 });
    sim.step(H0 + 15, 0.5, [c1, c2]);
    expect(sim.bell?.holder).toBe("u1");

    // Após 4.1 s, u2 dá tapa de gato e rouba o Guizo
    sim.step(H0 + 19.2, 0.2, [c1, c2]);
    sim.apply({ type: "tag", uid: "u2", cat: "neskau" }, H0 + 19.2);
    expect(sim.bell?.holder).toBe("u2");
  });

  it("fix 024.2: credita no placar o tempo do Guizo com passos de quadro", () => {
    const sim = new MatchSim(PLAN);
    const c1 = cat({ uid: "u1", cat: "chico", x: 736, y: 448, level: 2 });
    run(sim, 0, H0 + 15, [c1]);
    expect(sim.bell?.holder).toBe("u1");
    run(sim, H0 + 15, H0 + 25, [c1]);
    expect(sim.score.byCat.chico.bellSec).toBeGreaterThan(9.5);
    expect(sim.score.byCat.chico.bellSec).toBeLessThan(10.5);
  });

  it("spec 024: no modo Solo não cria Guizo Dourado e registra mess_pts", () => {
    const sim = new MatchSim(PLAN, -Infinity, undefined, { solo: true });
    expect(sim.bell).toBeNull();
    sim.apply({ type: "mess_pts", uid: "u1", cat: "nezuko", pct: 20 }, H0 + 5);
    expect(sim.score.byCat.nezuko.messPct).toBe(20);
  });
});

describe("simulação do anfitrião: mariposas (spec 030)", () => {
  const P2 = makePlan(3, 2);
  const firstMoth = schedule(P2).find((s) => s.mob === "mariposa")!;

  it("no tier 2 as mariposas nascem no meio da fila, com o próprio id e o mob no snapshot", () => {
    const sim = new MatchSim(P2);
    run(sim, 0, firstMoth.at + 0.05);
    const m = sim.roaches().find((r) => r.id === firstMoth.id)!;
    expect(m.mob).toBe("mariposa");
    expect(m.level).toBe(2);
    const snap = sim.snapshot(true).set[firstMoth.id];
    expect(snap).toMatchObject({ m: "mariposa", l: 2, h: 120 });
    // Barata não manda o campo do mob.
    const barata = sim.roaches().find((r) => r.mob === "barata")!;
    expect(sim.snapshot(true).set[barata.id].m).toBeUndefined();
  });

  it("noite tier 1 não tem mariposa", () => {
    const sim = new MatchSim(makePlan(3, 1));
    run(sim, 0, H0 + 12);
    expect(sim.roaches().every((r) => r.mob === "barata")).toBe(true);
  });

  it("abate de mariposa vale 15 e entra em byMob", () => {
    const sim = new MatchSim(P2);
    run(sim, 0, firstMoth.at + 0.05);
    sim.apply({ type: "hit", uid: "u1", cat: "chico", roach: firstMoth.id, dmg: 999 }, firstMoth.at + 0.1);
    expect(sim.score.killPoints).toBe(15);
    expect(sim.score.byMob).toEqual({ mariposa: 1 });
  });

  it("Pó das Asas: o pó vai no snapshot e o gato em cima da nuvem recebe no máximo um a cada 3 s", () => {
    const sim = new MatchSim(P2);
    run(sim, 0, firstMoth.at + 0.05);
    const ai = sim.roach(firstMoth.id)!;
    // Gato longe da percepção, parado embaixo da mariposa.
    const under = () => [cat({ x: ai.x, y: ai.y, detection: 0, hidden: true, level: 0 })];
    const { bites, t } = run(sim, firstMoth.at + 0.05, firstMoth.at + 3, under);
    const snap = sim.snapshot(true).set[firstMoth.id];
    expect(snap.pt).toBeGreaterThan(firstMoth.at);
    expect([snap.px, snap.py, snap.pl]).not.toContain(undefined);
    expect(sim.dustClouds().length).toBeGreaterThan(0);
    const dust = bites.filter((b) => b.kind === "dust");
    expect(dust.length).toBe(1);
    expect(dust[0]).toMatchObject({ to: "u1", base: 0, stun: 1 });
    const more = run(sim, t, t + 2.5, under).bites.filter((b) => b.kind === "dust");
    expect(more.length).toBeLessThanOrEqual(1);
  });

  it("gato no ar não pega o pó", () => {
    const sim = new MatchSim(P2);
    run(sim, 0, firstMoth.at + 0.05);
    const ai = sim.roach(firstMoth.id)!;
    const { bites } = run(sim, firstMoth.at + 0.05, firstMoth.at + 3, () => [cat({ x: ai.x, y: ai.y, detection: 0, hidden: true, airborne: true })]);
    expect(bites.some((b) => b.kind === "dust")).toBe(false);
  });

  it("retoma mariposa com o mob certo", () => {
    const sim = new MatchSim(P2);
    run(sim, 0, firstMoth.at + 0.05);
    const snap = sim.snapshot(true);
    const back = MatchSim.resume(P2, firstMoth.at + 0.05, snap.set, sim.score.toJSON());
    expect(back.roaches().find((r) => r.id === firstMoth.id)?.mob).toBe("mariposa");
  });

  it("estado interrupted vai no snapshot quando um golpe anula o mergulho", () => {
    const sim = new MatchSim(P2);
    run(sim, 0, firstMoth.at + 0.05);
    const ai = sim.roach(firstMoth.id)!;
    const near = () => [cat({ x: ai.x + 100, y: ai.y, detection: 160 })];
    let t = firstMoth.at + 0.05;
    for (let i = 0; i < 200 && ai.state !== "windup"; i++) t = run(sim, t, t + DT, near).t;
    expect(ai.state).toBe("windup");
    sim.apply({ type: "hit", uid: "u1", cat: "chico", roach: firstMoth.id, dmg: 10 }, t);
    expect(sim.snapshot().set[firstMoth.id].s).toBe("interrupted");
  });
});

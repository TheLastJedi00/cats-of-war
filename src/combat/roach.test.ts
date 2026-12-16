import { describe, expect, it } from "vitest";
import { getMob, mobAttack } from "../data/mobs";
import { RoachAI, SLOW_PCT, type CatView, type RoachEvent } from "./roach";

const MOB = getMob("barata");
const BITE = mobAttack(MOB, "mordida");
const CHARGE = mobAttack(MOB, "investida");
const HOME = { x: 400, y: 300 };
const DT = 1 / 60;

function cat(x: number, y = HOME.y, o: Partial<CatView> = {}): CatView {
  return { x, y, detection: 124, hidden: false, airborne: false, ...o };
}

/** Roda a IA por `secs` segundos; devolve todos os eventos. */
function run(ai: RoachAI, t0: number, secs: number, view: CatView | ((now: number) => CatView)): { events: RoachEvent[]; now: number } {
  const events: RoachEvent[] = [];
  let now = t0;
  const steps = Math.round(secs / DT);
  for (let i = 0; i < steps; i++) {
    now += DT;
    events.push(...ai.step(now, DT, typeof view === "function" ? view(now) : view));
  }
  return { events, now };
}
const types = (ev: RoachEvent[]) => ev.map((e) => e.type);
const fresh = () => new RoachAI(MOB, HOME, () => 0.5);

describe("RoachAI: perceber e perseguir", () => {
  it("passeia perto de casa sem perceber um gato longe", () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ai = new RoachAI(MOB, HOME, rng);
    const { events } = run(ai, 0, 10, cat(HOME.x + 400));
    expect(types(events)).not.toContain("aggro");
    expect(ai.state).toBe("wander");
    expect(Math.abs(ai.x - HOME.x)).toBeLessThanOrEqual(MOB.wander.rx + 12);
    expect(Math.abs(ai.y - HOME.y)).toBeLessThanOrEqual(MOB.wander.ry + 12);
  });

  it("percebe o gato dentro do raio de detecção dele", () => {
    const ai = fresh();
    const ev = ai.step(DT, DT, cat(HOME.x + 120));
    expect(types(ev)).toEqual(["aggro"]);
    expect(ai.aggro).toBe(true);
  });

  it("não percebe o gato fora do raio", () => {
    const ai = fresh();
    expect(ai.step(DT, DT, cat(HOME.x + 130))).toEqual([]);
  });

  it("não percebe gato camuflado, a não ser que encoste", () => {
    const ai = fresh();
    expect(ai.step(DT, DT, cat(HOME.x + 40, HOME.y, { hidden: true, detection: 46 }))).toEqual([]);
    expect(types(ai.step(2 * DT, DT, cat(HOME.x + BITE.range, HOME.y, { hidden: true, detection: 46 })))).toContain("aggro");
  });

  it("persegue na velocidade de perseguição", () => {
    const ai = fresh();
    ai.damage(1, 0);
    const far = cat(HOME.x + 200);
    run(ai, 0, 0.5, far);
    expect(ai.x - HOME.x).toBeCloseTo(MOB.stats.chaseSpeed * 0.5, -1);
  });

  it("com Lentidão (spec 027) persegue 35% mais devagar", () => {
    const ai = fresh();
    ai.damage(1, 0);
    ai.flag("slow", 2, 0);
    expect(ai.has("slow", 0.1)).toBe(true);
    run(ai, 0, 0.5, cat(HOME.x + 200));
    expect(ai.x - HOME.x).toBeCloseTo(MOB.stats.chaseSpeed * 0.5 * (1 - SLOW_PCT), -1);
  });

  it("a Lentidão acaba no tempo dela", () => {
    const ai = fresh();
    ai.flag("slow", 2, 0);
    expect(ai.has("slow", 1.9)).toBe(true);
    expect(ai.has("slow", 2.1)).toBe(false);
  });

  it("desiste se o gato ficar longe por 3 s", () => {
    const ai = fresh();
    ai.damage(1, 0);
    const away = cat(HOME.x + 1000);
    let r = run(ai, 0, 2.8, away);
    expect(types(r.events)).not.toContain("lost");
    r = run(ai, r.now, 0.4, away);
    expect(types(r.events)).toContain("lost");
    expect(ai.aggro).toBe(false);
  });

  it("perde o gato que se camufla longe dela", () => {
    const ai = fresh();
    ai.step(DT, DT, cat(HOME.x + 120));
    const ev = ai.step(2 * DT, DT, cat(HOME.x + 120, HOME.y, { hidden: true }));
    expect(types(ev)).toContain("lost");
  });
});

describe("RoachAI: mordida", () => {
  it("avisa por 0,25 s e morde quem está encostado", () => {
    const ai = fresh();
    const near = cat(HOME.x + 12);
    let r = run(ai, 0, 0.1, near);
    expect(ai.state).toBe("bite_windup");
    expect(ai.anim).toBe("bite");
    expect(types(r.events)).not.toContain("bite");
    r = run(ai, r.now, 0.2, near);
    const bite = r.events.find((e) => e.type === "bite");
    expect(bite).toMatchObject({ type: "bite", base: BITE.damageBase });
  });

  it("espera a recarga de 1,2 s entre mordidas", () => {
    const ai = fresh();
    const near = cat(HOME.x + 12);
    const r = run(ai, 0, 1.4, near);
    expect(types(r.events).filter((t) => t === "bite")).toHaveLength(1);
    const r2 = run(ai, r.now, 0.4, near);
    expect(types(r2.events)).toContain("bite");
  });

  it("acerta mesmo com o gato no ar (corpo a corpo)", () => {
    const ai = fresh();
    const r = run(ai, 0, 0.4, cat(HOME.x + 12, HOME.y, { airborne: true }));
    expect(types(r.events)).toContain("bite");
  });

  it("erra se o gato saiu de perto durante o aviso", () => {
    const ai = fresh();
    let r = run(ai, 0, 0.05, cat(HOME.x + 12));
    expect(ai.state).toBe("bite_windup");
    r = run(ai, r.now, 0.3, cat(HOME.x + 60));
    expect(types(r.events)).not.toContain("bite");
  });
});

describe("RoachAI: investida", () => {
  it("empina e dispara 110 px na direção do gato", () => {
    const ai = fresh();
    const c = cat(HOME.x + 80, HOME.y + 60);
    const ev = ai.step(DT, DT, c);
    expect(types(ev)).toEqual(["aggro", "windup"]);
    const lane = ai.lane!;
    expect(Math.hypot(lane.to.x - lane.from.x, lane.to.y - lane.from.y)).toBeCloseTo(CHARGE.range);
    expect(lane.to.x).toBeGreaterThan(lane.from.x);
    expect(lane.to.y).toBeGreaterThan(lane.from.y);
    expect(ai.anim).toBe("windup");
  });

  it("só investe de 40 a 110 px", () => {
    const close = fresh();
    close.step(DT, DT, cat(HOME.x + 30));
    expect(close.state).not.toBe("windup");
    const far = fresh();
    far.damage(1, 0);
    far.step(DT, DT, cat(HOME.x + 120));
    expect(far.state).toBe("chase");
  });

  it("acerta quem está no chão no caminho: dano, empurrão e só uma vez", () => {
    const ai = fresh();
    const c = cat(HOME.x + 80);
    const r = run(ai, 0, 1, c);
    const hits = r.events.filter((e) => e.type === "charge_hit");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ base: CHARGE.damageBase, knockback: CHARGE.knockback });
    if (hits[0].type === "charge_hit") expect(hits[0].dir.x).toBeGreaterThan(0);
  });

  it("o aviso dura 0,5 s e a investida 0,3 s", () => {
    const ai = fresh();
    const c = cat(HOME.x + 80);
    let r = run(ai, 0, 0.45, c);
    expect(ai.state).toBe("windup");
    r = run(ai, r.now, 0.1, c);
    expect(ai.state).toBe("charge");
    run(ai, r.now, 0.3, c);
    expect(["recover", "chase", "bite_windup"]).toContain(ai.state);
  });

  it("gato no ar esquiva: sem dano, evento de esquiva", () => {
    const ai = fresh();
    const r = run(ai, 0, 1, (now) => cat(HOME.x + 80, HOME.y, { airborne: now > 0.45 }));
    expect(types(r.events)).toContain("dodge");
    expect(types(r.events)).not.toContain("charge_hit");
  });

  it("espera 4 s para investir de novo", () => {
    const ai = fresh();
    const walkAway = () => cat(ai.x + 80, HOME.y);
    const r = run(ai, 0, 3.5, walkAway);
    expect(types(r.events).filter((t) => t === "windup")).toHaveLength(1);
    const r2 = run(ai, r.now, 1.5, walkAway);
    expect(types(r2.events)).toContain("windup");
  });
});

describe("RoachAI: status", () => {
  it("atordoada não anda e cancela a investida no aviso", () => {
    const ai = fresh();
    const c = cat(HOME.x + 80);
    ai.step(DT, DT, c);
    expect(ai.state).toBe("windup");
    ai.flag("stun", 0.8, DT);
    const x0 = ai.x;
    const r = run(ai, DT, 0.7, c);
    expect(ai.x).toBe(x0);
    expect(types(r.events)).not.toContain("charge_hit");
    expect(ai.state).not.toBe("charge");
  });

  it("cega perde o alvo e não percebe ninguém", () => {
    const ai = fresh();
    ai.step(DT, DT, cat(HOME.x + 120));
    ai.flag("blind", 1.1, DT);
    const r = run(ai, DT, 1, cat(HOME.x + 100));
    expect(types(r.events)).toContain("lost");
    expect(types(r.events)).not.toContain("aggro");
    expect(ai.aggro).toBe(false);
  });

  it("provocada vai atrás do gato mesmo longe e escondido", () => {
    const ai = fresh();
    ai.flag("taunt", 3, 0);
    const c = cat(HOME.x + 600, HOME.y, { hidden: true });
    const r = run(ai, 0, 2.9, c);
    expect(types(r.events)).toContain("aggro");
    expect(types(r.events)).not.toContain("lost");
    expect(ai.x).toBeGreaterThan(HOME.x + 100);
  });
});

describe("RoachAI: dano e reaparecimento", () => {
  it("apanhar faz perceber o gato", () => {
    const ai = fresh();
    expect(ai.damage(25, 0)).toBe(false);
    expect(ai.hp).toBe(MOB.stats.hp - 25);
    expect(ai.aggro).toBe(true);
    expect(ai.anim).toBe("hurt");
  });

  it("cai com o HP em 0, ignora o gato e volta por onde entrou depois de 2 s", () => {
    const ai = fresh();
    run(ai, 0, 0.5, cat(HOME.x + 200));
    expect(ai.damage(100, 0.5)).toBe(true);
    expect(ai.alive).toBe(false);
    expect(ai.anim).toBe("dead");
    let r = run(ai, 0.5, 1.9, cat(ai.x + 10));
    expect(r.events).toEqual([]);
    r = run(ai, r.now, 0.2, cat(HOME.x + 500));
    expect(types(r.events)).toEqual(["respawn"]);
    expect(ai.hp).toBe(MOB.stats.hp);
    expect(ai.alive).toBe(true);
    expect(Math.hypot(ai.x - HOME.x, ai.y - HOME.y)).toBeLessThan(12);
    expect(ai.damage(1, r.now)).toBe(false);
  });

  it("não toma dano derrotada", () => {
    const ai = fresh();
    ai.damage(999, 0);
    expect(ai.damage(10, 0.1)).toBe(false);
    expect(ai.hp).toBe(0);
  });

  it("empurrão move a barata", () => {
    const ai = fresh();
    ai.push(1, 0, 24);
    expect(ai.x).toBe(HOME.x + 24);
  });
});

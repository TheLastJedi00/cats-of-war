import { describe, expect, it } from "vitest";
import { getMob } from "../data/mobs";
import { RoachAI, type CatView, type RoachEvent, type RoachWorld } from "./roach";

/**
 * A barata dentro da sala (spec 008), com um mundo de mentira: uma "mesa" (altura 2)
 * em x 300..400, uma "cadeira" (altura 1) em x 260..300, a luz da TV em x > 600
 * e uma poça em x < 100.
 */
const MOB = getMob("barata");
const DT = 1 / 60;
const ENTRY = { x: 500, y: 40 };
const HOME = { x: 500, y: 120 };

const world = (o: Partial<RoachWorld> = {}): RoachWorld => ({
  supportAt: (x, _y, max) => Math.min(max, x >= 300 && x < 400 ? 2 : x >= 260 && x < 300 ? 1 : 0) as 0 | 1 | 2,
  blocked: (x) => x > 450 && x < 470,
  lit: (x, _y, level) => level <= 1 && x > 600,
  puddle: (x) => x < 100,
  ...o,
});

function cat(x: number, y = HOME.y, o: Partial<CatView> = {}): CatView {
  return { x, y, detection: 124, hidden: false, airborne: false, level: 0, ...o };
}

function run(ai: RoachAI, t0: number, secs: number, view: CatView | ((now: number) => CatView), w = world()): { events: RoachEvent[]; now: number } {
  const events: RoachEvent[] = [];
  let now = t0;
  for (let i = 0; i < Math.round(secs / DT); i++) {
    now += DT;
    events.push(...ai.step(now, DT, typeof view === "function" ? view(now) : view, w));
  }
  return { events, now };
}
const types = (ev: RoachEvent[]) => ev.map((e) => e.type);
const fresh = (home = HOME, entry = ENTRY) => new RoachAI(MOB, home, () => 0.5, entry);

describe("barata na casa: entrada", () => {
  it("aparece na entrada e passeia perto de casa", () => {
    const ai = fresh();
    expect([ai.x, ai.y]).toEqual([ENTRY.x, ENTRY.y]);
    run(ai, 0, 4, cat(2000));
    expect(Math.hypot(ai.x - HOME.x, ai.y - HOME.y)).toBeLessThan(MOB.wander.rx + 40);
  });

  it("derrotada, volta pela mesma entrada", () => {
    const ai = fresh();
    ai.damage(999, 0);
    run(ai, 0, 2.02, cat(2000));
    expect(Math.hypot(ai.x - ENTRY.x, ai.y - ENTRY.y)).toBeLessThan(4);
  });
});

describe("barata na casa: alturas", () => {
  it("o gato em cima de um móvel: ela chega embaixo e escala em 0,8 s, parada", () => {
    const ai = fresh({ x: 330, y: 120 }, { x: 330, y: 120 });
    const view = cat(340, 120, { level: 2 });
    const r = run(ai, 0, 0.1, view);
    expect(types(r.events)).toContain("climb");
    expect(ai.state).toBe("climb");
    const x = ai.x;
    run(ai, r.now, 0.6, view);
    expect(ai.level).toBe(0);
    expect(ai.x).toBe(x);
    run(ai, r.now + 0.6, 0.3, view);
    expect(ai.level).toBe(2); // do chão direto para a mesa
  });

  it("não morde nem investe em quem está em outra altura", () => {
    const ai = fresh({ x: 200, y: 120 }, { x: 200, y: 120 });
    const r = run(ai, 0, 3, cat(210, 120, { level: 1 }), world({ supportAt: () => 0 }));
    expect(types(r.events)).not.toContain("bite");
    expect(types(r.events)).not.toContain("charge_hit");
  });

  it("saindo da borda, cai", () => {
    const ai = fresh({ x: 390, y: 120 }, { x: 390, y: 120 });
    ai.level = 2;
    run(ai, 0, 1, cat(500, 120, { level: 0 }));
    expect(ai.x).toBeGreaterThan(400);
    expect(ai.level).toBe(0);
  });
});

describe("barata na casa: luz, toca e poça", () => {
  it("na luz da TV, foge dela", () => {
    const ai = fresh({ x: 650, y: 120 }, { x: 650, y: 120 });
    const r = run(ai, 0, 1.5, cat(2000));
    expect(types(r.events)).toContain("flee");
    expect(ai.x).toBeLessThanOrEqual(601);
  });

  it("não entra na luz atrás do gato", () => {
    const ai = fresh({ x: 560, y: 120 }, { x: 560, y: 120 });
    run(ai, 0, 2, cat(660, 120));
    expect(ai.x).toBeLessThanOrEqual(601);
  });

  it("não entra na toca", () => {
    const ai = fresh({ x: 420, y: 120 }, { x: 420, y: 120 });
    run(ai, 0, 2, cat(520, 120, { hidden: false }));
    expect(ai.x).toBeLessThanOrEqual(451);
  });

  it("na poça anda na metade da velocidade", () => {
    // Gato a 120 px: perto para perseguir, longe para investir.
    const wet = fresh({ x: 90, y: 120 }, { x: 90, y: 120 });
    const dry = fresh({ x: 190, y: 120 }, { x: 190, y: 120 });
    run(wet, 0, 0.1, cat(-30, 120));
    run(dry, 0, 0.1, cat(70, 120));
    expect(90 - wet.x).toBeCloseTo((190 - dry.x) / 2, 0);
  });
});

describe("barata na casa: folhas tremendo", () => {
  const plant = { x: 520, y: 200 };

  it("folha tremendo perto chama a barata para investigar", () => {
    const ai = fresh();
    const r = run(ai, 0, 0.1, cat(plant.x, plant.y, { hidden: true, shake: plant }));
    expect(types(r.events)).toContain("investigate");
    expect(ai.state).toBe("investigate");
  });

  it("se chegar e o gato ainda estiver lá, acha", () => {
    const ai = fresh();
    const r = run(ai, 0, 4, cat(plant.x, plant.y, { hidden: true, shake: plant, inPlant: true }));
    expect(types(r.events)).toContain("found");
  });

  it("se o gato saiu, volta a passear", () => {
    const ai = fresh();
    run(ai, 0, 0.1, cat(plant.x, plant.y, { hidden: true, shake: plant }));
    run(ai, 0.1, 4, cat(2000, 2000));
    expect(ai.state).toBe("wander");
  });
});

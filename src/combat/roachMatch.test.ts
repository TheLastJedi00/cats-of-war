import { describe, expect, it } from "vitest";
import { getMob } from "../data/mobs";
import { OPEN_WORLD, RoachAI, type CatView, type RoachEvent, type RoachWorld } from "./roach";

/** A barata na partida (spec 009): passeia pela sala inteira, não reaparece e foge ao amanhecer. */
const MOB = getMob("barata");
const DT = 1 / 60;
const ENTRY = { x: 100, y: 100 };
const FAR: CatView = { x: 5000, y: 5000, detection: 124, hidden: false, airborne: false, level: 0 };

function run(ai: RoachAI, t0: number, secs: number, cat: CatView = FAR, w: RoachWorld = OPEN_WORLD): { events: RoachEvent[]; now: number } {
  const events: RoachEvent[] = [];
  let now = t0;
  for (let i = 0; i < Math.round(secs / DT); i++) {
    now += DT;
    events.push(...ai.step(now, DT, cat, w));
  }
  return { events, now };
}

/** Pontos de passeio em sequência (o último se repete). */
const points = (...ps: { x: number; y: number }[]) => {
  let i = 0;
  return () => ps[Math.min(i++, ps.length - 1)];
};

const roamer = (roam: () => { x: number; y: number }) => new RoachAI(MOB, ENTRY, () => 0.5, ENTRY, { roam, respawn: false });

describe("barata na partida: passeio pela sala inteira", () => {
  it("sem gato, anda até um ponto longe da entrada e depois escolhe outro", () => {
    const ai = roamer(points({ x: 500, y: 100 }, { x: 500, y: 500 }));
    let closest = Infinity;
    let now = 0;
    for (let i = 0; i < 9 / DT; i++) {
      now += DT;
      ai.step(now, DT, FAR, OPEN_WORLD);
      closest = Math.min(closest, Math.hypot(ai.x - 500, ai.y - 100));
    }
    expect(closest).toBeLessThan(4);
    run(ai, now, 7);
    expect(ai.y).toBeGreaterThan(400);
  });

  it("não escolhe ponto na luz da TV nem na toca", () => {
    const world: RoachWorld = { ...OPEN_WORLD, lit: (x) => x > 600, blocked: (x, y) => x < 50 && y > 300 };
    const ai = roamer(points({ x: 900, y: 100 }, { x: 20, y: 400 }, { x: 300, y: 300 }));
    run(ai, 0, 8, FAR, world);
    expect(Math.hypot(ai.x - 300, ai.y - 300)).toBeLessThan(10);
  });

  it("percebe o gato no caminho, persegue e, ao desistir, volta a passear", () => {
    const ai = roamer(points({ x: 900, y: 100 }));
    const r = run(ai, 0, 0.2, { ...FAR, x: 180, y: 100 });
    expect(r.events.map((e) => e.type)).toContain("aggro");
    expect(ai.state).not.toBe("wander");
    const lost = run(ai, r.now, 4, FAR);
    expect(lost.events.map((e) => e.type)).toContain("lost");
    expect(ai.state).toBe("wander");
    const x = ai.x;
    run(ai, lost.now, 2, FAR);
    expect(ai.x).toBeGreaterThan(x + 50);
  });

  it("derrotada, não reaparece", () => {
    const ai = roamer(points({ x: 500, y: 100 }));
    ai.damage(999, 0);
    const r = run(ai, 0, 5);
    expect(r.events.map((e) => e.type)).not.toContain("respawn");
    expect(ai.alive).toBe(false);
  });
});

describe("barata na partida: amanhecer", () => {
  it("às 04:00 foge pela entrada mais perto, sem ligar para o gato, e some", () => {
    const ai = roamer(points({ x: 400, y: 100 }));
    run(ai, 0, 6);
    ai.leave({ x: 100, y: 100 });
    const cat = { ...FAR, x: ai.x - 20, y: ai.y };
    const r = run(ai, 6, 6, cat);
    const types = r.events.map((e) => e.type);
    expect(types).not.toContain("bite");
    expect(types).not.toContain("windup");
    expect(types).toContain("gone");
    expect(ai.alive).toBe(false);
    expect(ai.state).toBe("gone");
  });
});

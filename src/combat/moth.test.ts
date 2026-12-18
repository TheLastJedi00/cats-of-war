import { describe, expect, it } from "vitest";
import { getMob } from "../data/mobs";
import { createMobAI } from "./mobFactory";
import { MOTH_DESCEND_S, MOTH_INTERRUPT_S, MothAI } from "./moth";
import { OPEN_WORLD, RoachAI, type CatView, type RoachEvent, type RoachWorld } from "./roach";

const MOB = getMob("mariposa");
const DT = 1 / 60;
const FAR: CatView = { x: 5000, y: 5000, detection: 0, hidden: true, airborne: false, level: 0 };
const cat = (o: Partial<CatView> = {}): CatView => ({ x: 300, y: 200, detection: 160, hidden: false, airborne: false, level: 0, ...o });
const fresh = (at = { x: 200, y: 200 }) => new MothAI(MOB, at, () => 0.5, at);

function run(ai: MothAI, t0: number, secs: number, c: CatView = FAR, w: RoachWorld = OPEN_WORLD): { events: RoachEvent[]; now: number } {
  const events: RoachEvent[] = [];
  let now = t0;
  for (let i = 0; i < Math.round(secs / DT); i++) {
    now += DT;
    events.push(...ai.step(now, DT, c, w));
  }
  return { events, now };
}
/** Roda até a mariposa entrar no estado `s` (ou falha). */
function until(ai: MothAI, t0: number, s: string, c: CatView, w: RoachWorld = OPEN_WORLD, max = 10): { events: RoachEvent[]; now: number } {
  const events: RoachEvent[] = [];
  let now = t0;
  for (let i = 0; i < max / DT && ai.state !== s; i++) {
    now += DT;
    events.push(...ai.step(now, DT, c, w));
  }
  expect(ai.state).toBe(s);
  return { events, now };
}

describe("MothAI (spec 030)", () => {
  it("a fábrica dá a IA da mariposa para a mariposa e a da barata para a barata", () => {
    expect(createMobAI(MOB, { x: 0, y: 0 })).toBeInstanceOf(MothAI);
    expect(createMobAI(getMob("barata"), { x: 0, y: 0 })).toBeInstanceOf(RoachAI);
  });

  it("nasce e voa na altura do móvel alto, passando por cima da toca e das poças", () => {
    const ai = new MothAI(MOB, { x: 200, y: 200 }, () => 0.9, { x: 100, y: 100 });
    expect(ai.level).toBe(2);
    const w: RoachWorld = { ...OPEN_WORLD, blocked: () => true, puddle: () => true };
    const start = { x: ai.x, y: ai.y };
    run(ai, 0, 2, FAR, w);
    expect(ai.level).toBe(2);
    expect(Math.hypot(ai.x - start.x, ai.y - start.y)).toBeGreaterThan(5);
  });

  it("Pó das Asas a cada 2,2 s, no apoio embaixo dela, no máximo 3 nuvens vivas", () => {
    const ai = fresh();
    const w: RoachWorld = { ...OPEN_WORLD, supportAt: () => 1 };
    const { events } = run(ai, 0, 2.15, FAR, w);
    expect(events.filter((e) => e.type === "dust")).toHaveLength(0);
    const more = run(ai, 2.15, 0.1, FAR, w).events.filter((e) => e.type === "dust");
    expect(more).toHaveLength(1);
    expect(more[0]).toMatchObject({ level: 1 });
    expect(ai.lastDust).toMatchObject({ level: 1 });
    // 2,5 s de vida: a cada 2,2 s nunca passa de 2 vivas; pelo menos não passa de 3.
    const many = run(ai, 2.25, 20, FAR, w).events.filter((e) => e.type === "dust");
    expect(many.length).toBeGreaterThanOrEqual(8);
  });

  it("atraída pela TV ligada: voa até a luz; desligada, volta a patrulhar", () => {
    const ai = fresh({ x: 100, y: 100 });
    const tv = { x: 600, y: 300 };
    const w: RoachWorld = { ...OPEN_WORLD, tvTarget: () => tv };
    run(ai, 0, 8, FAR, w);
    expect(ai.attracted).toBe(true);
    expect(Math.hypot(ai.x - tv.x, ai.y - tv.y)).toBeLessThan(70);
    run(ai, 8, 0.1, FAR, OPEN_WORLD);
    expect(ai.attracted).toBe(false);
  });

  it("provocada ignora a TV", () => {
    const ai = fresh({ x: 100, y: 100 });
    ai.flag("taunt", 5, 0);
    const w: RoachWorld = { ...OPEN_WORLD, tvTarget: () => ({ x: 600, y: 300 }) };
    run(ai, 0, 0.5, cat({ x: 400, y: 100 }), w);
    expect(ai.attracted).toBe(false);
  });

  it("Investida Rasante: aviso de 0,55 s, desce ao nível do gato no fim do aviso e acerta no chão", () => {
    const ai = fresh({ x: 200, y: 200 });
    const c = cat({ x: 300, y: 200 });
    const w0 = until(ai, 0, "windup", c);
    expect(w0.events.some((e) => e.type === "windup")).toBe(true);
    let now = w0.now;
    let r = run(ai, now, 0.55 - MOTH_DESCEND_S - 0.05, c);
    expect(ai.level).toBe(2);
    r = run(ai, r.now, 0.1, c);
    expect(ai.level).toBe(0);
    const hit = until(ai, r.now, "recover", c);
    const ch = hit.events.find((e) => e.type === "charge_hit");
    expect(ch).toMatchObject({ base: 22, knockback: 14 });
    // Recuperação: fica 0,9 s no nível do gato e depois sobe.
    now = hit.now;
    run(ai, now, 0.8, c);
    expect(ai.level).toBe(0);
    run(ai, now + 0.8, 0.2, c);
    expect(ai.level).toBe(2);
  });

  it("gato no ar durante o mergulho: esquiva", () => {
    const ai = fresh({ x: 200, y: 200 });
    const c = cat({ x: 300, y: 200, airborne: true });
    until(ai, 0, "windup", cat({ x: 300, y: 200 }));
    const r = until(ai, 1, "recover", c);
    expect(r.events.some((e) => e.type === "dodge")).toBe(true);
    expect(r.events.some((e) => e.type === "charge_hit")).toBe(false);
  });

  it("gato em cima do sofá (nível 1): mergulha até o nível 1", () => {
    const ai = fresh({ x: 200, y: 200 });
    const c = cat({ x: 300, y: 200, level: 1 });
    until(ai, 0, "charge", c);
    expect(ai.level).toBe(1);
  });

  it("um golpe no aviso ou no mergulho anula: sem dano no gato, cai atordoada 0,8 s", () => {
    const ai = fresh({ x: 200, y: 200 });
    const c = cat({ x: 300, y: 200 });
    const w = until(ai, 0, "windup", c);
    expect(ai.damage(20, w.now + 0.1)).toBe(false);
    expect(ai.state).toBe("interrupted");
    expect(ai.level).toBe(0);
    expect(ai.lane).toBeNull();
    const after = run(ai, w.now + 0.1, MOTH_INTERRUPT_S - 0.05, c);
    expect(after.events.some((e) => e.type === "charge_hit")).toBe(false);
    expect(ai.state).toBe("interrupted");
    run(ai, after.now, 0.1, c);
    expect(ai.level).toBe(2);
    expect(ai.state).toBe("chase");
  });

  it("atordoada cancela o mergulho e cai no apoio abaixo; depois volta a voar", () => {
    const ai = fresh({ x: 200, y: 200 });
    const c = cat({ x: 300, y: 200 });
    const w = until(ai, 0, "windup", c);
    ai.flag("stun", 1, w.now);
    run(ai, w.now, 0.2, c, { ...OPEN_WORLD, supportAt: () => 1 });
    expect(ai.level).toBe(1);
    expect(ai.lane).toBeNull();
    run(ai, w.now + 1.1, 0.1, FAR);
    expect(ai.level).toBe(2);
  });

  it("cega perde o alvo; lenta voa 35% mais devagar", () => {
    const ai = fresh({ x: 200, y: 200 });
    // Fora do alcance do mergulho (130 px), dentro do raio de percepção (160 px).
    run(ai, 0, 0.05, cat({ x: 350, y: 200 }));
    expect(ai.aggro).toBe(true);
    ai.flag("blind", 2, 0.05);
    run(ai, 0.05, 0.05, cat({ x: 350, y: 200 }));
    expect(ai.aggro).toBe(false);

    const fast = fresh({ x: 0, y: 0 });
    const slow = fresh({ x: 0, y: 0 });
    slow.flag("slow", 10, 0);
    const far = cat({ x: 1000, y: 0, detection: 2000 });
    run(fast, 0, 1, far);
    run(slow, 0, 1, far);
    expect(slow.x / fast.x).toBeCloseTo(0.65, 1);
  });

  it("amanhecer: sai voando pela entrada e some", () => {
    const ai = fresh({ x: 200, y: 200 });
    ai.leave({ x: 230, y: 200 });
    const r = run(ai, 0, 1);
    expect(r.events.some((e) => e.type === "gone")).toBe(true);
    expect(ai.alive).toBe(false);
  });

  it("derrotada some e volta pela entrada no treino", () => {
    const ai = fresh({ x: 200, y: 200 });
    expect(ai.damage(999, 1)).toBe(true);
    expect(ai.anim).toBe("dead");
    const r = run(ai, 1, 2.1);
    expect(r.events.some((e) => e.type === "respawn")).toBe(true);
    expect(ai.hp).toBe(120);
    expect(ai.level).toBe(2);
  });
});

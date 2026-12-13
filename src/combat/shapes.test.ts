import { describe, expect, it } from "vitest";
import {
  behind,
  hitsAirborne,
  HIT_PAD,
  inCircle,
  inCone,
  inLine,
  inMelee,
  nearestInRange,
  pointAhead,
  type Point,
} from "./shapes";

const o: Point = { x: 0, y: 0 };

describe("corpo a corpo", () => {
  it("acerta dentro do alcance, com a folga do corpo do alvo", () => {
    expect(inMelee(o, { x: 28 + HIT_PAD, y: 0 }, 28)).toBe(true);
    expect(inMelee(o, { x: 28 + HIT_PAD + 1, y: 0 }, 28)).toBe(false);
  });
});

describe("área em volta / área à distância", () => {
  it("círculo de raio r em volta do centro", () => {
    expect(inCircle({ x: 100, y: 50 }, { x: 160, y: 50 }, 72)).toBe(true);
    expect(inCircle({ x: 100, y: 50 }, { x: 200, y: 50 }, 72)).toBe(false);
  });
});

describe("linha", () => {
  it("acerta quem está perto do segmento, não depois do fim", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    expect(inLine(a, b, 24, { x: 50, y: 15 })).toBe(true);
    expect(inLine(a, b, 24, { x: 50, y: 40 })).toBe(false);
    expect(inLine(a, b, 24, { x: 140, y: 0 })).toBe(false);
  });
});

describe("cone", () => {
  const face = { x: 1, y: 0 };
  it("acerta à frente dentro da abertura", () => {
    expect(inCone(o, face, 40, 70, { x: 30, y: 10 })).toBe(true);
  });
  it("não acerta fora da abertura nem atrás", () => {
    expect(inCone(o, face, 40, 70, { x: 10, y: 30 })).toBe(false);
    expect(inCone(o, face, 40, 70, { x: -20, y: 0 })).toBe(false);
  });
  it("não acerta além do alcance", () => {
    expect(inCone(o, face, 40, 70, { x: 60, y: 0 })).toBe(false);
  });
  it("encostado no gato sempre acerta", () => {
    expect(inCone(o, face, 40, 70, { x: -4, y: 4 })).toBe(true);
  });
});

describe("alvo à distância", () => {
  const targets = [
    { id: "a", x: 100, y: 0 },
    { id: "b", x: 60, y: 0 },
    { id: "c", x: 20, y: 0, dead: true },
  ];
  it("pega o mais próximo vivo no alcance", () => {
    expect(nearestInRange(o, targets, 128, (t) => !t.dead)?.id).toBe("b");
  });
  it("ninguém no alcance → null", () => {
    expect(nearestInRange(o, targets, 30, (t) => !t.dead)).toBeNull();
  });
  it("aparece atrás do alvo, do lado oposto ao gato", () => {
    const p = behind(o, { x: 100, y: 0 }, 14);
    expect(p.x).toBeCloseTo(114);
    expect(p.y).toBeCloseTo(0);
  });
});

describe("pointAhead", () => {
  it("ponto a `dist` px na direção do rosto", () => {
    const p = pointAhead({ x: 10, y: 10 }, { x: 0, y: -1 }, 50);
    expect(p).toEqual({ x: 10, y: -40 });
  });
});

describe("alvo no ar (salto)", () => {
  it("golpes de área no chão não acertam quem está no ar; golpes com alvo acertam", () => {
    expect(hitsAirborne("circle_self")).toBe(false);
    expect(hitsAirborne("circle_target")).toBe(false);
    expect(hitsAirborne("line")).toBe(false);
    expect(hitsAirborne("cone")).toBe(false);
    expect(hitsAirborne("melee")).toBe(true);
    expect(hitsAirborne("target_blink")).toBe(true);
  });
});

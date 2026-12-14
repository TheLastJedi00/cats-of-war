import { describe, expect, it } from "vitest";
import { DEAD_ZONE, JOY_RADIUS, mergeKeys, NO_KEYS, readStick } from "./joystick";
import { velocityFor } from "./movement";

const base = { x: 100, y: 200 };
const at = (dx: number, dy: number) => readStick(base, { x: base.x + dx, y: base.y + dy });

describe("readStick", () => {
  it("raio de 56 px e zona morta de 12%", () => {
    expect(JOY_RADIUS).toBe(56);
    expect(DEAD_ZONE).toBe(0.12);
  });

  it("parado no centro ou dentro da zona morta, não anda", () => {
    expect(at(0, 0).keys).toEqual(NO_KEYS);
    const inside = JOY_RADIUS * DEAD_ZONE - 1;
    expect(at(inside, 0).keys).toEqual(NO_KEYS);
    expect(at(0, -inside).keys).toEqual(NO_KEYS);
  });

  it("logo depois da zona morta já anda", () => {
    const out = JOY_RADIUS * DEAD_ZONE + 1;
    expect(at(out, 0).keys).toEqual({ ...NO_KEYS, right: true });
  });

  it("8 direções, como as teclas", () => {
    const r = 40;
    const d = r / Math.SQRT2;
    expect(at(r, 0).keys).toEqual({ ...NO_KEYS, right: true });
    expect(at(-r, 0).keys).toEqual({ ...NO_KEYS, left: true });
    expect(at(0, -r).keys).toEqual({ ...NO_KEYS, up: true });
    expect(at(0, r).keys).toEqual({ ...NO_KEYS, down: true });
    expect(at(d, -d).keys).toEqual({ ...NO_KEYS, up: true, right: true });
    expect(at(-d, -d).keys).toEqual({ ...NO_KEYS, up: true, left: true });
    expect(at(d, d).keys).toEqual({ ...NO_KEYS, down: true, right: true });
    expect(at(-d, d).keys).toEqual({ ...NO_KEYS, down: true, left: true });
  });

  it("cada direção vale num setor de 45°: um pouco torto ainda é reto", () => {
    // 20° acima da horizontal: ainda direita (o setor da direita vai até 22,5°).
    const a = (20 * Math.PI) / 180;
    expect(at(Math.cos(a) * 40, -Math.sin(a) * 40).keys).toEqual({ ...NO_KEYS, right: true });
    // 25°: já é diagonal.
    const b = (25 * Math.PI) / 180;
    expect(at(Math.cos(b) * 40, -Math.sin(b) * 40).keys).toEqual({ ...NO_KEYS, right: true, up: true });
  });

  it("o pino para na borda quando o dedo passa do raio, mas a direção continua", () => {
    const s = at(200, 0);
    expect(s.knob).toEqual({ x: JOY_RADIUS, y: 0 });
    expect(s.keys).toEqual({ ...NO_KEYS, right: true });
    const diag = at(300, 300);
    expect(Math.hypot(diag.knob.x, diag.knob.y)).toBeCloseTo(JOY_RADIUS);
  });

  it("vetor de -1 a 1, proporcional até o raio", () => {
    expect(at(28, 0).vector.x).toBeCloseTo(0.5);
    expect(at(0, -200).vector).toEqual({ x: 0, y: -1 });
  });
});

describe("mergeKeys", () => {
  it("teclado e joystick somam as direções no mesmo velocityFor", () => {
    const teclado = { ...NO_KEYS, up: true };
    const stick = { ...NO_KEYS, right: true };
    const v = velocityFor(mergeKeys(teclado, stick), 100);
    expect(v.vx).toBeCloseTo(100 / Math.SQRT2);
    expect(v.vy).toBeCloseTo(-100 / Math.SQRT2);
  });

  it("só o joystick já anda com a velocidade inteira", () => {
    expect(velocityFor(mergeKeys(NO_KEYS, { ...NO_KEYS, left: true }), 120)).toEqual({ vx: -120, vy: 0 });
  });
});

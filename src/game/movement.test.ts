import { describe, expect, it } from "vitest";
import { animFor, SIT_AFTER_MS, speedFor, velocityFor } from "./movement";

const none = { up: false, down: false, left: false, right: false };

describe("velocidade pela Agilidade (spec 001)", () => {
  it("80 + Agilidade × 1,2 px/s", () => {
    expect(speedFor(35)).toBeCloseTo(122);
    expect(speedFor(60)).toBeCloseTo(152);
    expect(speedFor(95)).toBeCloseTo(194);
  });
});

describe("velocityFor", () => {
  it("parado sem teclas", () => {
    expect(velocityFor(none, 100)).toEqual({ vx: 0, vy: 0 });
  });

  it("anda nas 4 direções na velocidade cheia", () => {
    expect(velocityFor({ ...none, right: true }, 100)).toEqual({ vx: 100, vy: 0 });
    expect(velocityFor({ ...none, left: true }, 100)).toEqual({ vx: -100, vy: 0 });
    expect(velocityFor({ ...none, up: true }, 100)).toEqual({ vx: 0, vy: -100 });
    expect(velocityFor({ ...none, down: true }, 100)).toEqual({ vx: 0, vy: 100 });
  });

  it("normaliza a diagonal", () => {
    const v = velocityFor({ ...none, up: true, right: true }, 100);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(100);
    expect(v.vx).toBeGreaterThan(0);
    expect(v.vy).toBeLessThan(0);
  });

  it("teclas opostas se anulam", () => {
    expect(velocityFor({ ...none, left: true, right: true }, 100)).toEqual({ vx: 0, vy: 0 });
  });
});

describe("animFor", () => {
  it("escolhe a corrida pela direção, com a horizontal valendo na diagonal", () => {
    expect(animFor(1, 0, 0)).toBe("run_right");
    expect(animFor(-1, 0, 0)).toBe("run_left");
    expect(animFor(0, -1, 0)).toBe("run_up");
    expect(animFor(0, 1, 0)).toBe("run_down");
    expect(animFor(-1, 1, 0)).toBe("run_left");
  });

  it("em pé parado e sentado depois de 3 s", () => {
    expect(animFor(0, 0, 0)).toBe("stand");
    expect(animFor(0, 0, SIT_AFTER_MS - 1)).toBe("stand");
    expect(animFor(0, 0, SIT_AFTER_MS)).toBe("sit");
  });
});

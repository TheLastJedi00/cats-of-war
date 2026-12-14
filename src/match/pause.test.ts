import { describe, expect, it } from "vitest";
import { pausableClock } from "./pause";

describe("pausableClock (spec 018)", () => {
  function fake(start = 1000) {
    let t = start;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  }

  it("segue o relógio de base enquanto não pausa", () => {
    const base = fake();
    const c = pausableClock(base.now);
    expect(c.now()).toBe(1000);
    base.advance(500);
    expect(c.now()).toBe(1500);
  });

  it("parado não avança", () => {
    const base = fake();
    const c = pausableClock(base.now);
    base.advance(200);
    c.pause();
    expect(c.paused).toBe(true);
    base.advance(5000);
    expect(c.now()).toBe(1200);
  });

  it("ao retomar continua de onde parou", () => {
    const base = fake();
    const c = pausableClock(base.now);
    c.pause();
    base.advance(3000);
    c.resume();
    expect(c.paused).toBe(false);
    expect(c.now()).toBe(1000);
    base.advance(100);
    expect(c.now()).toBe(1100);
  });

  it("várias pausas somam", () => {
    const base = fake();
    const c = pausableClock(base.now);
    c.pause();
    base.advance(1000);
    c.resume();
    base.advance(50);
    c.pause();
    base.advance(2000);
    c.resume();
    expect(c.now()).toBe(1050);
  });

  it("pausar ou retomar duas vezes não muda nada", () => {
    const base = fake();
    const c = pausableClock(base.now);
    c.pause();
    base.advance(100);
    c.pause();
    base.advance(100);
    c.resume();
    c.resume();
    expect(c.now()).toBe(1000);
  });
});

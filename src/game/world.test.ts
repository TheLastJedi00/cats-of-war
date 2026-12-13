import { describe, expect, it } from "vitest";
import { PROPS } from "./world";

describe("obstáculos da praça", () => {
  it("banco, caixote e arbusto são baixos: dá para saltar por cima", () => {
    expect([PROPS.bench.low, PROPS.crate.low, PROPS.bush.low]).toEqual([true, true, true]);
  });

  it("barraca e poste são altos: bloqueiam mesmo no salto", () => {
    expect([PROPS.stall.low, PROPS.lamp.low]).toEqual([false, false]);
  });
});

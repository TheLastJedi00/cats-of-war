import { describe, expect, it } from "vitest";
import { CHARACTERS } from "../../data/characters";
import { EYE_COLOR, eyeMask } from "./eyes";

describe("olhos acesos (spec 028)", () => {
  it("todo gato jogável tem a cor do olho", () => {
    for (const c of CHARACTERS) expect(EYE_COLOR[c.id], c.id).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("a máscara guarda só os pixels da cor do olho, opacos", () => {
    const px = [
      [0x8b, 0xd1, 0x4a, 255], // olho do Chico
      [0x55, 0x54, 0x6a, 255], // pelo
      [0x8b, 0xd1, 0x4a, 0], // olho transparente
    ];
    const src = new Uint8ClampedArray(px.flat());
    const out = eyeMask(src, "#8bd14a");
    expect([...out.slice(0, 4)]).toEqual([0x8b, 0xd1, 0x4a, 255]);
    expect(out[7]).toBe(0);
    expect(out[11]).toBe(0);
  });
});

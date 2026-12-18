import { describe, expect, it } from "vitest";
import { FOCUS, focusAmount, focusRadii } from "./focus";

describe("blur em volta do gato (fix 029)", () => {
  const W = 1450;
  const H = 750;

  it("nada de blur dentro do raio nítido (o gato e a área em volta)", () => {
    expect(focusAmount(0, W, H)).toBe(0);
    expect(focusAmount(FOCUS.sharp * H - 1, W, H)).toBe(0);
  });

  it("blur máximo a partir do fim da rampa", () => {
    const { r1 } = focusRadii(W, H);
    expect(focusAmount(r1, W, H)).toBe(1);
    expect(focusAmount(r1 + 500, W, H)).toBe(1);
  });

  it("cresce sem saltos na rampa", () => {
    const { r0, r1 } = focusRadii(W, H);
    let prev = 0;
    for (let d = r0; d <= r1; d += 4) {
      const a = focusAmount(d, W, H);
      expect(a).toBeGreaterThanOrEqual(prev);
      expect(a - prev).toBeLessThan(0.05);
      prev = a;
    }
  });

  it("o gato fora do centro da tela (câmera presa no canto) continua nítido: a conta é pela distância até ele", () => {
    // Gato a 100 px do canto: o próprio gato e a 200 px dele, sem blur.
    expect(focusAmount(0, W, H)).toBe(0);
    expect(focusAmount(200, W, H)).toBe(0);
  });
});

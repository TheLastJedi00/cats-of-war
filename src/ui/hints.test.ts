import { describe, expect, it } from "vitest";
import { hintFor } from "./hints";

describe("hintFor", () => {
  it("no computador, as teclas de sempre", () => {
    expect(hintFor("lobby", false)).toMatch(/WASD/);
    expect(hintFor("training", false)).toMatch(/J K L I/);
    expect(hintFor("match", false)).toMatch(/Espaço salta/);
  });

  it("no toque, nenhuma tecla: arrastar no lado esquerdo", () => {
    for (const s of ["lobby", "training", "match"] as const) {
      expect(hintFor(s, true)).toMatch(/Arraste no lado esquerdo para andar/);
      expect(hintFor(s, true)).not.toMatch(/WASD|Espaço|Esc|J K L I/);
    }
  });

  it("no treino e na partida, lembra onde ficam os golpes", () => {
    expect(hintFor("training", true)).toMatch(/golpes e salto à direita/);
    expect(hintFor("match", true)).toMatch(/golpes e salto à direita/);
  });
});

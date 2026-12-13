import { describe, expect, it } from "vitest";
import { isPortrait, shouldAskRotate } from "./rotate";

describe("aviso de girar o aparelho (spec 012)", () => {
  it("pede para girar só em tela de toque com o aparelho em pé", () => {
    expect(shouldAskRotate({ coarse: true, orientationType: "portrait-primary" })).toBe(true);
    expect(shouldAskRotate({ coarse: true, orientationType: "portrait-secondary" })).toBe(true);
    expect(shouldAskRotate({ coarse: true, orientationType: "landscape-primary" })).toBe(false);
    expect(shouldAskRotate({ coarse: false, orientationType: "portrait-primary" })).toBe(false);
  });

  it("usa a orientação do aparelho, não o formato da janela: o teclado aberto na tela deitada não dispara o aviso", () => {
    // Celular deitado com o teclado aberto: a janela fica mais alta que larga, mas o aparelho está deitado.
    expect(shouldAskRotate({ coarse: true, orientationType: "landscape-secondary", width: 800, height: 300 })).toBe(false);
  });

  it("sem screen.orientation, usa window.orientation (0 e 180 são em pé) e por último o formato da janela", () => {
    expect(isPortrait({ angle: 0 })).toBe(true);
    expect(isPortrait({ angle: 180 })).toBe(true);
    expect(isPortrait({ angle: 90 })).toBe(false);
    expect(isPortrait({ angle: -90 })).toBe(false);
    expect(isPortrait({ width: 390, height: 844 })).toBe(true);
    expect(isPortrait({ width: 844, height: 390 })).toBe(false);
    expect(shouldAskRotate({ coarse: true, angle: 0 })).toBe(true);
  });
});

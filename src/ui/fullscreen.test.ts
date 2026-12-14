import { describe, expect, it } from "vitest";
import { canOfferFullscreen, fullscreenLabel } from "./fullscreen";

const base = { api: true, coarse: true, standalone: false, capacitor: false };

describe("botão Tela cheia (spec 014)", () => {
  it("aparece no navegador de toque que tem a API de tela cheia (Chrome no Android)", () => {
    expect(canOfferFullscreen(base)).toBe(true);
  });

  it("some sem a API: o Safari do iPhone não deixa uma página ocupar a tela", () => {
    expect(canOfferFullscreen({ ...base, api: false })).toBe(false);
  });

  it("some no app instalado e no APK, que já abrem em tela cheia", () => {
    expect(canOfferFullscreen({ ...base, standalone: true })).toBe(false);
    expect(canOfferFullscreen({ ...base, capacitor: true })).toBe(false);
  });

  it("some no computador: lá não há barra de endereço comendo a tela do jogo", () => {
    expect(canOfferFullscreen({ ...base, coarse: false })).toBe(false);
  });

  it("o texto do botão diz o que o toque faz", () => {
    expect(fullscreenLabel(false)).toBe("Tela cheia");
    expect(fullscreenLabel(true)).toBe("Sair da tela cheia");
  });
});

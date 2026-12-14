import { describe, expect, it } from "vitest";
import { canOfferFullscreen, fullscreenLabel, shouldInviteFullscreen, shouldShowFullscreenFab } from "./fullscreen";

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

describe("convite para tela cheia ao abrir o jogo (spec 015)", () => {
  const ready = { offered: true, fullscreen: false, portrait: false, answered: false };

  it("aparece no celular deitado com a tela cheia disponível e ainda sem resposta", () => {
    expect(shouldInviteFullscreen(ready)).toBe(true);
  });

  it("espera o aviso de girar: com o aparelho em pé não aparece", () => {
    expect(shouldInviteFullscreen({ ...ready, portrait: true })).toBe(false);
  });

  it("não aparece onde o botão Tela cheia não aparece (computador, iPhone, app instalado, APK)", () => {
    expect(shouldInviteFullscreen({ ...ready, offered: false })).toBe(false);
  });

  it("não aparece com a tela cheia já ligada nem depois de respondido", () => {
    expect(shouldInviteFullscreen({ ...ready, fullscreen: true })).toBe(false);
    expect(shouldInviteFullscreen({ ...ready, answered: true })).toBe(false);
  });
});

describe("botão Tela cheia em destaque (spec 016)", () => {
  const fab = { offered: true, fullscreen: false, rotateOpen: false, inviteOpen: false };

  it("aparece em qualquer tela quando a tela cheia é oferecida e está desligada", () => {
    expect(shouldShowFullscreenFab(fab)).toBe(true);
  });

  it("some com a tela cheia ligada", () => {
    expect(shouldShowFullscreenFab({ ...fab, fullscreen: true })).toBe(false);
  });

  it("some onde a tela cheia não é oferecida (computador, iPhone, app instalado, APK)", () => {
    for (const env of [{ ...base, coarse: false }, { ...base, api: false }, { ...base, standalone: true }, { ...base, capacitor: true }]) {
      expect(shouldShowFullscreenFab({ ...fab, offered: canOfferFullscreen(env) })).toBe(false);
    }
  });

  it("fica escondido enquanto o aviso de girar ou o convite estão abertos", () => {
    expect(shouldShowFullscreenFab({ ...fab, rotateOpen: true })).toBe(false);
    expect(shouldShowFullscreenFab({ ...fab, inviteOpen: true })).toBe(false);
  });
});

describe("botão Tela cheia nas telas de jogo (spec 018)", () => {
  it("não flutua por cima do jogo: nas telas com HUD a tela cheia fica no menu ☰", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const css = readFileSync(resolve(__dirname, "../styles/components.css"), "utf8");
    expect(css).toMatch(/body:has\(\.lobby__hud\) \.fs-fab \{\s*display: none;/);
  });
});

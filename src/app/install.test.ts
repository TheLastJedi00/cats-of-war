import { describe, expect, it, vi } from "vitest";
import { InstallPrompt, installState, isIos, isStandalone } from "./install";

const base = { standalone: false, capacitor: false, hasPrompt: false, ios: false, installed: false };

describe("instalar como app (spec 012)", () => {
  it("esconde o item quando já roda instalado, no APK ou sem suporte", () => {
    expect(installState({ ...base, standalone: true, hasPrompt: true })).toBe("hidden");
    expect(installState({ ...base, capacitor: true, hasPrompt: true })).toBe("hidden");
    expect(installState({ ...base, installed: true, hasPrompt: true })).toBe("hidden");
    expect(installState(base)).toBe("hidden");
  });

  it("usa o pedido nativo quando o navegador oferece; no iOS mostra o passo a passo", () => {
    expect(installState({ ...base, hasPrompt: true })).toBe("prompt");
    expect(installState({ ...base, ios: true })).toBe("ios-guide");
    expect(installState({ ...base, ios: true, standalone: true })).toBe("hidden");
  });

  it("reconhece iPhone, iPad e o iPad que se passa por Mac", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIos("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe(false);
  });

  it("guarda o beforeinstallprompt, abre o pedido e some depois de instalado", async () => {
    const target = new EventTarget();
    const p = new InstallPrompt(target, () => ({ standalone: false, capacitor: false, ios: false }));
    const seen = vi.fn();
    p.onChange(seen);
    expect(p.state).toBe("hidden");

    const ev = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: "accepted" as const }),
    });
    target.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(p.state).toBe("prompt");
    expect(seen).toHaveBeenLastCalledWith("prompt");

    await expect(p.prompt()).resolves.toBe("accepted");
    expect(ev.prompt).toHaveBeenCalledTimes(1);
    // O pedido só vale uma vez.
    expect(p.state).toBe("hidden");

    target.dispatchEvent(new Event("appinstalled"));
    expect(p.state).toBe("hidden");
  });

  it("sem pedido guardado, prompt() não faz nada", async () => {
    const p = new InstallPrompt(new EventTarget(), () => ({ standalone: false, capacitor: false, ios: true }));
    expect(p.state).toBe("ios-guide");
    await expect(p.prompt()).resolves.toBeNull();
  });
});

describe("app instalado x tela cheia do navegador (spec 015)", () => {
  const base = { standaloneMode: false, fullscreenMode: false, iosStandalone: false, pageFullscreen: false };

  it("o app instalado abre em tela cheia pelo manifesto: conta como instalado", () => {
    expect(isStandalone({ ...base, fullscreenMode: true })).toBe(true);
    expect(isStandalone({ ...base, standaloneMode: true })).toBe(true);
    expect(isStandalone({ ...base, iosStandalone: true })).toBe(true);
  });

  it("a tela cheia ligada pelo botão no navegador não conta como app instalado", () => {
    expect(isStandalone({ ...base, fullscreenMode: true, pageFullscreen: true })).toBe(false);
  });

  it("no navegador comum não é app instalado", () => {
    expect(isStandalone(base)).toBe(false);
  });
});

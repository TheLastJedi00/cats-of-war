import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameMenuOptions } from "./GameMenu";

const played: string[] = [];
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (played.push(id), null),
}));
const { GameMenu } = await import("./GameMenu");
const { uiSoundFor } = await import("./uiSound");
const { graphics } = await import("../game/hd/quality");

// jsdom não tem WebGL: sem isto o nível padrão seria Baixo (spec 028).
beforeEach(() => graphics().set("alto"));

function setup(extra: Partial<GameMenuOptions> = {}) {
  const onExit = vi.fn();
  const onOpen = vi.fn();
  const onClose = vi.fn();
  const menu = GameMenu({ exitLabel: "Sair do treino", onExit, onOpen, onClose, ...extra });
  document.body.append(menu.button);
  return { menu, onExit, onOpen, onClose };
}
const panel = () => document.querySelector<HTMLElement>(".game-menu");
const labels = () => [...panel()!.querySelectorAll("button")].map((b) => b.textContent);
const press = (key: string) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const byText = (t: string) => [...panel()!.querySelectorAll("button")].find((b) => b.textContent === t)!;

afterEach(() => {
  played.length = 0;
  document.body.innerHTML = "";
});

describe("GameMenu (spec 018)", () => {
  it("começa fechado, com um botão de ícone que tem nome para o leitor de tela", () => {
    const { menu } = setup();
    expect(panel()).toBeNull();
    expect(menu.button.getAttribute("aria-label")).toBe("Menu");
    expect(menu.button.getAttribute("aria-expanded")).toBe("false");
    expect(menu.button.querySelector(".icon--menu")).not.toBeNull();
    menu.destroy();
  });

  it("o ☰ abre e fecha, avisando onOpen e onClose", () => {
    const { menu, onOpen, onClose } = setup();
    menu.button.click();
    expect(panel()).not.toBeNull();
    expect(menu.isOpen()).toBe(true);
    expect(menu.button.getAttribute("aria-expanded")).toBe("true");
    expect(onOpen).toHaveBeenCalledTimes(1);
    menu.button.click();
    expect(panel()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    menu.destroy();
  });

  it("Continuar fecha", () => {
    const { menu, onClose } = setup();
    menu.open();
    byText("Continuar").click();
    expect(panel()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    menu.destroy();
  });

  it("Esc abre e fecha", () => {
    const { menu } = setup();
    press("Escape");
    expect(menu.isOpen()).toBe(true);
    press("Escape");
    expect(menu.isOpen()).toBe(false);
    menu.destroy();
  });

  it("Esc não abre o menu por cima de outro modal", () => {
    const { menu } = setup();
    document.body.append(Object.assign(document.createElement("div"), { className: "overlay" }));
    press("Escape");
    expect(menu.isOpen()).toBe(false);
    menu.destroy();
  });

  it("tocar fora do painel fecha; tocar no painel não", () => {
    const { menu } = setup();
    menu.open();
    panel()!.click();
    expect(menu.isOpen()).toBe(true);
    (document.querySelector(".overlay") as HTMLElement).click();
    expect(menu.isOpen()).toBe(false);
    menu.destroy();
  });

  it("mostra Continuar, Música, Efeitos, Gráficos e, por último, a saída da tela (specs 021 e 028)", () => {
    const { menu } = setup();
    menu.open();
    const l = labels();
    expect(l[0]).toBe("Continuar");
    expect(l[1]).toBe("Música: On");
    expect(l[2]).toBe("Efeitos: On");
    // Spec 028: nível de gráficos, aplicado na hora na cena aberta.
    expect(l[3]).toBe("Gráficos: Alto");
    expect(l.some((t) => t?.startsWith("Som:"))).toBe(false);
    expect(l.at(-1)).toBe("Sair do treino");
    expect(l).not.toContain("Hordas");
    menu.destroy();
  });

  it("Hordas só aparece quando a tela passa a ação, e fecha o menu", () => {
    const hordes = vi.fn();
    const { menu } = setup({ hordes });
    menu.open();
    byText("Hordas").click();
    expect(hordes).toHaveBeenCalledTimes(1);
    expect(menu.isOpen()).toBe(false);
    menu.destroy();
  });

  it("trocar a música ou os efeitos não fecha o menu", () => {
    const { menu } = setup();
    menu.open();
    for (const name of ["Música:", "Efeitos:"]) {
      const b = [...panel()!.querySelectorAll("button")].find((x) => x.textContent?.startsWith(name))!;
      b.click();
      expect(menu.isOpen()).toBe(true);
      b.click(); // volta ao estado de antes, para os outros testes
    }
    menu.destroy();
  });

  it("o item de sair fecha e chama a saída", () => {
    const { menu, onExit } = setup();
    menu.open();
    byText("Sair do treino").click();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(menu.isOpen()).toBe(false);
    menu.destroy();
  });

  it("mostra o aviso quando a tela passa um (multiplayer)", () => {
    const { menu } = setup({ note: "A partida continua enquanto o menu está aberto." });
    menu.open();
    expect(panel()!.textContent).toContain("A partida continua");
    menu.destroy();
  });

  it("destroy fecha e para de ouvir o Esc", () => {
    const { menu, onClose } = setup();
    menu.open();
    menu.destroy();
    expect(panel()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    press("Escape");
    expect(panel()).toBeNull();
  });
});

describe("GameMenu com som (spec 019)", () => {
  it("o ☰ toca confirmar quando abre e voltar quando fecha", () => {
    const { menu } = setup();
    expect(uiSoundFor(menu.button)).toBe("ui_confirm");
    menu.open();
    expect(uiSoundFor(menu.button)).toBe("ui_back");
    menu.close();
    expect(uiSoundFor(menu.button)).toBe("ui_confirm");
    menu.destroy();
  });

  it("Continuar toca voltar, a saída toca perigo, Música, Efeitos e Tela cheia tocam o próprio som", () => {
    const { menu } = setup({ hordes: () => undefined });
    menu.open();
    expect(uiSoundFor(byText("Continuar"))).toBe("ui_back");
    expect(uiSoundFor(byText("Hordas"))).toBe("ui_confirm");
    expect(uiSoundFor(byText("Sair do treino"))).toBe("ui_danger");
    const toggles = [...panel()!.querySelectorAll("[aria-pressed]")];
    expect(toggles).toHaveLength(2);
    toggles.forEach((t) => expect(uiSoundFor(t)).toBeNull());
    menu.destroy();
  });

  it("Esc que abre toca confirmar; Esc e toque fora que fecham tocam voltar", () => {
    const { menu } = setup();
    press("Escape");
    expect(played).toEqual(["ui_confirm"]);
    press("Escape");
    expect(played).toEqual(["ui_confirm", "ui_back"]);
    menu.open();
    played.length = 0;
    (document.querySelector(".overlay") as HTMLElement).click();
    expect(played).toEqual(["ui_back"]);
    menu.destroy();
  });

  it("fechar pelo ☰, por Continuar ou por destroy() não toca de novo (o ouvinte global já tocou)", () => {
    const { menu } = setup();
    menu.open();
    menu.button.click();
    menu.open();
    byText("Continuar").click();
    menu.open();
    menu.destroy();
    expect(played).toEqual([]);
  });
});

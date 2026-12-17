import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InstallState } from "../app/install";

const played: string[] = [];
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (played.push(id), null),
  playToggleSound: () => null,
}));
const { OptionsMenu } = await import("./OptionsMenu");
const { uiSoundFor } = await import("./uiSound");
const { graphics } = await import("../game/hd/quality");

// jsdom não tem WebGL: sem isto o nível padrão seria Baixo (spec 028).
beforeEach(() => graphics().set("alto"));

function fakeInstall(state: InstallState) {
  const listeners = new Set<(s: InstallState) => void>();
  return {
    state,
    prompt: vi.fn(async () => "accepted" as const),
    onChange: (cb: (s: InstallState) => void) => (listeners.add(cb), () => listeners.delete(cb)),
    set(s: InstallState) {
      this.state = s;
      listeners.forEach((cb) => cb(s));
    },
  };
}

function fakeAccount() {
  return {
    user: () => ({ id: "u1", email: "gato@cats.test", username: "Gato" }),
    providers: () => ({ password: true, google: false }),
    onChange: vi.fn(() => () => {}),
    changePassword: vi.fn(),
    createPassword: vi.fn(),
    changeEmail: vi.fn(),
    linkGoogle: vi.fn(),
  };
}

function setup(state: InstallState = "prompt", account: ReturnType<typeof fakeAccount> | null = null) {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const install = fakeInstall(state);
  const onSignOut = vi.fn();
  const onClose = vi.fn();
  const menu = OptionsMenu({ install, onSignOut, onClose, account });
  return { menu, install, onSignOut, onClose, opener };
}

const panel = () => document.querySelector<HTMLElement>(".options");
const visible = () => [...panel()!.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.hidden);
const titles = () => visible().map((b) => b.querySelector("b")?.textContent ?? b.querySelector(".btn__label")?.textContent ?? b.textContent);
const byTitle = (t: string) => visible().find((b) => (b.querySelector("b")?.textContent ?? b.textContent)?.startsWith(t))!;
const press = (key: string, target: EventTarget = document.activeElement ?? document) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  played.length = 0;
  document.body.innerHTML = "";
});

describe("OptionsMenu (spec 021)", () => {
  it("abre um modal Opções com Instalar, Música, Efeitos, Gráficos, Sair da conta e Voltar, nessa ordem", () => {
    setup();
    expect(panel()!.getAttribute("aria-label")).toBe("Opções");
    expect(panel()!.querySelector("h2")!.textContent).toBe("Opções");
    expect(titles()).toEqual(["Instalar app (Experimental)", "Música: On", "Efeitos sonoros: On", "Gráficos: Alto", "Sair da conta", "Voltar"]);
  });

  it("com conta logada, Conta aparece antes de Sair da conta (spec 026)", () => {
    setup("prompt", fakeAccount());
    expect(titles()).toEqual(["Instalar app (Experimental)", "Música: On", "Efeitos sonoros: On", "Gráficos: Alto", "Conta", "Sair da conta", "Voltar"]);
    expect(byTitle("Conta").textContent).toContain("Senha, e-mail e Google.");
  });

  it("Conta abre o modal Conta por cima; Voltar dele volta para as Opções", () => {
    setup("prompt", fakeAccount());
    const item = byTitle("Conta");
    item.focus();
    item.click();
    const account = document.querySelector<HTMLElement>(".overlay__panel[aria-label='Conta']")!;
    expect(account.textContent).toContain("Alterar senha");
    [...account.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Voltar")!.click();
    expect(document.querySelector(".overlay__panel[aria-label='Conta']")).toBeNull();
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(item);
  });

  it("fechar as Opções por fora fecha a Conta junto", () => {
    const { menu } = setup("prompt", fakeAccount());
    byTitle("Conta").click();
    menu.close();
    expect(document.querySelectorAll(".overlay")).toHaveLength(0);
  });

  it("cada item tem uma dica", () => {
    setup();
    expect(byTitle("Instalar").textContent).toContain("Atalho na tela inicial");
    expect(byTitle("Música").textContent).toContain("Música do menu e das partidas.");
    expect(byTitle("Efeitos").textContent).toContain("Golpes, mobs e sons dos botões.");
  });

  it("Instalar some quando não dá para instalar, e aparece quando passa a dar", () => {
    const { install } = setup("hidden");
    expect(titles()[0]).toBe("Música: On");
    install.set("prompt");
    expect(titles()[0]).toBe("Instalar app (Experimental)");
    install.set("hidden");
    expect(titles()[0]).toBe("Música: On");
  });

  it("Instalar abre o pedido nativo", () => {
    const { install } = setup("prompt");
    byTitle("Instalar").click();
    expect(install.prompt).toHaveBeenCalledTimes(1);
  });

  it("no iPhone, Instalar abre o passo a passo por cima, e Entendi volta para as Opções", async () => {
    setup("ios-guide");
    const item = byTitle("Instalar");
    item.focus();
    item.click();
    expect(document.body.textContent).toContain("Adicionar à Tela de Início");
    const ok = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Entendi")!;
    ok.click();
    expect(document.body.textContent).not.toContain("Adicionar à Tela de Início");
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(item);
  });

  it("Música e Efeitos trocam sem fechar e o rótulo acompanha", () => {
    setup();
    const music = byTitle("Música");
    music.click();
    expect(music.querySelector("b")!.textContent).toBe("Música: Off");
    expect(music.getAttribute("aria-pressed")).toBe("false");
    music.click();
    expect(music.querySelector("b")!.textContent).toBe("Música: On");
    const fx = byTitle("Efeitos");
    fx.click();
    expect(fx.querySelector("b")!.textContent).toBe("Efeitos sonoros: Off");
    fx.click();
    expect(panel()).not.toBeNull();
  });

  it("Música e Efeitos tocam o próprio som (sem o global); Voltar toca voltar; Sair toca perigo", () => {
    setup();
    expect(uiSoundFor(byTitle("Música"))).toBeNull();
    expect(uiSoundFor(byTitle("Efeitos"))).toBeNull();
    expect(uiSoundFor(byTitle("Voltar"))).toBe("ui_back");
    expect(uiSoundFor(byTitle("Sair da conta"))).toBe("ui_danger");
  });

  it("Sair da conta pede confirmação e chama onSignOut", async () => {
    const { onSignOut } = setup();
    byTitle("Sair da conta").click();
    expect(document.body.textContent).toContain("Sair da conta?");
    const confirm = [...document.querySelectorAll<HTMLButtonElement>(".logout-confirm button")].find((b) => b.textContent?.includes("Sair da conta"))!;
    confirm.click();
    await tick();
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("Esc na confirmação de sair fecha só a confirmação", () => {
    setup();
    byTitle("Sair da conta").click();
    press("Escape", document);
    expect(document.body.textContent).not.toContain("Sair da conta?");
    expect(panel()).not.toBeNull();
    expect(played).toEqual(["ui_back"]);
  });

  it("Voltar fecha, avisa onClose e devolve o foco a quem abriu", () => {
    const { onClose, opener } = setup();
    byTitle("Voltar").click();
    expect(panel()).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(opener);
  });

  it("Esc e tocar fora fecham, tocando voltar", () => {
    setup();
    press("Escape", document);
    expect(panel()).toBeNull();
    expect(played).toEqual(["ui_back"]);
    played.length = 0;
    setup();
    (document.querySelector(".overlay") as HTMLElement).click();
    expect(panel()).toBeNull();
    expect(played).toEqual(["ui_back"]);
  });

  it("o foco começa no primeiro item e ↑/↓ passam pelos itens visíveis, dando a volta", async () => {
    setup("hidden");
    await tick();
    const items = visible();
    expect(document.activeElement).toBe(items[0]);
    press("ArrowDown");
    expect(document.activeElement).toBe(items[1]);
    press("ArrowUp");
    press("ArrowUp");
    expect(document.activeElement).toBe(items.at(-1));
  });

  it("close() fecha por fora e para de ouvir a instalação", () => {
    const { menu, install } = setup();
    menu.close();
    expect(panel()).toBeNull();
    expect(() => install.set("hidden")).not.toThrow();
  });
});

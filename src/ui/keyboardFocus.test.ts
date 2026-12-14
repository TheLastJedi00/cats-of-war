// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindKeyboardFocus, isTypingField } from "./keyboardFocus";

function setup(coarse = true) {
  document.body.innerHTML = `
    <input id="email" type="email" />
    <input id="pass" type="password" />
    <input id="check" type="checkbox" />
    <textarea id="text"></textarea>
    <button id="btn">ok</button>`;
  const viewport = new EventTarget();
  const win = {
    document,
    matchMedia: (q: string) => ({ matches: q === "(pointer: coarse)" ? coarse : false }),
    visualViewport: viewport,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  const scrolled: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("input, textarea, button")) {
    el.scrollIntoView = vi.fn(() => void scrolled.push(el.id));
  }
  const off = bindKeyboardFocus(win as unknown as Window);
  const focus = (id: string) => document.getElementById(id)!.focus();
  const keyboardOpens = () => viewport.dispatchEvent(new Event("resize"));
  return { off, focus, keyboardOpens, scrolled };
}

describe("isTypingField", () => {
  it("campos de digitar contam; checkbox e botão não", () => {
    document.body.innerHTML = `<input id="a" /><input id="b" type="email" /><textarea id="c"></textarea><input id="d" type="checkbox" /><button id="e"></button>`;
    const el = (id: string) => document.getElementById(id);
    expect(isTypingField(el("a"))).toBe(true);
    expect(isTypingField(el("b"))).toBe(true);
    expect(isTypingField(el("c"))).toBe(true);
    expect(isTypingField(el("d"))).toBe(false);
    expect(isTypingField(el("e"))).toBe(false);
    expect(isTypingField(null)).toBe(false);
  });
});

describe("bindKeyboardFocus", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("quando o teclado abre, rola o campo em foco para a vista", () => {
    const { focus, keyboardOpens, scrolled, off } = setup();
    focus("email");
    keyboardOpens();
    expect(scrolled).toContain("email");
    off();
  });

  it("rola mesmo se o navegador não avisar que o teclado abriu", () => {
    const { focus, scrolled, off } = setup();
    focus("pass");
    expect(scrolled).toEqual([]);
    vi.advanceTimersByTime(400);
    expect(scrolled).toEqual(["pass"]);
    off();
  });

  it("não mexe em botões e checkboxes", () => {
    const { focus, keyboardOpens, scrolled, off } = setup();
    focus("btn");
    focus("check");
    keyboardOpens();
    vi.advanceTimersByTime(400);
    expect(scrolled).toEqual([]);
    off();
  });

  it("sem tela de toque não faz nada (teclado físico não cobre a página)", () => {
    const { focus, keyboardOpens, scrolled, off } = setup(false);
    focus("email");
    keyboardOpens();
    vi.advanceTimersByTime(400);
    expect(scrolled).toEqual([]);
    off();
  });

  it("depois de desligado, não rola mais", () => {
    const { focus, keyboardOpens, scrolled, off } = setup();
    off();
    focus("text");
    keyboardOpens();
    vi.advanceTimersByTime(400);
    expect(scrolled).toEqual([]);
  });
});

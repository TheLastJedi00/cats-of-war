import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { h } from "./dom";
import { bindUiSounds, uiSoundFor } from "./uiSound";

afterEach(() => {
  document.body.innerHTML = "";
});

const mount = <T extends Element>(el: T): T => {
  document.body.append(el);
  return el;
};

describe("uiSoundFor (spec 019)", () => {
  it("todo botão toca confirmar por padrão", () => {
    expect(uiSoundFor(mount(Button({ label: "Jogar" })))).toBe("ui_confirm");
    expect(uiSoundFor(mount(h("button", { type: "button" }, "x")))).toBe("ui_confirm");
    expect(uiSoundFor(mount(h("div", { role: "button" }, "x")))).toBe("ui_confirm");
    expect(uiSoundFor(mount(h("a", { href: "#/dex" }, "x")))).toBe("ui_confirm");
  });

  it("a prop sfx do Button vira data-sfx e escolhe o som", () => {
    const back = mount(Button({ label: "Voltar", sfx: "back" }));
    expect(back.dataset.sfx).toBe("back");
    expect(uiSoundFor(back)).toBe("ui_back");
    expect(uiSoundFor(mount(Button({ label: "Sair", sfx: "danger" })))).toBe("ui_danger");
    expect(uiSoundFor(mount(Button({ label: "Som", sfx: "off" })))).toBeNull();
  });

  it("a variante danger toca perigo sem precisar de data-sfx; data-sfx vence a variante", () => {
    expect(uiSoundFor(mount(Button({ label: "Sair da conta", variant: "danger" })))).toBe("ui_danger");
    expect(uiSoundFor(mount(Button({ label: "x", variant: "danger", sfx: "back" })))).toBe("ui_back");
  });

  it("acha o botão a partir do texto ou ícone de dentro dele", () => {
    const b = mount(Button({ label: "Voltar", sfx: "back" }));
    expect(uiSoundFor(b.querySelector(".btn__label"))).toBe("ui_back");
  });

  it("data-sfx=off no botão ou num ancestral, botão desabilitado e o que não é botão ficam em silêncio", () => {
    const area = mount(h("main", { "data-sfx": "off" }, h("button", { type: "button", "data-sfx": "back" }, "x")));
    expect(uiSoundFor(area.querySelector("button"))).toBeNull();
    expect(uiSoundFor(mount(Button({ label: "x", disabled: true })))).toBeNull();
    expect(uiSoundFor(mount(h("button", { type: "button", "aria-disabled": "true" }, "x")))).toBeNull();
    expect(uiSoundFor(mount(h("p", {}, "texto")))).toBeNull();
    expect(uiSoundFor(null)).toBeNull();
  });
});

describe("bindUiSounds (spec 019)", () => {
  const setup = () => {
    const play = vi.fn();
    const off = bindUiSounds(document, play);
    return { play, off };
  };
  const arrow = (el: Element, key = "ArrowDown") => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

  it("um clique toca o som do botão uma vez, com volume baixo; clique no texto de dentro também", () => {
    const { play, off } = setup();
    const b = mount(Button({ label: "Voltar", sfx: "back" }));
    b.click();
    expect(play).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledWith("ui_back");
    b.querySelector<HTMLElement>(".btn__label")!.click();
    expect(play).toHaveBeenCalledTimes(2);
    off();
  });

  it("toca mesmo se o botão parar a propagação ou sair da tela no clique", () => {
    const { play, off } = setup();
    const b = mount(Button({ label: "Jogar", onClick: (e) => (e.stopPropagation(), b.remove()) }));
    b.click();
    expect(play).toHaveBeenCalledWith("ui_confirm");
    off();
  });

  it("botão de golpe (data-sfx=off) e clique fora de botão não tocam; desligado, nada toca", () => {
    const { play, off } = setup();
    mount(h("button", { type: "button", "data-sfx": "off" }, "Patada")).click();
    mount(h("p", {}, "texto")).click();
    expect(play).not.toHaveBeenCalled();
    off();
    mount(Button({ label: "Jogar" })).click();
    expect(play).not.toHaveBeenCalled();
  });

  it("seta que leva o foco para outro botão toca o cursor", async () => {
    vi.useFakeTimers();
    const { play, off } = setup();
    const list = mount(h("div", {}, Button({ label: "Jogar" }), Button({ label: "Dex" })));
    const [a, b] = list.querySelectorAll("button");
    list.addEventListener("keydown", () => b.focus());
    a.focus();
    arrow(a);
    vi.runAllTimers();
    expect(play).toHaveBeenCalledWith("ui_cursor");
    off();
    vi.useRealTimers();
  });

  it("seta sem mudar o foco (andar com o gato) e foco pelo mouse não tocam", () => {
    vi.useFakeTimers();
    const { play, off } = setup();
    const a = mount(Button({ label: "Jogar" }));
    const b = mount(Button({ label: "Dex" }));
    a.focus();
    arrow(a);
    arrow(document.body, "ArrowLeft");
    vi.runAllTimers();
    b.dispatchEvent(new MouseEvent("mouseenter"));
    b.focus();
    vi.runAllTimers();
    expect(play).not.toHaveBeenCalled();
    off();
    vi.useRealTimers();
  });

  it("seta que leva o foco para um botão sem som (data-sfx=off) ou para fora de botão não toca", () => {
    vi.useFakeTimers();
    const { play, off } = setup();
    const a = mount(Button({ label: "Jogar" }));
    const mute = mount(h("button", { type: "button", "data-sfx": "off" }, "x"));
    const input = mount(h("input", { type: "text" }));
    a.focus();
    a.addEventListener("keydown", () => mute.focus(), { once: true });
    arrow(a);
    vi.runAllTimers();
    mute.addEventListener("keydown", () => input.focus(), { once: true });
    arrow(mute);
    vi.runAllTimers();
    expect(play).not.toHaveBeenCalled();
    off();
    vi.useRealTimers();
  });
});

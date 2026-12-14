import { afterEach, describe, expect, it } from "vitest";
import { Button } from "./Button";
import { h } from "./dom";
import { uiSoundFor } from "./uiSound";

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

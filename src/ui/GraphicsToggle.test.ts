import { describe, expect, it } from "vitest";
import { GraphicsSetting } from "../game/hd/quality";
import { GraphicsToggle } from "./GraphicsToggle";

const setting = () => new GraphicsSetting({ storage: null, env: () => ({ webgl: true, coarse: false }) });
const label = (el: HTMLElement) => el.querySelector(".btn__label")?.textContent;

describe("GraphicsToggle (spec 028)", () => {
  it("mostra o nível e troca Alto → Médio → Baixo → Alto a cada clique", () => {
    const s = setting();
    const t = GraphicsToggle(s);
    expect(label(t.el)).toBe("Gráficos: Alto");
    t.el.click();
    expect(s.level).toBe("medio");
    expect(label(t.el)).toBe("Gráficos: Médio");
    t.el.click();
    expect(label(t.el)).toBe("Gráficos: Baixo");
    t.el.click();
    expect(label(t.el)).toBe("Gráficos: Alto");
    t.destroy();
  });

  it("acompanha a troca feita em outro lugar (queda automática, outro menu)", () => {
    const s = setting();
    const t = GraphicsToggle(s);
    s.autoLower();
    expect(label(t.el)).toBe("Gráficos: Médio");
    t.destroy();
    s.set("baixo");
    expect(label(t.el)).toBe("Gráficos: Médio");
  });
});

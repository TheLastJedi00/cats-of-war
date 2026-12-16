import { describe, expect, it } from "vitest";
import { CatStatus, type CatStatusView } from "./CatStatus";

const view = (o: Partial<CatStatusView> = {}): CatStatusView => ({ hp: 500, maxHp: 690, shield: 0, energy: 10, embalo: 0, camo: false, invisible: false, muralha: false, hyper: false, ...o });

describe("painel do gato (spec 027)", () => {
  it("Cabral mostra os acúmulos de Fúria e o Surto", () => {
    const s = CatStatus("cabral");
    const root = document.createElement("div");
    root.append(...s.els);
    expect(root.textContent).toContain("Fúria");
    s.update(view({ fury: 3 }));
    expect(root.querySelectorAll(".training__pips--fury i.is-on")).toHaveLength(3);
    s.update(view({ fury: 5, surto: true }));
    expect(root.querySelector(".training__pips--fury")?.classList.contains("is-hyper")).toBe(true);
  });

  it("Coraline mostra os filhotes em campo e itens no chão", () => {
    const s = CatStatus("coraline");
    const root = document.createElement("div");
    root.append(...s.els);
    s.update(view());
    expect(root.textContent).toContain("Ronronar ativo");
    s.update(view({ items: 1 }));
    expect(root.textContent).toContain("1 item no chão");
    s.update(view({ kittens: 2 }));
    expect(root.textContent).toContain("2 em campo");
    s.update(view({ kittens: 2, items: 3 }));
    expect(root.textContent).toContain("2 em campo · 3 itens");
  });
});

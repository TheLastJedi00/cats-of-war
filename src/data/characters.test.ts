import { describe, expect, it } from "vitest";
import { ANIM_PACE, ATTRIBUTE_RULES, CHARACTERS, CLASSES } from "./characters";

describe("elenco (spec 001 + 027)", () => {
  it("tem os 5 gatos em ordem de número", () => {
    expect(CHARACTERS.map((c) => c.id)).toEqual(["chico", "nezuko", "neskau", "cabral", "coraline"]);
    expect(CHARACTERS.map((c) => c.number)).toEqual([1, 2, 3, 4, 5]);
  });

  it.each(CHARACTERS.map((c) => [c.id, c] as const))("%s soma o orçamento de atributos", (_id, c) => {
    expect(Object.values(c.stats).reduce((a, b) => a + b, 0)).toBe(ATTRIBUTE_RULES.budget);
  });

  it("cada gato lidera um atributo diferente", () => {
    const leader = (stat: keyof (typeof CHARACTERS)[number]["stats"]) =>
      CHARACTERS.reduce((a, b) => (b.stats[stat] > a.stats[stat] ? b : a)).id;
    expect(leader("vigor")).toBe("chico");
    expect(leader("furtividade")).toBe("nezuko");
    expect(leader("agilidade")).toBe("neskau");
    expect(leader("garra")).toBe("cabral");
    expect(leader("instinto")).toBe("coraline");
  });

  it("as classes novas têm cor, mecânica e ritmo de animação", () => {
    expect(CLASSES.allrounder).toMatchObject({ name: "All-Rounder", color: "#e86f2c", mechanic: "Fúria" });
    expect(CLASSES.support).toMatchObject({ name: "Support", color: "#34c78a", mechanic: "Cuidado" });
    expect(ANIM_PACE.allrounder).toBe(1.05);
    expect(ANIM_PACE.support).toBe(1);
  });

  it("todo gato tem passiva, 2 ativas e especial", () => {
    for (const c of CHARACTERS) expect(c.abilities.map((a) => a.type)).toEqual(["Passiva", "Ativa", "Ativa", "Especial"]);
  });
});

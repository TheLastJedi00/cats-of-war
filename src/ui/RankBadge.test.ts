import { describe, expect, it } from "vitest";
import { applyRankGain, RANKS } from "../match/ranks";
import { RankIcon, RankProgressBar } from "./RankBadge";

describe("RankBadge (spec 024)", () => {
  it("renderiza ícone SVG 12×12 para todas as 7 patentes", () => {
    for (const r of RANKS) {
      const el = RankIcon(r.id, 24);
      const svg = el.querySelector("svg");
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute("viewBox")).toBe("0 0 12 12");
    }
  });

  it("exibe etiqueta SOLO/MULTIPLAYER, ganho e celebração SUBIU DE PATENTE!", () => {
    const stay = RankProgressBar("solo", applyRankGain(100, 80));
    expect(stay.textContent).toContain("SOLO");
    expect(stay.textContent).toContain("Filhote de Caixa");
    expect(stay.textContent).toContain("+80 pts");
    expect(stay.querySelector(".rank-bar__levelup")).toBeNull();

    const up = RankProgressBar("multi", applyRankGain(250, 120));
    expect(up.textContent).toContain("MULTIPLAYER");
    expect(up.textContent).toContain("SUBIU DE PATENTE!");
    expect(up.textContent).toContain("Gato de Apartamento");
    expect(up.querySelector(".rank-bar__levelup")).not.toBeNull();
  });
});

describe("PixelIcon (spec 025)", () => {
  it("desenha a barata e o zzz do perfil do jogador", async () => {
    const { PixelIcon } = await import("./RankBadge");
    for (const id of ["roach", "faint"] as const) {
      const el = PixelIcon(id, 32, id);
      expect(el.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 12 12");
      expect(el.querySelectorAll("rect").length).toBeGreaterThan(4);
      expect(el.getAttribute("title")).toBe(id);
    }
  });
});

import { describe, expect, it, vi } from "vitest";
import { emptyStats } from "../stats/PlayerStatsService";
import { ProfileButton } from "./ProfileButton";

const text = (el: HTMLElement, cls: string) => el.querySelector(`.${cls}`)?.textContent;

describe("ProfileButton (spec 025)", () => {
  it("mostra nome, fila MULTI, patente, pontos e barra", () => {
    const b = ProfileButton("theo_gato", { ...emptyStats(), soloPoints: 420, multiPoints: 1240 }, () => {});
    expect(b.tagName).toBe("BUTTON");
    expect(b.type).toBe("button");
    expect(text(b, "menu__profile-name")).toBe("theo_gato");
    expect(text(b, "menu__profile-queue")).toBe("MULTI");
    expect(text(b, "menu__profile-rank")).toBe("Sentinela da Janela");
    expect(text(b, "menu__profile-pts")).toBe("1.240 / 1.600 pts");
    expect(b.querySelector(".rank-meter")?.getAttribute("aria-valuenow")).toBe("55");
    expect(b.querySelector("svg")).not.toBeNull();
    expect(b.getAttribute("aria-label")).toContain("Ver perfil de theo_gato");
  });

  it("mostra a fila SOLO quando ela tem mais pontos", () => {
    const b = ProfileButton("theo_gato", { ...emptyStats(), soloPoints: 2100, multiPoints: 640 }, () => {});
    expect(text(b, "menu__profile-queue")).toBe("SOLO");
    expect(text(b, "menu__profile-rank")).toBe("Malhado de Quintal");
  });

  it("novato mostra Filhote de Caixa na Multi", () => {
    const b = ProfileButton("novo", emptyStats(), () => {});
    expect(text(b, "menu__profile-queue")).toBe("MULTI");
    expect(text(b, "menu__profile-pts")).toBe("0 / 300 pts");
  });

  it("Faraó mostra MÁX", () => {
    const b = ProfileButton("rei", { ...emptyStats(), multiPoints: 7420 }, () => {});
    expect(text(b, "menu__profile-pts")).toBe("7.420 pts · MÁX");
  });

  it("update repinta e o clique abre o perfil", () => {
    const open = vi.fn();
    const b = ProfileButton("theo_gato", emptyStats(), open);
    b.update({ ...emptyStats(), multiPoints: 900 });
    expect(text(b, "menu__profile-rank")).toBe("Sentinela da Janela");
    b.click();
    expect(open).toHaveBeenCalledTimes(1);
  });
});

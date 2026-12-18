import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyStats, type PlayerStats } from "../stats/PlayerStatsService";

let stats: PlayerStats = emptyStats();
vi.mock("../stats", () => ({ playerStats: { current: () => stats } }));
vi.mock("../ui/MobSprite", () => ({
  MobSprite: (id: string) => {
    const el = document.createElement("canvas");
    el.dataset.mob = id;
    return { el, side: "right", play: () => {}, setMob: (m: string) => (el.dataset.mob = m), destroy: () => {} };
  },
}));

const { dexMobsScreen } = await import("./dexMobs");

function open(id: string): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  dexMobsScreen(root, { path: "/dex/mobs", params: new URLSearchParams({ id }) } as never);
  return root;
}

afterEach(() => {
  document.body.replaceChildren();
  stats = emptyStats();
});

describe("Dex de mobs (spec 030)", () => {
  it("antes de Gato de Apartamento a Mariposa fica oculta: ???, silhueta e a patente que libera", () => {
    const root = open("mariposa");
    const item = root.querySelector('[data-id="mariposa"]')!;
    expect(item.classList.contains("is-locked")).toBe(true);
    expect(item.textContent).toContain("???");
    expect(item.textContent).not.toContain("Mariposa");
    expect(root.querySelector(".dex-stage")!.classList.contains("is-locked")).toBe(true);
    const sheet = root.querySelector(".dex-sheet")!.textContent!;
    expect(sheet).toContain("Gato de Apartamento");
    expect(sheet).toContain("300 pts no Solo ou no Multiplayer");
    expect(sheet).not.toContain("Pó das Asas");
    expect(root.querySelector(".dex__count")!.textContent).toBe("1/2 catalogados");
  });

  it("com 300 pts em qualquer fila a ficha abre, com uma coluna por ataque na tabela", () => {
    stats = { ...emptyStats(), soloPoints: 300 };
    const root = open("mariposa");
    expect(root.querySelector('[data-id="mariposa"]')!.classList.contains("is-locked")).toBe(false);
    const heads = [...root.querySelectorAll(".dex-table thead th")].map((th) => th.textContent);
    expect(heads).toEqual(["Gato", "Patada", "Patadas para derrubar", "Pó das Asas", "Investida Rasante", "Percebe a"]);
    expect(root.querySelector(".dex-table tbody")!.textContent).toContain("Tonto 1 s");
    expect(root.querySelector(".dex__count")!.textContent).toBe("2/2 catalogados");
    expect(root.querySelector(".dex-anims")!.textContent).toContain("Pairando");
  });

  it("a barata segue com a mordida e a investida", () => {
    const root = open("barata");
    const heads = [...root.querySelectorAll(".dex-table thead th")].map((th) => th.textContent);
    expect(heads.slice(3, 5)).toEqual(["Mordidinha", "Investida"]);
  });

  it("o palco troca o sprite ao escolher outro mob na lista", () => {
    stats = { ...emptyStats(), soloPoints: 300 };
    const root = open("barata");
    const stageMob = () => (root.querySelector(".dex-stage canvas") as HTMLElement).dataset.mob;
    expect(stageMob()).toBe("barata");
    (root.querySelector('[data-id="mariposa"]') as HTMLElement).click();
    expect(stageMob()).toBe("mariposa");
    expect(root.querySelector(".dex-stage__no")!.textContent).toBe("#M02");
    (root.querySelector('[data-id="barata"]') as HTMLElement).click();
    expect(stageMob()).toBe("barata");
  });
});

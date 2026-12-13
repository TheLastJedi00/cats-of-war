import { describe, expect, it } from "vitest";
import { furniture, HOUSE, ITEMS, ITEM_KINDS, TILE } from "../data/house";
import { MessState, type MessEvent } from "./mess";

const T = TILE;
const copo = (t = 0, id = "copo1"): MessEvent => ({ t, type: "item", id, kind: "copo", x: 20 * T, y: 9 * T, dir: 1 });

describe("MessState", () => {
  it("a rodada começa arrumada", () => {
    const m = new MessState();
    expect(m.score).toBe(0);
    expect(m.label).toBe("Arrumada");
    expect(m.puddles).toEqual([]);
    expect(m.hazards).toEqual([]);
    expect(m.broken()).toEqual([]);
  });

  it("cada coisa soma o peso só na primeira vez", () => {
    const m = new MessState();
    expect(m.apply(copo())).toBe(true);
    expect(m.score).toBe(5);
    const kick = (t: number): MessEvent => ({ t, type: "item", id: "chinelo1", kind: "chinelo", x: 12 * T + t, y: 4 * T, dir: 1 });
    expect(m.apply(kick(1))).toBe(true);
    expect(m.apply(kick(2))).toBe(false); // chutado de novo
    expect(m.score).toBe(7);
    expect(m.itemAt("chinelo1")).toMatchObject({ x: 12 * T + 2 });
  });

  it("copo caído faz uma poça que cresce enquanto escorre e não seca", () => {
    const m = new MessState();
    m.apply(copo(10));
    expect(m.puddles).toHaveLength(1);
    const p = m.puddles[0];
    expect(m.puddleRadius(p, 9)).toBe(0);
    expect(m.puddleRadius(p, 10)).toBe(8);
    expect(m.puddleRadius(p, 10 + ITEM_KINDS.copo.dripS)).toBe(ITEM_KINDS.copo.puddleRadius);
    expect(m.puddleRadius(p, 1000)).toBe(ITEM_KINDS.copo.puddleRadius);
    expect(m.inPuddle(p.x, p.y, 20)).toBe(true);
    expect(m.inPuddle(p.x + 60, p.y, 20)).toBe(false);
  });

  it("cadeira tombada soma 8", () => {
    const m = new MessState();
    m.apply({ t: 0, type: "tip", id: "cadeira2", dir: -1 });
    expect(m.isTipped("cadeira2")).toBe(true);
    expect(m.isTipped("cadeira1")).toBe(false);
    expect(m.score).toBe(8);
  });

  it("jarro espatifa em cacos de barro e terra", () => {
    const m = new MessState();
    m.apply({ t: 0, type: "tip", id: "planta", dir: 1 });
    expect(m.hazards.map((h) => h.kind).sort()).toEqual(["cacos", "terra"]);
    const cacos = m.hazards.find((h) => h.kind === "cacos")!;
    expect(m.inHazard("cacos", cacos.x, cacos.y)).toBe(true);
    expect(m.score).toBe(15);
  });

  it("TV caída quebra: cacos de vidro e 20 pontos", () => {
    const m = new MessState();
    m.apply({ t: 0, type: "tip", id: "rack", dir: 1 });
    expect(m.tvBroken).toBe(true);
    const [gx, gy] = furniture("rack").tip!.shards as number[];
    expect(m.inHazard("cacos", gx * T, gy * T)).toBe(true);
    expect(m.score).toBe(20);
  });

  it("lista o que quebrou, agrupado", () => {
    const m = new MessState();
    m.apply(copo(0, "copo1"));
    m.apply(copo(1, "copo2"));
    m.apply({ t: 2, type: "tip", id: "planta", dir: 1 });
    expect(m.broken()).toEqual([
      { label: "Copos derrubados", count: 2 },
      { label: "Jarro espatifado", count: 1 },
    ]);
  });

  it("tudo derrubado uma vez dá 100% e Destruída", () => {
    const m = new MessState();
    let t = 0;
    for (const it of ITEMS) m.apply({ t: t++, type: "item", id: it.id, kind: it.kind, x: it.at[0] * T, y: it.at[1] * T, dir: 1 });
    for (let i = 1; i <= 4; i++) m.apply({ t: t++, type: "item", id: `chinelo-s${i}`, kind: "chinelo", x: 6 * T, y: 8 * T, dir: 1 });
    for (const f of HOUSE.furniture.filter((f) => f.tip)) m.apply({ t: t++, type: "tip", id: f.id, dir: 1 });
    expect(m.score).toBe(100);
    expect(m.label).toBe("Destruída");
  });

  it("refazer a lista de eventos reconstrói a sala", () => {
    const m = new MessState();
    m.apply(copo(3));
    m.apply({ t: 4, type: "tip", id: "cadeira1", dir: 1 });
    m.apply({ t: 5, type: "tip", id: "planta", dir: -1 });
    const copy = MessState.replay(JSON.parse(JSON.stringify(m.events)));
    expect(copy.score).toBe(m.score);
    expect(copy.puddles).toEqual(m.puddles);
    expect(copy.hazards).toEqual(m.hazards);
    expect(copy.isTipped("cadeira1")).toBe(true);
  });
});

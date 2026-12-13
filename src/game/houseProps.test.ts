import { describe, expect, it } from "vitest";
import { furniture, ITEM_KINDS, pxRect, TILE } from "../data/house";
import { CHINELADA, chineladaHits, HouseProps, toNet, type PropEvent } from "./houseProps";
import { MessState } from "./mess";

const T = TILE;
const fresh = () => new HouseProps(new MessState());
const item = (p: HouseProps, id: string) => p.items.find((i) => i.id === id)!;
const types = (ev: PropEvent[]) => ev.map((e) => e.type);
/** Anda de (x0, y0) até (x1, y1) em passos de 2 px. */
function walk(p: HouseProps, x0: number, y0: number, x1: number, y1: number, level: 0 | 1 | 2, grounded = true, now = 1): PropEvent[] {
  const ev: PropEvent[] = [];
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
  for (let i = 0; i < n; i++) {
    const a = { x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n };
    const b = { x: x0 + ((x1 - x0) * (i + 1)) / n, y: y0 + ((y1 - y0) * (i + 1)) / n };
    ev.push(...p.walk(a, b, level, grounded, now));
  }
  return ev;
}

describe("itens pequenos: copo e controle caem ao passar", () => {
  it("andando por cima do copo na mesa, ele cai da borda na direção do passo", () => {
    const p = fresh();
    const c = item(p, "copo1"); // (19,5; 12,5) na mesa
    const ev = walk(p, c.x, c.y + 40, c.x, c.y - 40, 2);
    const fall = ev.find((e) => e.type === "fall");
    expect(fall).toBeDefined();
    const mesa = pxRect(furniture("mesa").rect);
    if (fall?.type !== "fall") return;
    expect(fall.to.y).toBeLessThan(mesa.y); // caiu pela borda de cima
    expect(c.down).toBe(true);
    expect(c.level).toBe(0);
    expect(p.mess.score).toBe(5);
  });

  it("pular por cima não derruba", () => {
    const p = fresh();
    const c = item(p, "copo1");
    expect(walk(p, c.x, c.y + 40, c.x, c.y - 40, 2, false)).toEqual([]);
    expect(c.down).toBe(false);
  });

  it("em outra altura não derruba", () => {
    const p = fresh();
    const c = item(p, "copo1");
    expect(walk(p, c.x, c.y + 40, c.x, c.y - 40, 0)).toEqual([]); // embaixo da mesa
  });

  it("do rack, cai sempre para a frente", () => {
    const p = fresh();
    const c = item(p, "copo3");
    const ev = walk(p, c.x - 40, c.y, c.x + 40, c.y, 1);
    const fall = ev.find((e) => e.type === "fall");
    if (fall?.type !== "fall") throw new Error("não caiu");
    expect(fall.to.y).toBeLessThan(pxRect(furniture("rack").rect).y);
  });

  it("o copo deixa uma poça quando bate no chão", () => {
    const p = fresh();
    const c = item(p, "copo1");
    walk(p, c.x, c.y + 40, c.x, c.y - 40, 2, true, 10);
    expect(p.mess.puddles).toHaveLength(1);
    expect(p.mess.puddleRadius(p.mess.puddles[0], 10)).toBe(0); // ainda caindo
    expect(p.mess.puddleRadius(p.mess.puddles[0], 11)).toBeGreaterThan(0);
  });

  it("o controle aperta o botão da TV quando cai", () => {
    const p = fresh();
    const c = item(p, "controle1");
    expect(types(walk(p, c.x - 40, c.y, c.x + 40, c.y, 1))).toEqual(["fall", "tv"]);
  });

  it("no chão, pisar no controle aperta de novo, com recarga de 3 s", () => {
    const p = fresh();
    const c = item(p, "controle1");
    walk(p, c.x - 40, c.y, c.x + 40, c.y, 1, true, 1);
    expect(types(walk(p, c.x - 30, c.y, c.x + 30, c.y, 0, true, 5))).toEqual(["tv"]);
    expect(types(walk(p, c.x + 30, c.y, c.x - 30, c.y, 0, true, 6))).toEqual([]);
    expect(types(walk(p, c.x - 30, c.y, c.x + 30, c.y, 0, true, 8.1))).toEqual(["tv"]);
  });

  it("caído fica no chão até o fim da rodada (passar de novo não move o copo)", () => {
    const p = fresh();
    const c = item(p, "copo1");
    walk(p, c.x, c.y + 40, c.x, c.y - 40, 2);
    const { x, y } = c;
    expect(walk(p, x - 30, y, x + 30, y, 0)).toEqual([]);
    expect([c.x, c.y]).toEqual([x, y]);
  });
});

describe("chinelos", () => {
  it("o da entrada é chutado 28 px na direção do passo, e dá para chutar de novo", () => {
    const p = fresh();
    const c = item(p, "chinelo1");
    const y0 = c.y;
    const ev = walk(p, c.x, c.y - 30, c.x, c.y + 8, 0);
    const kick = ev.find((e) => e.type === "kick");
    if (kick?.type !== "kick") throw new Error("não chutou");
    expect(kick.to.y - y0).toBeCloseTo(ITEM_KINDS.chinelo.kick);
    expect(walk(p, c.x, c.y - 30, c.x, c.y + 8, 0).some((e) => e.type === "kick")).toBe(true);
    expect(p.mess.score).toBe(2); // conta uma vez
  });

  it("patada na frente da sapateira derruba um chinelo 72 px à frente; ele cai depois do aviso", () => {
    const p = fresh();
    const s = pxRect(furniture("sapateira").rect);
    const ev = p.patada(s.x + s.w + 10, s.y + 100, { x: -1, y: 0 }, 0, 1);
    const start = ev.find((e) => e.type === "chinelada");
    if (start?.type !== "chinelada") throw new Error("não derrubou");
    expect(start.x).toBe(s.x + s.w + CHINELADA.dropAt);
    expect(p.stock).toBe(CHINELADA.stock - 1);
    expect(p.step(1 + CHINELADA.windupMs / 1000 - 0.01)).toEqual([]);
    const land = p.step(1 + CHINELADA.windupMs / 1000);
    expect(types(land)).toEqual(["chinelada_land"]);
    expect(p.items.filter((i) => i.kind === "chinelo")).toHaveLength(3);
    expect(p.mess.score).toBe(2);
  });

  it("pousar em cima da sapateira também derruba", () => {
    expect(types(fresh().landedOn("sapateira", 10 * T, 1))).toEqual(["chinelada"]);
  });

  it("são 4 por rodada", () => {
    const p = fresh();
    for (let i = 0; i < 4; i++) {
      p.landedOn("sapateira", 10 * T, i);
      p.step(i + 0.5);
    }
    expect(types(p.landedOn("sapateira", 10 * T, 9))).toEqual(["no_chinelo"]);
  });

  it("o círculo do chinelo acerta embaixo dele", () => {
    const land = { x: 200, y: 300 };
    expect(chineladaHits(land, 220, 305)).toBe(true);
    expect(chineladaHits(land, 260, 300)).toBe(false);
  });
});

describe("itens grandes: tombar com golpe físico", () => {
  it("área do golpe a 16 px da cadeira tomba ela para o lado oposto de quem bateu", () => {
    const p = fresh();
    const r = pxRect(furniture("cadeira1").rect);
    const ev = p.physicalHit(r.x - 20, r.y + 60, 10, 0, r.x - 60, 1);
    expect(ev).toContainEqual({ type: "tip", id: "cadeira1", dir: 1 });
    expect(p.mess.isTipped("cadeira1")).toBe(true);
  });

  it("longe demais não tomba", () => {
    const p = fresh();
    const r = pxRect(furniture("cadeira1").rect);
    expect(p.physicalHit(r.x - 40, r.y + 60, 10, 0, r.x - 60, 1)).toEqual([]);
  });

  it("vale em qualquer altura (de cima da mesa derruba a cadeira)", () => {
    const p = fresh();
    const r = pxRect(furniture("cadeira3").rect);
    expect(p.physicalHit(r.x + 60, r.y - 10, 12, 2, r.x + 60, 1).some((e) => e.type === "tip" && e.id === "cadeira3")).toBe(true);
  });

  it("bater no rack derruba a TV", () => {
    const p = fresh();
    const r = pxRect(furniture("rack").rect);
    const ev = p.physicalHit(r.x + 100, r.y - 12, 10, 0, r.x + 100, 1);
    expect(ev.some((e) => e.type === "tip" && e.id === "rack")).toBe(true);
    expect(p.mess.tvBroken).toBe(true);
  });

  it("o jarro tomba e se espatifa", () => {
    const p = fresh();
    const [cx, cy] = furniture("planta").pot!;
    expect(p.physicalHit(cx * T - 40, cy * T, 20, 0, cx * T - 60, 1)).toContainEqual({ type: "tip", id: "planta", dir: 1 });
    expect(p.mess.hazards.length).toBe(2);
  });

  it("tomba uma vez só", () => {
    const p = fresh();
    const r = pxRect(furniture("cadeira1").rect);
    p.physicalHit(r.x, r.y, 10, 0, 0, 1);
    expect(p.physicalHit(r.x, r.y, 10, 0, 0, 2)).toEqual([]);
  });

  it("derruba os itens pequenos na mesma altura", () => {
    const p = fresh();
    const c = item(p, "copo1");
    expect(types(p.physicalHit(c.x - 10, c.y, 10, 2, c.x - 20, 1))).toContain("fall");
    expect(types(p.physicalHit(c.x - 10, c.y, 10, 1, c.x - 20, 1))).not.toContain("fall");
  });

  it("a patada derruba item pequeno na frente, mas não tomba móvel", () => {
    const p = fresh();
    const c = item(p, "copo2");
    expect(types(p.patada(c.x - 14, c.y, { x: 1, y: 0 }, 2, 1))).toEqual(["fall"]);
    const r = pxRect(furniture("cadeira1").rect);
    expect(p.patada(r.x - 14, r.y + 60, { x: 1, y: 0 }, 0, 1).some((e) => e.type === "tip")).toBe(false);
  });
});

describe("bagunça pela rede (spec 009)", () => {
  /** Faz algo numa sala e repete na outra pelo que iria pela rede. */
  function mirror(act: (p: HouseProps) => PropEvent[], now = 1) {
    const a = fresh();
    const b = fresh();
    const ev = act(a);
    const net = toNet(ev);
    const got = net.flatMap((e) => b.applyNet(e, now));
    return { a, b, ev, net, got };
  }

  it("copo derrubado: a outra sala vê a queda e fica igual (poça e medidor)", () => {
    const { a, b, got } = mirror((p) => {
      const c = item(p, "copo1");
      return walk(p, c.x, c.y + 40, c.x, c.y - 40, 2);
    });
    expect(types(got)).toEqual(["fall"]);
    expect(item(b, "copo1")).toMatchObject({ down: true, level: 0, x: Math.round(item(a, "copo1").x), y: Math.round(item(a, "copo1").y) });
    expect(b.mess.score).toBe(a.mess.score);
    expect(b.mess.puddles).toHaveLength(1);
  });

  it("controle caindo: só a queda vai (o botão aperta quando ele chega no chão)", () => {
    const { net } = mirror((p) => {
      const c = item(p, "controle1");
      return walk(p, c.x - 40, c.y, c.x + 40, c.y, 1);
    });
    expect(net.map((e) => e.k)).toEqual(["fall"]);
  });

  it("móvel tombado e chinelo chutado", () => {
    const tip = mirror((p) => p.physicalHit(pxRect(furniture("cadeira1").rect).x, pxRect(furniture("cadeira1").rect).y, 20, 0, 0, 1));
    expect(tip.b.mess.isTipped("cadeira1")).toBe(true);
    expect(types(tip.got)).toContain("tip");
    const kick = mirror((p) => {
      const c = item(p, "chinelo1");
      return walk(p, c.x - 30, c.y, c.x + 30, c.y, 0);
    });
    // Andando atrás dele, o chinelo é chutado de novo a cada encostada: todos vão.
    expect(types(kick.got).length).toBeGreaterThan(0);
    expect(types(kick.got).every((t) => t === "kick")).toBe(true);
    expect(item(kick.b, "chinelo1").x).toBe(Math.round(item(kick.a, "chinelo1").x));
  });

  it("chinelada: a outra sala vê o chinelo caindo e o estoque baixa nas duas", () => {
    const { a, b, got } = mirror((p) => {
      const s = pxRect(furniture("sapateira").rect);
      return p.patada(s.x + s.w + 10, s.y + s.h / 2, { x: -1, y: 0 }, 0, 1);
    });
    expect(types(got)).toEqual(["chinelada"]);
    expect(b.stock).toBe(a.stock);
    expect(types(b.step(1 + CHINELADA.windupMs / 1000))).toEqual(["chinelada_land"]);
  });

  it("o mesmo evento duas vezes não conta duas vezes", () => {
    const b = fresh();
    b.applyNet({ k: "tip", id: "cadeira1", dir: 1 }, 1);
    expect(b.applyNet({ k: "tip", id: "cadeira1", dir: 1 }, 2)).toEqual([]);
  });
});

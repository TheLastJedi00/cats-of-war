import { describe, expect, it } from "vitest";
import { inPoly } from "../terrain";
import { sunPoly, TV } from "../houseEvents";
import { HOUSE, TILE } from "../../data/house";
import { actorTint, AMBIENT, FLASH_S, lightAt, lightAtRaw, luminance, MAX_LIGHTS, roomLights, type LightSpec } from "./lights";

const ids = (l: LightSpec[]) => l.map((x) => x.id);
const day = { night: false, tvOn: true, sunT: 0 };
const night = { night: true, tvOn: true, sunT: 0 };

describe("roomLights (spec 028)", () => {
  it("de dia: preenchimento, sol, janela, TV, cozinha e corredor", () => {
    const l = ids(roomLights(day));
    for (const id of ["preenchimento", "sol:0", "sol:1", "janela", "tv:0", "tv:1", "tv:2", "cozinha", "corredor"]) expect(l).toContain(id);
    expect(l.some((id) => id.startsWith("luar"))).toBe(false);
  });

  it("o sol fica dentro do raio de sol e acompanha o balanço", () => {
    for (const t of [0, 15, 45]) {
      const sun = roomLights({ ...day, sunT: t }).filter((x) => x.id.startsWith("sol"));
      for (const s of sun) expect(inPoly(sunPoly(t), s.x, s.y)).toBe(true);
    }
    const a = roomLights({ ...day, sunT: 15 }).find((x) => x.id === "sol:1")!;
    const b = roomLights({ ...day, sunT: 45 }).find((x) => x.id === "sol:1")!;
    expect(a.y).not.toBe(b.y);
  });

  it("à noite não tem sol: tem luar parado", () => {
    const l = ids(roomLights(night));
    expect(l.some((id) => id.startsWith("sol"))).toBe(false);
    expect(l).toContain("luar:0");
    const a = roomLights({ ...night, sunT: 15 }).find((x) => x.id === "luar:1")!;
    const b = roomLights({ ...night, sunT: 45 }).find((x) => x.id === "luar:1")!;
    expect(a.y).toBe(b.y);
  });

  it("TV desligada ou quebrada: sem luz da TV; a luz da TV é em cone para cima", () => {
    expect(ids(roomLights({ ...day, tvOn: false })).some((id) => id.startsWith("tv"))).toBe(false);
    const tv = roomLights(day).filter((x) => x.id.startsWith("tv"));
    expect(tv).toHaveLength(3);
    for (const l of tv) {
      expect(l.cone).toBeDefined();
      // Para cima (o sofá), abrindo no máximo um pouco para os lados.
      expect(Math.abs(l.cone!.rotation + Math.PI / 2)).toBeLessThan(0.3);
    }
  });

  describe("luz da TV sai da tela inteira (fix 029.2)", () => {
    const poly = TV.cone.map(([x, y]) => ({ x: x * TILE, y: y * TILE }));
    const tvOn = roomLights({ ...night, t: 0 });
    const tvOff = roomLights({ ...night, tvOn: false, t: 0 });
    const gain = (x: number, y: number) =>
      luminance(lightAtRaw(tvOn, AMBIENT.night, x, y)) - luminance(lightAtRaw(tvOff, AMBIENT.night, x, y));

    it("todo ponto da área da TV ganha luz visível", () => {
      let n = 0;
      for (let y = 10 * TILE; y <= 21 * TILE; y += TILE)
        for (let x = 37 * TILE; x <= 56 * TILE; x += TILE) {
          if (!inPoly(poly, x, y)) continue;
          n++;
          expect(gain(x, y), `${x / TILE},${y / TILE}`).toBeGreaterThan(0.05);
        }
      expect(n).toBeGreaterThan(100);
    });

    it("logo depois do rack, os cantos da faixa recebem pelo menos 60% da luz do centro", () => {
      const y = 20.5 * TILE;
      const mid = gain(46.5 * TILE, y);
      expect(gain(41 * TILE, y)).toBeGreaterThan(mid * 0.6);
      expect(gain(52 * TILE, y)).toBeGreaterThan(mid * 0.6);
    });

    // O azul pode saturar (é a cor da TV sobre a noite azul); o brilho não pode estourar para o branco.
    it("à noite, o brilho da faixa não passa do teto", () => {
      for (let y = 10 * TILE; y <= 22 * TILE; y += TILE / 2)
        for (let x = 37 * TILE; x <= 56 * TILE; x += TILE / 2)
          expect(luminance(lightAtRaw(tvOn, AMBIENT.night, x, y))).toBeLessThanOrEqual(0.9);
    });

    it("fora da faixa, ao lado do rack, a TV quase não ilumina", () => {
      expect(gain(30 * TILE, 18 * TILE)).toBeLessThan(0.03);
      expect(gain(63 * TILE, 18 * TILE)).toBeLessThan(0.03);
    });
  });

  it("cozinha e corredor têm a mesma luz", () => {
    for (const input of [day, night]) {
      const l = roomLights(input);
      const k = l.find((x) => x.id === "cozinha")!;
      const c = l.find((x) => x.id === "corredor")!;
      expect([c.radius, c.color, c.intensity, c.zNormal]).toEqual([k.radius, k.color, k.intensity, k.zNormal]);
    }
  });

  it("holofote só à noite; o próprio é maior que o dos aliados", () => {
    const spots = [
      { x: 100, y: 100, own: true },
      { x: 300, y: 100, own: false, color: 0x4a90e2 },
    ];
    expect(ids(roomLights({ ...day, spots })).some((id) => id.startsWith("holofote"))).toBe(false);
    const l = roomLights({ ...night, spots });
    const own = l.find((x) => x.id === "holofote:0")!;
    const ally = l.find((x) => x.id === "holofote:1")!;
    expect(own.radius).toBeGreaterThan(ally.radius);
    expect(own.intensity).toBeGreaterThan(ally.intensity);
  });

  it("flash de golpe dura 120 ms e apaga aos poucos", () => {
    const at = (age: number) => roomLights({ ...day, flashes: [{ x: 10, y: 10, color: 0xe86f2c, age }] }).find((x) => x.id === "flash:0");
    expect(at(0)!.intensity).toBeGreaterThan(at(0.1)!.intensity);
    expect(at(FLASH_S + 0.01)).toBeUndefined();
  });

  it(`no máximo ${MAX_LIGHTS} luzes: holofotes antes dos flashes, flash mais novo antes do mais velho`, () => {
    const spots = [0, 1, 2].map((i) => ({ x: i * 50, y: 0, own: i === 0 }));
    const flashes = Array.from({ length: 8 }, (_, i) => ({ x: 0, y: 0, color: 0xffffff, age: i * 0.01 }));
    const l = roomLights({ ...night, spots, flashes });
    expect(l.length).toBe(MAX_LIGHTS);
    expect(ids(l).filter((id) => id.startsWith("holofote")).length).toBe(3);
    const kept = l.filter((x) => x.id.startsWith("flash"));
    expect(kept.length).toBeGreaterThan(0);
    expect(kept[0].intensity).toBeGreaterThanOrEqual(kept[kept.length - 1].intensity);
  });
});

describe("luz do dia e holofote (fix 029)", () => {
  const F = HOUSE.floor;
  const floorPoints = function* () {
    for (let y = F.y * TILE; y <= (F.y + F.h) * TILE; y += 16) for (let x = F.x * TILE; x <= (F.x + F.w) * TILE; x += 16) yield [x, y] as const;
  };

  it("de dia nenhum ponto do chão estoura: todo canal até 0,98 antes do corte", () => {
    for (const sunT of [0, 10, 20, 30, 45]) {
      const l = roomLights({ ...day, sunT });
      let max = 0;
      for (const [x, y] of floorPoints()) max = Math.max(max, ...lightAtRaw(l, AMBIENT.day, x, y));
      expect(max).toBeLessThanOrEqual(0.98);
    }
  });

  it("o sol ainda clareia o chão em relação à sombra", () => {
    const l = roomLights(day);
    const sun = l.find((x) => x.id === "sol:0")!;
    expect(luminance(lightAt(l, AMBIENT.day, sun.x, sun.y))).toBeGreaterThan(luminance(lightAt([], AMBIENT.day, 0, 0)) + 0.1);
  });

  it("holofote largo: ainda acende a 120 px do gato e não estoura no centro", () => {
    const cx = 32 * TILE;
    const cy = 20 * TILE;
    const own = roomLights({ ...night, tvOn: false, spots: [{ x: cx, y: cy, own: true }] }).filter((x) => x.id.startsWith("holofote"));
    expect(luminance(lightAt(own, 0, cx + 120, cy - 12))).toBeGreaterThan(0);
    const all = roomLights({ ...night, spots: [{ x: cx, y: cy, own: true }] });
    for (const v of lightAtRaw(all, AMBIENT.night, cx, cy - 12)) expect(v).toBeLessThanOrEqual(1);
  });
});

describe("lightAt e actorTint (spec 028)", () => {
  it("longe de tudo, sobra o ambiente", () => {
    const [r, g, b] = lightAt([], AMBIENT.night, 0, 0);
    const a = AMBIENT.night;
    expect([r, g, b].map((v) => Math.round(v * 255))).toEqual([(a >> 16) & 255, (a >> 8) & 255, a & 255]);
  });

  it("perto de uma luz clareia; fora do raio, não", () => {
    const L: LightSpec[] = [{ id: "a", x: 0, y: 0, radius: 100, color: 0xffffff, intensity: 1, zNormal: 0.5 }];
    expect(luminance(lightAt(L, 0x000000, 10, 0))).toBeGreaterThan(0.3);
    expect(luminance(lightAt(L, 0x000000, 150, 0))).toBe(0);
  });

  it("cone: só ilumina para onde aponta", () => {
    const L: LightSpec[] = [{ id: "c", x: 0, y: 0, radius: 200, color: 0xffffff, intensity: 1, zNormal: 0.5, cone: { rotation: -Math.PI / 2, inner: 1, outer: 1.4 } }];
    expect(luminance(lightAt(L, 0, 0, -50))).toBeGreaterThan(0);
    expect(luminance(lightAt(L, 0, 0, 50))).toBe(0);
  });

  it("piso de luz: personagem nunca abaixo de 55% de luminância, e luz forte passa do piso", () => {
    const dark = actorTint([], 0x101020, 0, 0);
    expect(luminance(hex(dark))).toBeGreaterThanOrEqual(0.549);
    const L: LightSpec[] = [{ id: "a", x: 0, y: 0, radius: 100, color: 0xffffff, intensity: 4, zNormal: 0.8 }];
    expect(actorTint(L, 0x101020, 0, 0)).toBe(0xffffff);
  });
});

const hex = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

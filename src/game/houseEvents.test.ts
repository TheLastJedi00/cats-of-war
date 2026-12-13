import { describe, expect, it } from "vitest";
import { TILE } from "../data/house";
import { DOOR, doorPush, doorState, inSun, SUN, sunPoly, TV, TvSwitch } from "./houseEvents";

const T = TILE;

describe("porta", () => {
  it("ciclo de 40 s: aviso, varre, aberta, fecha, fechada", () => {
    expect(DOOR.cycleS).toBe(40);
    expect(doorState(0.5).phase).toBe("warn");
    expect(doorState(1.2)).toMatchObject({ phase: "sweep" });
    expect(doorState(1.2).a).toBeCloseTo(0.5);
    expect(doorState(3)).toMatchObject({ phase: "open", a: 1 });
    expect(doorState(1 + 0.4 + 6 + 0.2).phase).toBe("close");
    expect(doorState(20).phase).toBe("closed");
    expect(doorState(20).next).toBeCloseTo(20);
    expect(doorState(40.5).phase).toBe("warn");
  });

  it("varrendo, empurra quem está no arco que a folha já passou", () => {
    const d = doorState(1.39); // quase aberta
    const p = doorPush(d, 7 * T, 5 * T);
    expect(p).not.toBeNull();
    expect(Math.hypot(p!.x, p!.y)).toBeCloseTo(DOOR.push);
  });

  it("não empurra fora do raio, nem com a porta parada", () => {
    expect(doorPush(doorState(1.39), 20 * T, 10 * T)).toBeNull();
    expect(doorPush(doorState(3), 7 * T, 5 * T)).toBeNull();
    expect(doorPush(doorState(20), 7 * T, 5 * T)).toBeNull();
  });
});

describe("TV", () => {
  it("25 s ligada, 20 s desligada", () => {
    const tv = new TvSwitch();
    expect(tv.on(1)).toBe(true);
    expect(tv.on(24.9)).toBe(true);
    expect(tv.on(26)).toBe(false);
    expect(tv.on(46)).toBe(true);
    expect(TV.onS + TV.offS).toBe(45);
  });

  it("o controle inverte até o próximo ciclo", () => {
    const tv = new TvSwitch();
    tv.toggle(5);
    expect(tv.on(5)).toBe(false);
    expect(tv.on(30)).toBe(true); // invertida no ciclo todo
    expect(tv.on(46)).toBe(true); // ciclo novo: volta ao normal
  });

  it("dois toques desfazem", () => {
    const tv = new TvSwitch();
    tv.toggle(5);
    tv.toggle(6);
    expect(tv.on(6)).toBe(true);
  });

  it("quebrada fica sempre desligada e o controle não faz nada", () => {
    const tv = new TvSwitch();
    tv.broken = true;
    expect(tv.toggle(5)).toBe(false);
    expect(tv.on(1)).toBe(false);
  });
});

describe("raio de sol", () => {
  it("faixa saindo da janela, que sobe e desce devagar", () => {
    const a = sunPoly(0);
    const b = sunPoly(SUN.cycleS / 4);
    expect(a).toHaveLength(4);
    expect(a[0].x).toBe(b[0].x); // a base fica na janela
    expect(b[2].y).not.toBeCloseTo(a[2].y);
    expect(sunPoly(SUN.cycleS)[2].y).toBeCloseTo(a[2].y);
  });

  it("acha quem está no sol", () => {
    expect(inSun(0, 58 * T, 16 * T)).toBe(true);
    expect(inSun(0, 20 * T, 16 * T)).toBe(false);
  });
});

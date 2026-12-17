import { describe, expect, it } from "vitest";
import { DS_K, framing, project, sAt, sceneRow, screenOf, screenToWorld, toScene, toScreen, type PerspCam } from "./perspective";

const cam: PerspCam = { x: 300, y: 120, zoom: 2, w: 960, h: 640, k: DS_K };

describe("perspectiva (spec 029)", () => {
  it("k = 0 é a câmera de hoje", () => {
    const flat = { ...cam, k: 0 };
    expect(sAt(flat, 10)).toBe(1);
    expect(project(flat, 400, 200, 0)).toEqual({ x: 200, y: 160, s: 1 });
    expect(project(flat, 400, 200, 10)).toEqual({ x: 200, y: 140, s: 1 });
    expect(screenToWorld(flat, 200, 160)).toEqual({ x: 400, y: 200 });
  });

  it("escala 1 na base e 1 - k no topo", () => {
    expect(sAt(cam, cam.h)).toBe(1);
    expect(sAt(cam, 0)).toBeCloseTo(1 - DS_K);
    expect(sceneRow(cam, cam.h)).toBe(cam.h);
  });

  it("a base não amplia: a linha de baixo da tela é a da cena", () => {
    const p = toScreen(cam, 100, cam.h);
    expect(p).toEqual({ x: 100, y: cam.h, s: 1 });
  });

  it("ida e volta entre tela e cena", () => {
    for (const [x, y] of [[0, 0], [480, 320], [900, 600], [30, -50]]) {
      const sc = toScene(cam, x, y);
      const back = toScreen(cam, sc.x, sc.y);
      expect(back.x).toBeCloseTo(x, 6);
      expect(back.y).toBeCloseTo(y, 6);
      expect(screenOf(cam, sceneRow(cam, y)).y).toBeCloseTo(y, 6);
    }
  });

  it("screenToWorld desfaz project no chão", () => {
    for (const [x, y] of [[300, 120], [700, 300], [520, 410]]) {
      const p = project(cam, x, y, 0);
      const w = screenToWorld(cam, p.x, p.y);
      expect(w.x).toBeCloseTo(x, 6);
      expect(w.y).toBeCloseTo(y, 6);
    }
  });

  it("ponto subido fica na mesma coluna do pé e sobe z · s", () => {
    const foot = project(cam, 380, 180, 0);
    const top = project(cam, 380, 180, 40);
    expect(top.x).toBe(foot.x);
    expect(foot.y - top.y).toBeCloseTo(40 * cam.zoom * foot.s, 6);
    expect(foot.s).toBeLessThan(1);
  });

  it("o fundo encolhe: mais longe, menor", () => {
    expect(project(cam, 400, 150, 0).s).toBeLessThan(project(cam, 400, 400, 0).s);
  });

  it("folga da cena cobre o topo e os lados da tela", () => {
    const f = framing(cam.w, cam.h, cam.k);
    expect(sceneRow(cam, 0)).toBeGreaterThanOrEqual(-f.top);
    expect(toScene(cam, 0, 0).x).toBeGreaterThanOrEqual(-f.side);
    expect(toScene(cam, cam.w, 0).x).toBeLessThanOrEqual(cam.w + f.side);
    expect(framing(960, 640, 0)).toEqual({ top: 0, side: 0 });
  });
});

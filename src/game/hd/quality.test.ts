import { describe, expect, it, vi } from "vitest";
import { defaultGfx, features, FpsGuard, GFX_STORAGE_KEY, GraphicsSetting, gfxLabel, nextGfx } from "./quality";

function mem(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
}

describe("nível de gráficos (spec 028)", () => {
  it("padrão: Canvas → Baixo, toque → Médio, desktop WebGL → Alto", () => {
    expect(defaultGfx({ webgl: false, coarse: false })).toBe("baixo");
    expect(defaultGfx({ webgl: true, coarse: true })).toBe("medio");
    expect(defaultGfx({ webgl: true, coarse: false })).toBe("alto");
  });

  it("camadas de cada nível", () => {
    expect(features("alto")).toEqual({ light: true, relief: true, shadows: true, spot: true, bloom: true, dust: true, tilt: true, grade: true });
    expect(features("medio")).toEqual({ light: true, relief: true, shadows: true, spot: true, bloom: false, dust: false, tilt: false, grade: true });
    expect(Object.values(features("baixo")).every((v) => !v)).toBe(true);
  });

  it("rótulo e ciclo do botão: Alto → Médio → Baixo → Alto", () => {
    expect(gfxLabel("medio")).toBe("Gráficos: Médio");
    expect(nextGfx("alto")).toBe("medio");
    expect(nextGfx("medio")).toBe("baixo");
    expect(nextGfx("baixo")).toBe("alto");
  });

  it("lê o salvo, ignora valor inválido e usa o padrão do aparelho", () => {
    expect(new GraphicsSetting({ storage: mem({ [GFX_STORAGE_KEY]: "medio" }), env: () => ({ webgl: true, coarse: false }) }).level).toBe("medio");
    expect(new GraphicsSetting({ storage: mem({ [GFX_STORAGE_KEY]: "ultra" }), env: () => ({ webgl: true, coarse: true }) }).level).toBe("medio");
    expect(new GraphicsSetting({ storage: null, env: () => ({ webgl: true, coarse: false }) }).level).toBe("alto");
  });

  it("grava a escolha e avisa quem ouve", () => {
    const storage = mem();
    const s = new GraphicsSetting({ storage, env: () => ({ webgl: true, coarse: false }) });
    const cb = vi.fn();
    const off = s.onChange(cb);
    s.set("baixo");
    expect(storage.data[GFX_STORAGE_KEY]).toBe("baixo");
    expect(cb).toHaveBeenCalledWith("baixo");
    off();
    s.set("alto");
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("queda automática: um nível abaixo, uma vez por sessão", () => {
    const s = new GraphicsSetting({ storage: mem(), env: () => ({ webgl: true, coarse: false }) });
    expect(s.autoLower()).toBe("medio");
    expect(s.level).toBe("medio");
    expect(s.autoLower()).toBeNull();
    expect(s.level).toBe("medio");
  });

  it("no Baixo não há o que baixar", () => {
    const s = new GraphicsSetting({ storage: mem({ [GFX_STORAGE_KEY]: "baixo" }), env: () => ({ webgl: true, coarse: false }) });
    expect(s.autoLower()).toBeNull();
  });
});

describe("FpsGuard (spec 028)", () => {
  const run = (g: FpsGuard, fps: number, seconds: number) => {
    let fired = false;
    for (let t = 0; t < seconds * fps; t++) fired = g.sample(1 / fps) || fired;
    return fired;
  };

  it("abaixo de 45 fps por 5 s dispara", () => {
    expect(run(new FpsGuard(), 30, 5.1)).toBe(true);
  });

  it("acima de 45 fps não dispara", () => {
    expect(run(new FpsGuard(), 60, 20)).toBe(false);
  });

  it("menos de 5 s lentos não dispara", () => {
    expect(run(new FpsGuard(), 30, 4)).toBe(false);
  });

  it("ignora quadros enormes (aba escondida, pausa)", () => {
    const g = new FpsGuard();
    for (let i = 0; i < 20; i++) expect(g.sample(1)).toBe(false);
  });
});

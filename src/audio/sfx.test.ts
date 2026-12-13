import { describe, expect, it, vi } from "vitest";
import { MUTE_STORAGE_KEY, SfxEngine, type AudioContextLike } from "./sfx";

function makeFakeContext() {
  const resume = vi.fn().mockResolvedValue(undefined);
  const masterGain = {
    gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  };
  const ctx: AudioContextLike = {
    state: "suspended",
    currentTime: 0,
    sampleRate: 44100,
    destination: {} as AudioDestinationNode,
    resume,
    createGain: vi.fn(() => ({
      gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    })) as unknown as AudioContextLike["createGain"],
    createOscillator: vi.fn(() => ({
      type: "square",
      frequency: { value: 440, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })) as unknown as AudioContextLike["createOscillator"],
    createBuffer: vi.fn((_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    })) as unknown as AudioContextLike["createBuffer"],
    createBufferSource: vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })) as unknown as AudioContextLike["createBufferSource"],
    createBiquadFilter: vi.fn(() => ({
      type: "bandpass",
      frequency: { value: 1000, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      Q: { value: 1 },
      connect: vi.fn(),
    })) as unknown as AudioContextLike["createBiquadFilter"],
  };
  return { ctx, resume, masterGain };
}

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe("SfxEngine", () => {
  it("faz fallback silencioso quando AudioContext não existe", () => {
    const engine = new SfxEngine({ createContext: () => null, storage: makeMemoryStorage() });
    const recipe = vi.fn();
    expect(() => engine.unlock()).not.toThrow();
    expect(engine.trigger("collision", recipe)).toBe(false);
    expect(recipe).not.toHaveBeenCalled();
  });

  it("persiste muted em localStorage e não toca quando mutado", () => {
    const storage = makeMemoryStorage();
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage });
    const recipe = vi.fn();

    expect(engine.muted).toBe(false);
    engine.setMuted(true);
    expect(engine.muted).toBe(true);
    expect(storage.getItem(MUTE_STORAGE_KEY)).toBe("1");
    expect(engine.trigger("jump", recipe)).toBe(false);
    expect(recipe).not.toHaveBeenCalled();

    // Nova instância lê o estado persistido.
    const reloaded = new SfxEngine({ createContext: () => ctx, storage });
    expect(reloaded.muted).toBe(true);

    reloaded.setMuted(false);
    expect(storage.getItem(MUTE_STORAGE_KEY)).toBe("0");
    expect(reloaded.trigger("jump", recipe)).toBe(true);
    expect(recipe).toHaveBeenCalledTimes(1);
  });

  it("respeita cooldown anti-spam por chave", () => {
    let t = 1000;
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: makeMemoryStorage(), now: () => t });
    const recipe = vi.fn();

    expect(engine.trigger("collision", recipe, { cooldownMs: 250 })).toBe(true);
    t += 100;
    expect(engine.trigger("collision", recipe, { cooldownMs: 250 })).toBe(false);
    t += 160;
    expect(engine.trigger("collision", recipe, { cooldownMs: 250 })).toBe(true);
    expect(recipe).toHaveBeenCalledTimes(2);
  });

  it("respeita o limite de vozes simultâneas", () => {
    let t = 0;
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: makeMemoryStorage(), now: () => t, maxVoices: 2 });
    const recipe = vi.fn();

    expect(engine.trigger("a", recipe, { durationMs: 200 })).toBe(true);
    expect(engine.trigger("b", recipe, { durationMs: 200 })).toBe(true);
    expect(engine.trigger("c", recipe, { durationMs: 200 })).toBe(false);

    t += 210;
    expect(engine.trigger("c", recipe, { durationMs: 200 })).toBe(true);
    expect(recipe).toHaveBeenCalledTimes(3);
  });

  it("aplica ganho atenuado quando solicitado (ex.: sons de aliados)", () => {
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: makeMemoryStorage() });
    let capturedGain = -1;
    engine.trigger(
      "atk_patada",
      (b) => {
        capturedGain = b.gain;
      },
      { gain: 0.65 },
    );
    expect(capturedGain).toBeCloseTo(0.65);
  });

  it("desbloqueia e retoma AudioContext suspenso em unlock()", () => {
    const { ctx, resume } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: makeMemoryStorage() });
    engine.unlock();
    expect(resume).toHaveBeenCalledTimes(1);
  });
});

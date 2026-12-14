import { describe, expect, it, vi } from "vitest";
import type { ChipSound } from "./chip";
import { MUTE_STORAGE_KEY, SfxEngine, type AudioContextLike } from "./sfx";

type Call = [string, number, number];

/** Parâmetro de áudio falso que guarda os valores agendados. */
function param(value = 0) {
  const calls: Call[] = [];
  return {
    value,
    calls,
    setValueAtTime: vi.fn((v: number, t: number) => void calls.push(["set", v, t])),
    linearRampToValueAtTime: vi.fn((v: number, t: number) => void calls.push(["lin", v, t])),
    exponentialRampToValueAtTime: vi.fn((v: number, t: number) => void calls.push(["exp", v, t])),
    cancelScheduledValues: vi.fn((t: number) => void calls.push(["cancel", 0, t])),
  };
}

function makeFakeContext(currentTime = 0) {
  const resume = vi.fn().mockResolvedValue(undefined);
  const oscillators: { frequency: ReturnType<typeof param>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; wave: unknown }[] = [];
  const sources: { playbackRate: ReturnType<typeof param>; loop: boolean; stop: ReturnType<typeof vi.fn> }[] = [];
  const gains: ReturnType<typeof param>[] = [];
  const waves: { real: Float32Array; imag: Float32Array }[] = [];
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const ctx = {
    state: "suspended",
    currentTime,
    sampleRate: 48000,
    destination: {},
    resume,
    createGain: () => {
      const g = param(1);
      gains.push(g);
      return { ...node(), gain: g };
    },
    createOscillator: () => {
      const o = { ...node(), type: "square", frequency: param(440), start: vi.fn(), stop: vi.fn(), wave: null as unknown, setPeriodicWave: (w: unknown) => (o.wave = w) };
      oscillators.push(o);
      return o;
    },
    createPeriodicWave: (real: Float32Array, imag: Float32Array) => {
      const w = { real, imag };
      waves.push(w);
      return w;
    },
    createBuffer: (_c: number, len: number) => {
      const data = new Float32Array(len);
      return { length: len, getChannelData: () => data };
    },
    createBufferSource: () => {
      const s = { ...node(), buffer: null, loop: false, playbackRate: param(1), start: vi.fn(), stop: vi.fn() };
      sources.push(s);
      return s;
    },
    createBiquadFilter: () => ({ ...node(), type: "lowpass", frequency: param(1000), Q: { value: 1 } }),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) }),
  };
  return { ctx: ctx as unknown as AudioContextLike, resume, oscillators, sources, gains, waves };
}

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
}

const BEEP: ChipSound = { pulse1: { steps: [["A4", 15, 6]] } };
const LONG: ChipSound = { pulse1: { steps: [["A4", 15, 60]] } };

describe("SfxEngine (chip de 4 canais)", () => {
  it("faz fallback silencioso quando AudioContext não existe", () => {
    const engine = new SfxEngine({ createContext: () => null, storage: memoryStorage() });
    expect(() => engine.unlock()).not.toThrow();
    expect(engine.play("collision", BEEP)).toBeNull();
  });

  it("persiste muted em localStorage e não toca quando mutado", () => {
    const storage = memoryStorage();
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage });
    engine.setMuted(true);
    expect(storage.getItem(MUTE_STORAGE_KEY)).toBe("1");
    expect(engine.play("jump", BEEP)).toBeNull();
    const reloaded = new SfxEngine({ createContext: () => ctx, storage });
    expect(reloaded.muted).toBe(true);
    reloaded.setMuted(false);
    expect(storage.getItem(MUTE_STORAGE_KEY)).toBe("0");
    expect(reloaded.play("jump", BEEP)).not.toBeNull();
  });

  it("setMuted(true, voz) corta os outros sons mas poupa a voz dada (Som: Off da spec 019)", () => {
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    const other = engine.play("a", LONG)!;
    const off = engine.play("ui_toggle_off", LONG)!;
    const stopOther = vi.spyOn(other, "stop");
    const stopOff = vi.spyOn(off, "stop");
    engine.setMuted(true, off);
    expect(stopOther).toHaveBeenCalled();
    expect(stopOff).not.toHaveBeenCalled();
  });

  it("respeita cooldown anti-spam por chave", () => {
    let t = 1000;
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage(), now: () => t });
    expect(engine.play("collision", BEEP, { cooldownMs: 250 })).not.toBeNull();
    t += 100;
    expect(engine.play("collision", BEEP, { cooldownMs: 250 })).toBeNull();
    t += 160;
    expect(engine.play("collision", BEEP, { cooldownMs: 250 })).not.toBeNull();
  });

  it("agenda frequência e volume em degraus de 1/60 s com a onda de pulso do duty pedido", () => {
    const { ctx, oscillators, waves } = makeFakeContext(2);
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    engine.play("x", { pulse1: { duty: 0.125, steps: [["A4", 15, 2], ["A5", 15, 2]] } });
    expect(oscillators).toHaveLength(1);
    const sets = oscillators[0].frequency.calls.filter((c) => c[0] === "set");
    expect(sets.map((c) => Math.round(c[1]))).toEqual([440, 440, 880, 880]);
    expect(sets.map((c) => c[2] - 2)).toEqual([0, 1, 2, 3].map((i) => expect.closeTo(i / 60, 6)));
    expect(oscillators[0].frequency.calls.some((c) => c[0] !== "set")).toBe(false);
    expect(waves.length).toBeGreaterThan(0);
    expect(oscillators[0].wave).toBe(waves.at(-1));
    expect(oscillators[0].stop).toHaveBeenCalledWith(expect.closeTo(2 + 4 / 60, 2));
  });

  it("troca de oscilador quando o duty muda no meio do som", () => {
    const { ctx, oscillators } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    engine.play("x", { pulse1: { duty: [0.5, 0.125], steps: [["A4", 15, 3], ["A4", 15, 3]] } });
    expect(oscillators).toHaveLength(2);
    expect(oscillators[1].start).toHaveBeenCalledWith(expect.closeTo(3 / 60, 6));
  });

  it("toca o ruído LFSR em loop, com o clock virando velocidade de leitura", () => {
    const { ctx, sources } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    engine.play("x", { noise: { mode: "short", steps: [[24000, 15, 2], [48000, 10, 1]] } });
    expect(sources).toHaveLength(1);
    expect(sources[0].loop).toBe(true);
    expect(sources[0].playbackRate.calls.filter((c) => c[0] === "set").map((c) => c[1])).toEqual([0.5, 0.5, 1]);
  });

  it("transpõe o som em semitons", () => {
    const { ctx, oscillators } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    engine.play("x", BEEP, { transpose: 12 });
    expect(oscillators[0].frequency.calls[0][1]).toBeCloseTo(880);
  });

  it("stop() silencia a voz na hora e libera a vaga", () => {
    let t = 0;
    const { ctx, oscillators, gains } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage(), now: () => t, maxVoices: 1 });
    const v = engine.play("carga", LONG)!;
    v.stop();
    expect(oscillators[0].stop).toHaveBeenLastCalledWith(expect.closeTo(0.03, 2));
    expect(gains.some((g) => g.calls.some((c) => c[0] === "cancel"))).toBe(true);
    expect(engine.play("outro", BEEP)).not.toBeNull();
  });

  it("sem vaga, corta o som mais velho de prioridade menor ou igual; recusa se todos forem mais importantes", () => {
    let t = 0;
    const { ctx } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage(), now: () => t, maxVoices: 2 });
    const a = engine.play("a", { ...LONG, priority: 1 })!;
    t = 10;
    const b = engine.play("b", { ...LONG, priority: 3 })!;
    const stopA = vi.spyOn(a, "stop");
    t = 20;
    expect(engine.play("c", { ...LONG, priority: 2 })).not.toBeNull();
    expect(stopA).toHaveBeenCalled();
    const stopB = vi.spyOn(b, "stop");
    expect(engine.play("d", { ...LONG, priority: 0 })).toBeNull();
    expect(stopB).not.toHaveBeenCalled();
    t = 2000;
    expect(engine.play("e", { ...LONG, priority: 0 })).not.toBeNull();
  });

  it("aplica ganho atenuado (sons de aliados) no volume da voz", () => {
    const { ctx, gains } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    engine.play("x", BEEP);
    const full = Math.max(...gains.flatMap((g) => g.calls.filter((c) => c[0] === "set").map((c) => c[1])));
    gains.length = 0;
    engine.play("y", BEEP, { gain: 0.5 });
    const half = Math.max(...gains.flatMap((g) => g.calls.filter((c) => c[0] === "set").map((c) => c[1])));
    expect(half).toBeCloseTo(full / 2);
  });

  it("desbloqueia e retoma AudioContext suspenso em unlock()", () => {
    const { ctx, resume } = makeFakeContext();
    const engine = new SfxEngine({ createContext: () => ctx, storage: memoryStorage() });
    engine.unlock();
    expect(resume).toHaveBeenCalledTimes(1);
  });
});

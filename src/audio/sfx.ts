import { CHANNELS, FRAME_S, lfsr, pulseCoefficients, renderChannel, soundFrames, waveCoefficients, WAVE_TABLES, type ChipChannel, type ChipSound, type Duty, type Frame, type NoiseMode, type WaveTable } from "./chip";

export const MUTE_STORAGE_KEY = "cats-of-war:muted";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  cancelScheduledValues(startTime: number): unknown;
}

interface NodeLike {
  connect(dest: unknown): unknown;
}

export interface GainNodeLike extends NodeLike {
  gain: AudioParamLike;
}

export interface OscillatorNodeLike extends NodeLike {
  frequency: AudioParamLike;
  setPeriodicWave(wave: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BufferSourceNodeLike extends NodeLike {
  buffer: AudioBuffer | null;
  loop: boolean;
  playbackRate: AudioParamLike;
  start(when?: number, offset?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createPeriodicWave(real: Float32Array, imag: Float32Array): unknown;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): BufferSourceNodeLike;
  createBiquadFilter(): NodeLike & { type: BiquadFilterType; frequency: AudioParamLike; Q: { value: number } };
  createDynamicsCompressor?(): NodeLike & { threshold: AudioParamLike; ratio: AudioParamLike; knee: AudioParamLike; attack: AudioParamLike; release: AudioParamLike };
}

export interface PlayOptions {
  cooldownMs?: number;
  /** Multiplicador de volume (padrão 1; ex.: 0.65 para gatos remotos). */
  gain?: number;
  /** Semitons para cima (ou para baixo, negativo). */
  transpose?: number;
  /** Sobrepõe a prioridade do som. */
  priority?: number;
}

/** Um som tocando: `stop()` corta na hora (carga da Barrigada). */
export interface SfxVoice {
  stop(): void;
}

export interface SfxEngineOptions {
  createContext?: () => AudioContextLike | null;
  storage?: StorageLike | null;
  now?: () => number;
  maxVoices?: number;
  masterVolume?: number;
}

/** Volume de cada canal no volume 15 (antes do volume mestre). */
const LEVEL: Record<(typeof CHANNELS)[number], number> = { pulse1: 0.2, pulse2: 0.2, wave: 0.3, noise: 0.26 };

function defaultCreateContext(): AudioContextLike | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor() as unknown as AudioContextLike;
  } catch {
    return null;
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

interface Voice {
  key: string;
  priority: number;
  started: number;
  end: number;
  handle: SfxVoice;
}

/**
 * Motor de efeitos sonoros (spec 011): toca as partituras do chip 8-bit (chip.ts) no Web
 * Audio, agendando cada quadro de uma vez. Mudo persistido, cooldown por chave e até
 * `maxVoices` sons juntos, cortando o mais velho e menos importante quando falta vaga.
 * Sem AudioContext (Node/jsdom), não faz nada.
 */
export class SfxEngine {
  private readonly createContext: () => AudioContextLike | null;
  private readonly storage: StorageLike | null;
  private readonly now: () => number;
  private readonly maxVoices: number;
  private readonly masterVolume: number;
  private ctx: AudioContextLike | null = null;
  private bus: NodeLike | null = null;
  private readonly waves = new Map<string, unknown>();
  private readonly noise = new Map<NoiseMode, AudioBuffer>();
  private _muted: boolean;
  private readonly lastPlayed = new Map<string, number>();
  private voices: Voice[] = [];
  private readonly listeners = new Set<(muted: boolean) => void>();

  constructor(opts: SfxEngineOptions = {}) {
    this.createContext = opts.createContext ?? defaultCreateContext;
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.now = opts.now ?? (() => Date.now());
    this.maxVoices = opts.maxVoices ?? 8;
    this.masterVolume = opts.masterVolume ?? 0.5;
    this._muted = this.readMuted();
  }

  get muted(): boolean {
    return this._muted;
  }

  /** `spare`: um som que continua tocando ao pôr o mudo (o "desligar" do Som: Off, spec 019). */
  setMuted(muted: boolean, spare?: SfxVoice | null): void {
    if (this._muted === muted) return;
    this._muted = muted;
    try {
      this.storage?.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      /* storage indisponível */
    }
    if (muted) for (const v of [...this.voices]) if (v.handle !== spare) v.handle.stop();
    for (const cb of this.listeners) cb(muted);
  }

  onMuteChange(cb: (muted: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Cria/retoma o AudioContext no primeiro gesto do usuário. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx?.state === "suspended") void ctx.resume().catch(() => {});
  }

  /** Toca uma partitura do chip. null quando mudo, em cooldown, sem áudio ou sem vaga. */
  play(key: string, sound: ChipSound, opts: PlayOptions = {}): SfxVoice | null {
    if (this._muted) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});

    const t = this.now();
    if (opts.cooldownMs && opts.cooldownMs > 0) {
      const prev = this.lastPlayed.get(key);
      if (prev !== undefined && t - prev < opts.cooldownMs) return null;
    }
    this.voices = this.voices.filter((v) => v.end > t);
    const priority = opts.priority ?? sound.priority ?? 1;
    if (this.voices.length >= this.maxVoices) {
      const victim = this.voices.filter((v) => v.priority <= priority).sort((a, b) => a.priority - b.priority || a.started - b.started)[0];
      if (!victim) return null;
      victim.handle.stop();
    }

    this.lastPlayed.set(key, t);
    let handle: SfxVoice;
    try {
      handle = this.schedule(ctx, sound, opts);
    } catch {
      return null;
    }
    const voice: Voice = { key, priority, started: t, end: t + soundFrames(sound) * FRAME_S * 1000, handle };
    const stop = handle.stop;
    handle.stop = () => {
      this.voices = this.voices.filter((v) => v !== voice);
      stop();
    };
    this.voices.push(voice);
    return handle;
  }

  private readMuted(): boolean {
    try {
      return this.storage?.getItem(MUTE_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }

  private ensureContext(): AudioContextLike | null {
    if (this.ctx) return this.ctx;
    const ctx = this.createContext();
    if (!ctx) return null;
    this.ctx = ctx;
    // Mixer: volume mestre → passa-baixa (alto-falante de Game Boy) → compressor → saída.
    const master = ctx.createGain();
    master.gain.value = this.masterVolume;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 9000;
    lp.Q.value = 0.5;
    master.connect(lp);
    const comp = ctx.createDynamicsCompressor?.();
    if (comp) {
      comp.threshold.value = -14;
      comp.knee.value = 8;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      lp.connect(comp);
      comp.connect(ctx.destination);
    } else lp.connect(ctx.destination);
    this.bus = master;
    return ctx;
  }

  private wave(ctx: AudioContextLike, key: string, make: () => { real: Float32Array; imag: Float32Array }): unknown {
    let w = this.waves.get(key);
    if (!w) {
      const c = make();
      w = ctx.createPeriodicWave(c.real, c.imag);
      this.waves.set(key, w);
    }
    return w;
  }

  private noiseBuffer(ctx: AudioContextLike, mode: NoiseMode): AudioBuffer {
    let b = this.noise.get(mode);
    if (!b) {
      const data = lfsr(mode === "short" ? 7 : 15);
      // O curto é repetido para o buffer não ficar pequeno demais para o loop.
      const reps = mode === "short" ? 64 : 1;
      b = ctx.createBuffer(1, data.length * reps, ctx.sampleRate);
      const out = b.getChannelData(0);
      for (let r = 0; r < reps; r++) out.set(data, r * data.length);
      this.noise.set(mode, b);
    }
    return b;
  }

  private schedule(ctx: AudioContextLike, sound: ChipSound, opts: PlayOptions): SfxVoice {
    const t0 = ctx.currentTime;
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(Math.max(0, opts.gain ?? 1), t0);
    voiceGain.connect(this.bus ?? ctx.destination);
    const stoppers: ((at: number) => void)[] = [];

    for (const id of CHANNELS) {
      const ch = sound[id];
      if (!ch) continue;
      const frames = renderChannel(ch, opts.transpose ?? 0);
      if (!frames.length) continue;
      const level = LEVEL[id] * (ch.vol ?? 1);
      if (id === "noise") stoppers.push(this.noiseChannel(ctx, ch, frames, level, t0, voiceGain));
      else if (id === "wave") stoppers.push(this.toneChannel(ctx, frames, 0, frames.length, level, t0, voiceGain, this.wave(ctx, `w:${ch.table ?? "tri"}`, () => waveCoefficients(WAVE_TABLES[(ch.table ?? "tri") as WaveTable]))));
      else {
        // Um oscilador por trecho de duty igual (o duty não muda dentro de um oscilador).
        let a = 0;
        for (let i = 1; i <= frames.length; i++) {
          if (i < frames.length && frames[i].duty === frames[a].duty) continue;
          const duty: Duty = frames[a].duty;
          stoppers.push(this.toneChannel(ctx, frames, a, i, level, t0, voiceGain, this.wave(ctx, `p:${duty}`, () => pulseCoefficients(duty))));
          a = i;
        }
      }
    }

    let stopped = false;
    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(now);
        voiceGain.gain.setValueAtTime(voiceGain.gain.value, now);
        voiceGain.gain.linearRampToValueAtTime(0, now + 0.02);
        for (const s of stoppers) s(now + 0.03);
      },
    };
  }

  /** Pulso ou onda: um oscilador tocando os quadros [a, b). */
  private toneChannel(ctx: AudioContextLike, frames: Frame[], a: number, b: number, level: number, t0: number, out: NodeLike, wave: unknown): (at: number) => void {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(wave);
    const g = ctx.createGain();
    const start = t0 + a * FRAME_S;
    const end = t0 + b * FRAME_S;
    g.gain.setValueAtTime(0, t0);
    for (let i = a; i < b; i++) {
      const f = frames[i];
      const at = t0 + i * FRAME_S;
      if (f.freq !== null) {
        osc.frequency.setValueAtTime(Math.min(20000, Math.max(20, f.freq)), at);
      }
      g.gain.setValueAtTime(f.freq === null ? 0 : (f.vol / 15) * level, at);
    }
    g.gain.setValueAtTime(0, end);
    osc.connect(g);
    g.connect(out);
    osc.start(start);
    osc.stop(end);
    return (at) => osc.stop(Math.max(start, at));
  }

  /** Ruído LFSR em loop; o "pitch" é o clock do LFSR (velocidade de leitura do buffer). */
  private noiseChannel(ctx: AudioContextLike, ch: ChipChannel, frames: Frame[], level: number, t0: number, out: NodeLike): (at: number) => void {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, ch.mode ?? "long");
    src.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    frames.forEach((f, i) => {
      const at = t0 + i * FRAME_S;
      if (f.freq !== null) src.playbackRate.setValueAtTime(Math.min(16, Math.max(0.01, f.freq / ctx.sampleRate)), at);
      g.gain.setValueAtTime(f.freq === null ? 0 : (f.vol / 15) * level, at);
    });
    const end = t0 + frames.length * FRAME_S;
    g.gain.setValueAtTime(0, end);
    src.connect(g);
    g.connect(out);
    src.start(t0);
    src.stop(end);
    return (at) => src.stop(Math.max(t0, at));
  }
}

export const sfx = new SfxEngine();

export const isMuted = () => sfx.muted;
export const setMuted = (muted: boolean, spare?: SfxVoice | null) => sfx.setMuted(muted, spare);
export const onMuteChange = (cb: (muted: boolean) => void) => sfx.onMuteChange(cb);
export const unlockAudio = () => sfx.unlock();

let unlockBound = false;
/** Instala um listener único para destravar o áudio no primeiro clique ou tecla. */
export function bindAudioUnlock(): void {
  if (unlockBound || typeof window === "undefined") return;
  unlockBound = true;
  const once = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", once, true);
    window.removeEventListener("keydown", once, true);
  };
  window.addEventListener("pointerdown", once, true);
  window.addEventListener("keydown", once, true);
}

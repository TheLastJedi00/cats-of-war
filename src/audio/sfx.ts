export const MUTE_STORAGE_KEY = "cats-of-war:muted";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
}

export interface GainNodeLike {
  gain: AudioParamLike;
  connect(dest: unknown): unknown;
}

export interface OscillatorNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  connect(dest: unknown): unknown;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: { value: number };
  connect(dest: unknown): unknown;
}

export interface BufferSourceNodeLike {
  buffer: AudioBuffer | null;
  connect(dest: unknown): unknown;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioDestinationNode;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): BufferSourceNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
}

export interface ToneOptions {
  type?: OscillatorType;
  /** Frequência inicial em Hz. */
  freq: number;
  /** Frequência final em Hz (opcional, faz pitch sweep). */
  toFreq?: number;
  /** Duração em segundos. */
  dur: number;
  /** Atraso em segundos a partir de agora. */
  delay?: number;
  /** Volume relativo (0..1). */
  vol?: number;
  /** Tempo de ataque em segundos (padrão 0.005). */
  attack?: number;
  /** Curva linear em vez de exponencial no sweep. */
  linear?: boolean;
}

export interface NoiseOptions {
  /** Duração em segundos. */
  dur: number;
  /** Atraso em segundos a partir de agora. */
  delay?: number;
  /** Volume relativo (0..1). */
  vol?: number;
  /** Filtro opcional (ex.: highpass para vidro, bandpass para terra/pelos). */
  filter?: BiquadFilterType;
  /** Frequência do filtro em Hz. */
  freq?: number;
  /** Frequência final do filtro em Hz. */
  toFreq?: number;
  /** Fator Q do filtro. */
  q?: number;
}

/** Construtor entregue às receitas de som para tocar tons e ruídos sincronizados. */
export interface SfxBuilder {
  readonly gain: number;
  tone(o: ToneOptions): void;
  noise(o: NoiseOptions): void;
}

export type SfxRecipe = (b: SfxBuilder) => void;

export interface TriggerOptions {
  cooldownMs?: number;
  durationMs?: number;
  /** Multiplicador de volume (padrão 1; ex.: 0.65 para gatos remotos). */
  gain?: number;
}

export interface SfxEngineOptions {
  createContext?: () => AudioContextLike | null;
  storage?: StorageLike | null;
  now?: () => number;
  maxVoices?: number;
  masterVolume?: number;
}

function defaultCreateContext(): AudioContextLike | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

/**
 * Motor leve de efeitos sonoros procedurais sobre Web Audio API.
 * Faz fallback silencioso quando AudioContext não existe (ex.: Node/jsdom).
 */
export class SfxEngine {
  private readonly createContext: () => AudioContextLike | null;
  private readonly storage: StorageLike | null;
  private readonly now: () => number;
  private readonly maxVoices: number;
  private readonly masterVolume: number;
  private ctx: AudioContextLike | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private _muted: boolean;
  private readonly lastPlayed = new Map<string, number>();
  private voiceEnds: number[] = [];
  private readonly listeners = new Set<(muted: boolean) => void>();

  constructor(opts: SfxEngineOptions = {}) {
    this.createContext = opts.createContext ?? defaultCreateContext;
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.now = opts.now ?? (() => Date.now());
    this.maxVoices = opts.maxVoices ?? 10;
    this.masterVolume = opts.masterVolume ?? 0.35;
    this._muted = this.readMuted();
  }

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    if (this._muted === muted) return;
    this._muted = muted;
    try {
      this.storage?.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      /* storage indisponível */
    }
    for (const cb of this.listeners) cb(muted);
  }

  onMuteChange(cb: (muted: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Cria/retoma o AudioContext no primeiro gesto do usuário. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  }

  /** Dispara uma receita sonora respeitando mute, cooldown e limite de vozes. */
  trigger(key: string, recipe: SfxRecipe, opts: TriggerOptions = {}): boolean {
    if (this._muted) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const t = this.now();
    if (opts.cooldownMs && opts.cooldownMs > 0) {
      const prev = this.lastPlayed.get(key);
      if (prev !== undefined && t - prev < opts.cooldownMs) return false;
    }

    this.voiceEnds = this.voiceEnds.filter((end) => end > t);
    if (this.voiceEnds.length >= this.maxVoices) return false;

    this.lastPlayed.set(key, t);
    this.voiceEnds.push(t + (opts.durationMs ?? 220));

    const gainMul = Math.max(0, opts.gain ?? 1);
    const builder = this.makeBuilder(ctx, gainMul);
    try {
      recipe(builder);
      return true;
    } catch {
      return false;
    }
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
    this.ctx = this.createContext();
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContextLike): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.6));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private makeBuilder(ctx: AudioContextLike, gainMul: number): SfxBuilder {
    const baseTime = ctx.currentTime;
    const master = this.masterVolume * gainMul;

    return {
      gain: gainMul,
      tone: (o) => {
        const start = baseTime + (o.delay ?? 0);
        const end = start + Math.max(0.01, o.dur);
        const attack = Math.min(o.attack ?? 0.005, o.dur * 0.4);
        const peak = Math.max(0.0001, (o.vol ?? 0.5) * master);

        const osc = ctx.createOscillator();
        osc.type = o.type ?? "square";
        osc.frequency.setValueAtTime(Math.max(20, o.freq), start);
        if (o.toFreq !== undefined && o.toFreq !== o.freq) {
          const target = Math.max(20, o.toFreq);
          if (o.linear) osc.frequency.linearRampToValueAtTime(target, end);
          else osc.frequency.exponentialRampToValueAtTime(target, end);
        }

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, end);

        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(start);
        osc.stop(end + 0.01);
      },
      noise: (o) => {
        const start = baseTime + (o.delay ?? 0);
        const end = start + Math.max(0.01, o.dur);
        const peak = Math.max(0.0001, (o.vol ?? 0.45) * master);

        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer(ctx);

        const g = ctx.createGain();
        g.gain.setValueAtTime(peak, start);
        g.gain.exponentialRampToValueAtTime(0.0001, end);

        if (o.filter) {
          const f = ctx.createBiquadFilter();
          f.type = o.filter;
          f.frequency.setValueAtTime(Math.max(40, o.freq ?? 1200), start);
          if (o.toFreq !== undefined && o.toFreq !== o.freq) {
            f.frequency.exponentialRampToValueAtTime(Math.max(40, o.toFreq), end);
          }
          if (o.q !== undefined) f.Q.value = o.q;
          src.connect(f);
          f.connect(g);
        } else {
          src.connect(g);
        }

        g.connect(ctx.destination);
        src.start(start);
        src.stop(end + 0.01);
      },
    };
  }
}

export const sfx = new SfxEngine();

export const isMuted = () => sfx.muted;
export const setMuted = (muted: boolean) => sfx.setMuted(muted);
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

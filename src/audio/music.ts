import type { NightPhase } from "../match/night";
import { isMusicMuted, onMusicMuteChange } from "./musicMute";

/** A música de batalha (spec 013) toca só na noite, enquanto a partida não acabou. */
export function musicWanted(phase: NightPhase, ended: boolean): boolean {
  return phase === "night" && !ended;
}

/** O que a LoopMusic usa de um <audio>. */
export interface AudioElementLike {
  src: string;
  loop: boolean;
  preload: string;
  volume: number;
  currentTime: number;
  readonly paused: boolean;
  play(): Promise<void> | void;
  pause(): void;
  removeAttribute(name: string): void;
  load(): void;
}

export interface LoopMusicOptions {
  src: string;
  /** Volume da faixa enquanto toca (0–1). */
  volume?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  /** Ao voltar a ser querida (setWanted false → true), recomeça do início da faixa. Mudo e segundo plano não contam. */
  restartOnPlay?: boolean;
  createAudio?: () => AudioElementLike | null;
  /** Padrão: o mudo da música (spec 021), não o dos efeitos. */
  isMuted?: () => boolean;
  onMuteChange?: (cb: (muted: boolean) => void) => () => void;
  /** Onde ouvir o visibilitychange (padrão: document). */
  doc?: (EventTarget & { hidden: boolean }) | null;
  /** Onde esperar um toque ou tecla quando o navegador recusa o play (padrão: window). */
  gestureTarget?: EventTarget | null;
}

const FADE_TICK_MS = 50;
const GESTURES = ["pointerdown", "keydown"] as const;

function defaultAudio(): AudioElementLike | null {
  if (typeof Audio === "undefined") return null;
  try {
    return new Audio();
  } catch {
    return null;
  }
}

/**
 * Música em loop (specs 013 e 020): um <audio> que entra com fade in quando passa a ser
 * querida (setWanted(true)) e sai com fade out quando deixa de ser. Respeita o mudo da
 * spec 011, pausa com a aba/app em segundo plano e, se o navegador recusar o play, tenta de
 * novo no próximo toque ou tecla.
 */
export class LoopMusic {
  private readonly el: AudioElementLike | null;
  private readonly volume: number;
  private readonly fadeInMs: number;
  private readonly fadeOutMs: number;
  private readonly restartOnPlay: boolean;
  private readonly isMuted: () => boolean;
  private readonly doc: (EventTarget & { hidden: boolean }) | null;
  private readonly gestureTarget: EventTarget | null;
  private readonly offs: (() => void)[] = [];
  private wanted = false;
  private playing = false;
  private destroyed = false;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private waitingGesture = false;
  private restartPending = false;

  constructor(opts: LoopMusicOptions) {
    this.volume = opts.volume ?? 0.35;
    this.fadeInMs = opts.fadeInMs ?? 600;
    this.fadeOutMs = opts.fadeOutMs ?? 2000;
    this.restartOnPlay = opts.restartOnPlay ?? false;
    this.isMuted = opts.isMuted ?? isMusicMuted;
    this.doc = opts.doc === undefined ? (typeof document !== "undefined" ? document : null) : opts.doc;
    this.gestureTarget = opts.gestureTarget === undefined ? (typeof window !== "undefined" ? window : null) : opts.gestureTarget;

    this.el = (opts.createAudio ?? defaultAudio)();
    if (!this.el) return;
    this.el.loop = true;
    this.el.preload = "auto";
    this.el.src = opts.src;

    this.offs.push((opts.onMuteChange ?? onMusicMuteChange)(() => this.apply()));
    if (this.doc) {
      const onVisibility = () => this.apply();
      this.doc.addEventListener("visibilitychange", onVisibility);
      this.offs.push(() => this.doc?.removeEventListener("visibilitychange", onVisibility));
    }
  }

  /** Liga ou desliga a música; só age quando muda. */
  setWanted(wanted: boolean): void {
    if (wanted === this.wanted) return;
    this.wanted = wanted;
    if (wanted && this.restartOnPlay) this.restartPending = true;
    this.apply();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopFade();
    this.stopWaitingGesture();
    this.offs.splice(0).forEach((off) => off());
    if (!this.el) return;
    this.el.pause();
    this.el.removeAttribute("src");
    this.el.load();
  }

  private apply(): void {
    const el = this.el;
    if (!el || this.destroyed) return;
    const hidden = this.doc?.hidden ?? false;
    const shouldPlay = this.wanted && !this.isMuted() && !hidden;

    if (shouldPlay) {
      if (this.playing) return;
      this.playing = true;
      if (this.restartPending) {
        this.restartPending = false;
        this.stopFade();
        el.currentTime = 0;
        el.volume = 0;
      } else if (el.paused) el.volume = 0;
      this.tryPlay();
      this.fadeTo(this.volume, this.fadeInMs);
      return;
    }
    if (!this.playing) return;
    this.playing = false;
    this.stopWaitingGesture();
    // A batalha acabou: fade out. Mudo ou segundo plano: para na hora.
    if (!this.wanted && !this.isMuted() && !hidden) this.fadeTo(0, this.fadeOutMs, () => el.pause());
    else {
      this.stopFade();
      el.pause();
    }
  }

  private tryPlay(): void {
    const el = this.el!;
    let result: Promise<void> | void;
    try {
      result = el.play();
    } catch {
      this.waitForGesture();
      return;
    }
    result?.catch?.(() => {
      if (this.playing && !this.destroyed) this.waitForGesture();
    });
  }

  private readonly onGesture = () => {
    this.stopWaitingGesture();
    if (this.playing && !this.destroyed && this.el?.paused) this.tryPlay();
  };

  private waitForGesture(): void {
    if (this.waitingGesture || !this.gestureTarget) return;
    this.waitingGesture = true;
    for (const type of GESTURES) this.gestureTarget.addEventListener(type, this.onGesture, true);
  }

  private stopWaitingGesture(): void {
    if (!this.waitingGesture || !this.gestureTarget) return;
    this.waitingGesture = false;
    for (const type of GESTURES) this.gestureTarget.removeEventListener(type, this.onGesture, true);
  }

  private fadeTo(target: number, ms: number, done?: () => void): void {
    const el = this.el!;
    this.stopFade();
    const from = el.volume;
    const start = Date.now();
    const step = () => {
      const k = ms > 0 ? Math.min(1, (Date.now() - start) / ms) : 1;
      // Alguns navegadores (iOS) não deixam mudar o volume: o fade vira só o play/pause.
      try {
        el.volume = from + (target - from) * k;
      } catch {
        /* volume só de leitura */
      }
      if (k < 1) return;
      this.stopFade();
      done?.();
    };
    if (ms <= 0) {
      step();
      return;
    }
    this.fadeTimer = setInterval(step, FADE_TICK_MS);
  }

  private stopFade(): void {
    if (this.fadeTimer === null) return;
    clearInterval(this.fadeTimer);
    this.fadeTimer = null;
  }
}

/** Música de batalha (spec 013): toca só na noite da partida, e sai com fade out de 2 s. */
export class BattleMusic {
  private readonly music: LoopMusic;

  constructor(opts: BattleMusicOptions) {
    this.music = new LoopMusic(opts);
  }

  /** Chamar a cada quadro com a fase da partida; só age quando algo muda. */
  update(phase: NightPhase, ended: boolean): void {
    this.music.setWanted(musicWanted(phase, ended));
  }

  destroy(): void {
    this.music.destroy();
  }
}

export type BattleMusicOptions = LoopMusicOptions;

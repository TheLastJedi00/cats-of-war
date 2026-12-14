import { MUTE_STORAGE_KEY, type StorageLike } from "./sfx";

export const MUSIC_MUTE_STORAGE_KEY = "cats-of-war:music-muted";

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Mudo da música (spec 021), separado do mudo dos efeitos (spec 011). Vale para a música do
 * menu e a de batalha. Sem chave salva, copia o Som: On/Off de antes da spec, para quem
 * tinha desligado tudo não ouvir música depois de atualizar.
 */
export class MusicMute {
  private readonly storage: StorageLike | null;
  private _muted: boolean;
  private readonly listeners = new Set<(muted: boolean) => void>();

  constructor(opts: { storage?: StorageLike | null } = {}) {
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this._muted = this.read();
  }

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    if (this._muted === muted) return;
    this._muted = muted;
    try {
      this.storage?.setItem(MUSIC_MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Sem storage (modo privado): vale só nesta sessão.
    }
    for (const cb of this.listeners) cb(muted);
  }

  onChange(cb: (muted: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private read(): boolean {
    try {
      const own = this.storage?.getItem(MUSIC_MUTE_STORAGE_KEY);
      if (own === "1" || own === "0") return own === "1";
      return this.storage?.getItem(MUTE_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  }
}

export const musicMute = new MusicMute();

export const isMusicMuted = () => musicMute.muted;
export const setMusicMuted = (muted: boolean) => musicMute.setMuted(muted);
export const onMusicMuteChange = (cb: (muted: boolean) => void) => musicMute.onChange(cb);

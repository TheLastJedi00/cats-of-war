/**
 * Nível de gráficos do visual HD-2D (spec 028): Alto, Médio ou Baixo (o visual de antes).
 * Guardado como o mudo da música (spec 021). Puro: o ambiente (WebGL, toque) entra por função.
 */
export type Gfx = "alto" | "medio" | "baixo";

export const GFX_STORAGE_KEY = "cats-of-war:graphics";
/**
 * Luzes por câmera (`render.maxLights` das cenas): 9 da sala (3 da TV, fix 029.2) + 3 holofotes
 * + flashes. Era 12; com a TV em 3 luzes, os flashes não cabiam mais à noite.
 */
export const MAX_LIGHTS = 14;
const LEVELS: readonly Gfx[] = ["alto", "medio", "baixo"];
const LABELS: Record<Gfx, string> = { alto: "Alto", medio: "Médio", baixo: "Baixo" };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface GfxEnv {
  webgl: boolean;
  /** Ponteiro grosso (toque): celular e tablet. */
  coarse: boolean;
}

/** Camadas ligadas em cada nível. */
export interface GfxFeatures {
  /** Luz dinâmica (ambiente + luzes da sala). */
  light: boolean;
  /** Normal maps (relevo). */
  relief: boolean;
  /** Sombras projetadas. */
  shadows: boolean;
  /** Holofote no gato à noite. */
  spot: boolean;
  /** Glow dos emissivos (olhos, TV). */
  bloom: boolean;
  /** Poeira na luz. */
  dust: boolean;
  /** Blur em volta do gato (fix 029; era o tilt-shift da 028). Só no Alto. */
  tilt: boolean;
  /** Gradação de cor e vinheta. */
  grade: boolean;
}

export function features(g: Gfx): GfxFeatures {
  const on = g !== "baixo";
  const high = g === "alto";
  return { light: on, relief: on, shadows: on, spot: on, bloom: high, dust: high, tilt: high, grade: on };
}

export const gfxLabel = (g: Gfx) => `Gráficos: ${LABELS[g]}`;
export const nextGfx = (g: Gfx): Gfx => LEVELS[(LEVELS.indexOf(g) + 1) % LEVELS.length];
const isGfx = (v: unknown): v is Gfx => LEVELS.includes(v as Gfx);

export function defaultGfx(env: GfxEnv): Gfx {
  if (!env.webgl) return "baixo";
  return env.coarse ? "medio" : "alto";
}

function browserEnv(): GfxEnv {
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  // O renderer real só é conhecido na cena; lá, Canvas força o Baixo (sem gravar).
  return { webgl: true, coarse };
}

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export class GraphicsSetting {
  private readonly storage: StorageLike | null;
  private _level: Gfx;
  private dropped = false;
  private readonly listeners = new Set<(g: Gfx) => void>();

  constructor(o: { storage?: StorageLike | null; env?: () => GfxEnv } = {}) {
    this.storage = o.storage === undefined ? browserStorage() : o.storage;
    let saved: string | null = null;
    try {
      saved = this.storage?.getItem(GFX_STORAGE_KEY) ?? null;
    } catch {
      saved = null;
    }
    this._level = isGfx(saved) ? saved : defaultGfx((o.env ?? browserEnv)());
  }

  get level(): Gfx {
    return this._level;
  }

  set(level: Gfx): void {
    if (level === this._level) return;
    this._level = level;
    try {
      this.storage?.setItem(GFX_STORAGE_KEY, level);
    } catch {
      // Sem storage (modo privado): vale só nesta sessão.
    }
    for (const cb of this.listeners) cb(level);
  }

  onChange(cb: (g: Gfx) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Jogo travando: desce um nível, uma vez por sessão. Devolve o novo nível ou null. */
  autoLower(): Gfx | null {
    if (this.dropped || this._level === "baixo") return null;
    this.dropped = true;
    this.set(this._level === "alto" ? "medio" : "baixo");
    return this._level;
  }
}

/** Média de fps em janelas de `windowS`: devolve true quando uma janela inteira fica abaixo de `minFps`. */
export class FpsGuard {
  private t = 0;
  private frames = 0;

  constructor(
    private readonly minFps = 45,
    private readonly windowS = 5,
  ) {}

  sample(dt: number): boolean {
    // Quadro enorme = aba escondida ou pausa: não é o jogo travando.
    if (dt <= 0 || dt > 0.5) {
      this.t = 0;
      this.frames = 0;
      return false;
    }
    this.t += dt;
    this.frames++;
    if (this.t < this.windowS) return false;
    const slow = this.frames / this.t < this.minFps;
    this.t = 0;
    this.frames = 0;
    return slow;
  }
}

let shared: GraphicsSetting | null = null;
/** A opção do jogo (uma por aba). */
export function graphics(): GraphicsSetting {
  shared ??= new GraphicsSetting();
  return shared;
}

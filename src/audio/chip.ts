/**
 * Chip 8-bit no estilo do Game Boy (spec 011, revisão 1): a parte pura.
 *
 * Um som é uma partitura curta em até 4 canais — `pulse1`, `pulse2` (onda de pulso com
 * duty 12,5/25/50/75%), `wave` (tabela de 32 amostras de 4 bits) e `noise` (ruído LFSR) —
 * tocada em quadros de 1/60 s. Pitch e volume mudam em degraus a cada quadro, como no
 * chip original; é isso que dá a cara de golpe de Pokémon. O motor (sfx.ts) só agenda.
 */

/** Um quadro do chip, s. */
export const FRAME_S = 1 / 60;

export type Duty = 0.125 | 0.25 | 0.5 | 0.75;
/** Nota ("C4", "G#5", "Bb3"), Hz, ou null para pausa. No canal de ruído, o número é o clock do LFSR em Hz. */
export type Pitch = string | number | null;
/** [nota, volume 0–15, quadros, nota final (slide), volume final (fade)] */
export type Step = [pitch: Pitch, vol: number, frames: number, to?: Pitch, volTo?: number];
export type WaveTable = keyof typeof WAVE_TABLES;
export type NoiseMode = "long" | "short";

export interface ChipChannel {
  steps: Step[];
  /** Duty dos pulsos: fixo ou um por passo (repete se a lista for menor). Padrão 50%. */
  duty?: Duty | Duty[];
  /** Semitons somados a cada quadro, em ciclo (arpejo do chip). */
  arp?: number[];
  /** Vibrato: profundidade em semitons, velocidade em Hz, começa depois de `delay` quadros. */
  vibrato?: { depth: number; rate: number; delay?: number };
  /** Quadros de silêncio antes do canal começar. */
  delay?: number;
  /** Volume do canal (0..1, padrão 1). */
  vol?: number;
  /** Só no canal de onda. */
  table?: WaveTable;
  /** Só no canal de ruído: longo (15 bits, chiado) ou curto (7 bits, metálico). */
  mode?: NoiseMode;
}

export interface ChipSound {
  /** Quem é cortado primeiro quando faltam vozes (maior = mais importante). */
  priority?: number;
  pulse1?: ChipChannel;
  pulse2?: ChipChannel;
  wave?: ChipChannel;
  noise?: ChipChannel;
}

export const CHANNELS = ["pulse1", "pulse2", "wave", "noise"] as const;
export type ChannelId = (typeof CHANNELS)[number];

export interface Frame {
  freq: number | null;
  vol: number;
  duty: Duty;
}

const SEMI: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** Nota → Hz (A4 = 440). Números passam direto; null é pausa. */
export function noteHz(p: Pitch): number | null {
  if (p === null) return null;
  if (typeof p === "number") return p;
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(p);
  if (!m) throw new Error(`nota inválida: ${p}`);
  const semi = SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semi / 12);
}

/** Um canal → um quadro por 1/60 s. */
export function renderChannel(ch: ChipChannel, transpose = 0): Frame[] {
  const duties = Array.isArray(ch.duty) ? ch.duty : [ch.duty ?? 0.5];
  const out: Frame[] = [];
  for (let i = 0; i < (ch.delay ?? 0); i++) out.push({ freq: null, vol: 0, duty: duties[0] });
  ch.steps.forEach(([pitch, vol, frames, to, volTo], si) => {
    const duty = duties[si % duties.length];
    const f0 = noteHz(pitch);
    const f1 = to === undefined ? f0 : noteHz(to);
    for (let i = 0; i < frames; i++) {
      const t = frames > 1 ? i / (frames - 1) : 1;
      const v = volTo === undefined ? vol : vol + (volTo - vol) * t;
      const freq = f0 === null ? null : f1 === null || f1 === f0 ? f0 : f0 * (f1 / f0) ** t;
      out.push({ freq, vol: Math.max(0, Math.min(15, Math.round(v))), duty });
    }
  });
  const shift = 2 ** (transpose / 12);
  const vib = ch.vibrato;
  out.forEach((f, k) => {
    if (f.freq === null) return;
    let semis = 0;
    if (ch.arp?.length) semis += ch.arp[k % ch.arp.length];
    if (vib && k >= (ch.delay ?? 0) + (vib.delay ?? 0)) semis += vib.depth * Math.sin(2 * Math.PI * vib.rate * k * FRAME_S);
    f.freq = f.freq * shift * 2 ** (semis / 12);
  });
  return out;
}

/** Duração do som em quadros (o canal mais longo). */
export function soundFrames(s: ChipSound): number {
  let n = 0;
  for (const c of CHANNELS) {
    const ch = s[c];
    if (ch) n = Math.max(n, (ch.delay ?? 0) + ch.steps.reduce((a, st) => a + st[2], 0));
  }
  return n;
}

/** Ruído do Game Boy: registrador de 15 bits (ou 7) com realimentação dos 2 bits de baixo. Sai ±1. */
export function lfsr(width: 15 | 7): Float32Array {
  const len = 2 ** width - 1;
  const out = new Float32Array(len);
  let r = len;
  for (let i = 0; i < len; i++) {
    const bit = (r & 1) ^ ((r >> 1) & 1);
    r = (r >> 1) | (bit << (width - 1));
    out[i] = r & 1 ? -1 : 1;
  }
  return out;
}

/** Série de Fourier da onda de pulso (alto em [0, duty)). */
export function pulseCoefficients(duty: number, harmonics = 32): { real: Float32Array; imag: Float32Array } {
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  for (let n = 1; n < harmonics; n++) {
    real[n] = (2 * Math.sin(2 * Math.PI * n * duty)) / (Math.PI * n);
    imag[n] = (2 * (1 - Math.cos(2 * Math.PI * n * duty))) / (Math.PI * n);
  }
  return { real, imag };
}

/** Série de Fourier de uma tabela de 32 amostras 0–15 (canal de onda). */
export function waveCoefficients(table: readonly number[], harmonics = 16): { real: Float32Array; imag: Float32Array } {
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  const N = table.length;
  const x = table.map((v) => v / 7.5 - 1);
  for (let n = 1; n < harmonics; n++)
    for (let k = 0; k < N; k++) {
      real[n] += (2 / N) * x[k] * Math.cos((2 * Math.PI * n * k) / N);
      imag[n] += (2 / N) * x[k] * Math.sin((2 * Math.PI * n * k) / N);
    }
  return { real, imag };
}

/** Tabelas do canal de onda (32 amostras de 4 bits). */
export const WAVE_TABLES = {
  /** Triângulo: grave redondo. */
  tri: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
  /** Dente de serra: grave com brilho. */
  saw: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  /** Rosnado: onda torta, rica em harmônicos (rugidos, trovão, miado grave). */
  growl: [15, 15, 14, 12, 15, 9, 6, 11, 4, 2, 7, 0, 0, 3, 1, 5, 10, 13, 8, 12, 15, 11, 14, 9, 7, 4, 6, 2, 1, 0, 3, 8],
  /** Oco: meio quadrado, meio triângulo (impactos de madeira). */
  hollow: [8, 12, 15, 15, 15, 15, 12, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 4, 0, 0, 0, 0, 4, 8, 8, 8, 8, 8, 8, 8, 8, 8],
} satisfies Record<string, number[]>;

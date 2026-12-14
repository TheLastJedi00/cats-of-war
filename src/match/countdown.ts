/** Sons da contagem antes da partida (spec 016). */
export type CountdownSound = "countdown_bip" | "countdown_ja" | "countdown_cancel";

/** O texto final da contagem (`countdownLabel`). */
export const GO_LABEL = "Já!";

/**
 * Qual som tocar quando o texto da contagem muda de `prev` para `next`
 * (null = sem contagem na tela). Cada aparelho toca o seu; nada passa pela rede.
 */
export function countdownSound(prev: string | null, next: string | null): CountdownSound | null {
  if (prev === next) return null;
  if (next === null) return prev === GO_LABEL ? null : "countdown_cancel";
  return next === GO_LABEL ? "countdown_ja" : "countdown_bip";
}

/** Duração da contagem, ms (a mesma no multi e no solo). */
export const COUNTDOWN_MS = 3000;

/** Texto da contagem: "3", "2", "1" e "Já!" no fim. */
export function countdownLabel(startsAt: number, now: number): string {
  const left = startsAt - now;
  return left <= 0 ? GO_LABEL : String(Math.ceil(left / 1000));
}

/** Praça solo: Pronto marcado e, se marcado, quando a noite começa (relógio do aparelho). */
export interface SoloCountdown {
  ready: boolean;
  startsAt?: number;
}

export const idleSolo = (): SoloCountdown => ({ ready: false });

/** Pronto inicia a contagem; Cancelar Pronto a desfaz. */
export function toggleSoloReady(s: SoloCountdown, now: number): SoloCountdown {
  return s.ready ? idleSolo() : { ready: true, startsAt: now + COUNTDOWN_MS };
}

/** Texto da contagem do solo, ou null sem contagem. */
export function soloLabel(s: SoloCountdown, now: number): string | null {
  return s.ready && s.startsAt !== undefined ? countdownLabel(s.startsAt, now) : null;
}

/** A contagem acabou: hora da noite solo. */
export function soloShouldStart(s: SoloCountdown, now: number): boolean {
  return s.ready && s.startsAt !== undefined && now >= s.startsAt;
}

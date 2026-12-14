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

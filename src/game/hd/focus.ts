/**
 * Blur em volta do gato (fix da spec 029), sem Phaser: no lugar do tilt-shift da 028, que era uma
 * faixa fixa da tela e caía em cima do gato. O gato e a área em volta ficam nítidos; o blur cresce
 * só a partir de uma distância, como uma vinheta de blur.
 */

/** Raio nítido e fim da rampa, em frações do menor lado da tela; blur máximo em px da tela. */
export const FOCUS = { sharp: 0.38, ramp: 0.25, maxBlur: 3 } as const;

/** Raios (px da tela) da área nítida e do fim da rampa. */
export function focusRadii(w: number, h: number): { r0: number; r1: number } {
  const m = Math.min(w, h);
  return { r0: FOCUS.sharp * m, r1: (FOCUS.sharp + FOCUS.ramp) * m };
}

/** Quanto de blur (0 a 1) a `dist` px do gato, numa tela `w` × `h` (a mesma conta do shader). */
export function focusAmount(dist: number, w: number, h: number): number {
  const { r0, r1 } = focusRadii(w, h);
  const t = Math.max(0, Math.min(1, (dist - r0) / (r1 - r0)));
  return t * t * (3 - 2 * t);
}

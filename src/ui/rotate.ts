/** Aviso de girar o aparelho (spec 012): a parte pura. */

export interface OrientationInput {
  /** `screen.orientation.type` ("portrait-primary", "landscape-secondary"…). */
  orientationType?: string;
  /** `window.orientation` (iOS antigo): 0/180 em pé, ±90 deitado. */
  angle?: number;
  width?: number;
  height?: number;
}

/**
 * O aparelho está em pé? Vale a orientação do aparelho, não o formato da janela: com o
 * teclado aberto na tela deitada a janela fica alta, mas o aparelho continua deitado.
 */
export function isPortrait(o: OrientationInput): boolean {
  if (o.orientationType) return o.orientationType.startsWith("portrait");
  if (typeof o.angle === "number") return o.angle % 180 === 0;
  return (o.height ?? 0) > (o.width ?? 0);
}

/** Pede para girar só em tela de toque (celular/tablet) com o aparelho em pé. */
export function shouldAskRotate(o: OrientationInput & { coarse: boolean }): boolean {
  return o.coarse && isPortrait(o);
}

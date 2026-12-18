/**
 * Perspectiva de DS do falso 3D (spec 029), sem Phaser.
 *
 * "Tela" = a área visível, em px (0..w, 0..h). "Cena" = a mesma área sem perspectiva: o que a
 * câmera do Phaser desenha antes do `PerspectiveFilter`. O filtro faz cada linha `y` da tela ler
 * a linha `sceneRow(y)` da cena e escalar na horizontal por `s = sAt(y)` em volta do centro.
 *
 * Com `y' = y - h` (0 na base) e `F = h / k`: `s = 1 + y'/F`. A escala é 1 na base e `1 - k`
 * no topo; só o fundo encolhe.
 */
export interface PerspCam {
  /** Mundo no canto de cima à esquerda da área visível, sem perspectiva (scroll da câmera). */
  x: number;
  y: number;
  zoom: number;
  /** Tamanho da área visível, em px da tela. */
  w: number;
  h: number;
  /** Força da perspectiva: 0 desliga; 0.3 é a "DS" aprovada. */
  k: number;
}

/** Perspectiva aprovada (preview, spec 029). */
export const DS_K = 0.3;

const far = (cam: PerspCam) => (cam.k > 0 ? cam.h / cam.k : Infinity);

/** Escala na linha `sy` da tela. */
export function sAt(cam: PerspCam, sy: number): number {
  const F = far(cam);
  return F === Infinity ? 1 : 1 + (sy - cam.h) / F;
}

/** Linha da cena que a linha `sy` da tela mostra. */
export function sceneRow(cam: PerspCam, sy: number): number {
  return cam.h + (sy - cam.h) / sAt(cam, sy);
}

/** Inversa de `sceneRow`: onde a linha `sceneY` da cena aparece na tela, e com que escala. */
export function screenOf(cam: PerspCam, sceneY: number): { y: number; s: number } {
  const F = far(cam);
  if (F === Infinity) return { y: sceneY, s: 1 };
  const r = sceneY - cam.h;
  const s = F / (F - r);
  return { y: cam.h + r * s, s };
}

/** Ponto da cena → tela (o que o filtro faz). */
export function toScreen(cam: PerspCam, x: number, y: number): { x: number; y: number; s: number } {
  const o = screenOf(cam, y);
  return { x: cam.w / 2 + o.s * (x - cam.w / 2), y: o.y, s: o.s };
}

/** Ponto da tela → cena (inversa do filtro). */
export function toScene(cam: PerspCam, x: number, y: number): { x: number; y: number } {
  const s = sAt(cam, y);
  return { x: cam.w / 2 + (x - cam.w / 2) / s, y: sceneRow(cam, y) };
}

/**
 * Ponto do mundo subido `z` px → tela. O ponto subido fica `z · s(chão)` acima do pé, na mesma
 * coluna do pé: as verticais ficam retas e a altura encolhe com a distância.
 */
export function project(cam: PerspCam, x: number, y: number, z: number): { x: number; y: number; s: number } {
  const p = toScreen(cam, (x - cam.x) * cam.zoom, (y - cam.y) * cam.zoom);
  return { x: p.x, y: p.y - z * cam.zoom * p.s, s: p.s };
}

/** Ponto da tela → mundo, no chão (`z = 0`). */
export function screenToWorld(cam: PerspCam, sx: number, sy: number): { x: number; y: number } {
  const p = toScene(cam, sx, sy);
  return { x: p.x / cam.zoom + cam.x, y: p.y / cam.zoom + cam.y };
}

/**
 * Folga que a cena precisa além da área visível: o topo da tela lê linhas acima dela
 * (`sceneRow(0) < 0`) e, por ser mais estreito, colunas dos lados. Em px da tela.
 */
export function framing(w: number, h: number, k: number): { top: number; side: number } {
  if (k <= 0) return { top: 0, side: 0 };
  const grow = k / (1 - k);
  return { top: Math.ceil(h * grow), side: Math.ceil((w / 2) * grow) };
}

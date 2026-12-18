import { furniture, TILE } from "../../data/house";

/** Direção e caixa das sombras projetadas (spec 028), sem Phaser. */
export interface ShadowDir {
  /** Deslocamento da sombra por px de altura do objeto. */
  sx: number;
  sy: number;
}

/** De dia o sol vem da janela, à direita: sombra para a esquerda, um pouco para o fundo. */
export const DAY_SHADOW: ShadowDir = { sx: -0.75, sy: -0.2 };
const NIGHT_LEN = 0.85;
const NIGHT_REACH = 700;
const RACK = furniture("rack");
const TV = { x: (RACK.rect[0] + RACK.rect[2] / 2) * TILE, y: RACK.rect[1] * TILE };
/** Profundidade da camada de sombras: acima do chão (0) e da porta (1.5), abaixo de poças e móveis. */
export const SHADOW_DEPTH = 1.8;

export function shadowDir(night: boolean, x: number, footY: number): ShadowDir | null {
  if (!night) return DAY_SHADOW;
  const dx = x - TV.x;
  const dy = footY - TV.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > NIGHT_REACH) return null;
  return { sx: (dx / d) * NIGHT_LEN, sy: (dy / d) * NIGHT_LEN };
}

/** Onde a sombra de um sprite w×h cai, a partir do canto esquerdo do pé. */
export function shadowBounds(w: number, h: number, dir: ShadowDir, pad: number): { dx: number; dy: number; w: number; h: number } {
  const ex = h * dir.sx;
  const ey = h * dir.sy;
  const minX = Math.min(0, ex);
  const maxX = w + Math.max(0, ex);
  const minY = Math.min(0, ey);
  const maxY = Math.max(0, ey);
  return { dx: Math.floor(minX) - pad, dy: Math.floor(minY) - pad, w: Math.ceil(maxX - minX) + pad * 2, h: Math.ceil(maxY - minY) + pad * 2 };
}

/**
 * Onde fica o chão embaixo de um personagem que sobe (pulo do gato, voo da mariposa):
 * `y` é o chão (ou o tampo) na tela e `lift` quanto o sprite está acima dele, px. Quem
 * desenha o personagem guarda isto no sprite (`setData(GROUND_KEY, …)`); sem isso, o
 * chão é o pé do sprite.
 */
export interface ActorGround {
  y: number;
  lift: number;
}
export const GROUND_KEY = "hd:ground";

/** Altura em que a mancha some quase toda, px. */
const LIFT_FADE_PX = 60;

/**
 * Mancha de um personagem (spec 029, corrigida na spec 030): fica no chão, não no sprite;
 * quanto mais alto o sprite, menor e mais fraca, como a sombra em pixel art.
 */
export function blobPlacement(spriteY: number, ground: ActorGround | undefined): { y: number; scale: number; alpha: number } {
  const lift = Math.max(0, ground?.lift ?? 0);
  const k = Math.min(1, lift / LIFT_FADE_PX);
  return { y: ground?.y ?? spriteY, scale: 1 - 0.5 * k, alpha: 1 - 0.7 * k };
}

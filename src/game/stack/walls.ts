/**
 * Paredes do falso 3D (fix da spec 029), sem Phaser: faces em pé como peças `quad3d` da câmera
 * principal (cantos no mundo, na ordem da textura: cima-esq., baixo-esq., baixo-dir., cima-dir.).
 */
import { ROOM_W } from "../../data/house";

/** Altura da face pintada da parede do fundo (linhas 0–95 de `house:room`) e linha do pé dela. */
export const WALL_H = 96;
/** Largura de cada faixa da parede do fundo. */
export const STRIP = 64;

export interface WallPiece {
  /** Colunas da textura da face (px). */
  u0: number;
  u1: number;
  /** Cantos (x, y, z) no mundo. */
  pts: number[];
}

/** Plano vertical de (xa, ya) a (xb, yb), de `z0` a `z1`; a textura vai de a (esquerda) a b. */
export const verticalQuad = (xa: number, ya: number, xb: number, yb: number, z0: number, z1: number): number[] => [xa, ya, z1, xa, ya, z0, xb, yb, z0, xb, yb, z1];

/** Faixas da parede do fundo, em pé sobre a linha `y = WALL_H`, de `z = 0` a `WALL_H`. */
export function backWallPieces(width = ROOM_W): WallPiece[] {
  const out: WallPiece[] = [];
  for (let x = 0; x < width; x += STRIP) {
    const x1 = Math.min(width, x + STRIP);
    out.push({ u0: x, u1: x1, pts: verticalQuad(x, WALL_H, x1, WALL_H, 0, WALL_H) });
  }
  return out;
}

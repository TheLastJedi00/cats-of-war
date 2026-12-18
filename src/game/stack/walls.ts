/**
 * Paredes do falso 3D (fix da spec 029), sem Phaser: faces em pé como peças `quad3d` da câmera
 * principal (cantos no mundo, na ordem da textura: cima-esq., baixo-esq., baixo-dir., cima-dir.).
 */
import { HOUSE, ROOM_H, ROOM_W, TILE } from "../../data/house";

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

const PORTA = HOUSE.openings.find((o) => o.id === "porta")!;
/** Folha da porta de entrada: dobradiça, largura e altura (linhas 14–95 da parede, `house.js`). */
export const DOOR_LEAF = { hx: PORTA.from * TILE, w: (PORTA.to - PORTA.from) * TILE, h: WALL_H - 14, thick: 4 } as const;

export interface DoorLeafQuads {
  /** Face da frente (vista com a porta fechada) e verso (a mesma arte, espelhada). */
  front: number[];
  back: number[];
  /** Espessura na borda livre. */
  edge: number[];
  /** Profundidade: o pé mais ao sul da folha. */
  depth: number;
}

/**
 * Folha da porta em pé girando na dobradiça (`a = 0` fechada na parede, `1` aberta a 90°, para
 * dentro da sala). A textura vai da dobradiça (esquerda) à borda livre.
 */
export function doorLeaf(a: number): DoorLeafQuads {
  const { hx, w, h, thick } = DOOR_LEAF;
  const ang = (Math.max(0, Math.min(1, a)) * Math.PI) / 2;
  const ex = hx + w * Math.cos(ang);
  const ey = WALL_H + w * Math.sin(ang);
  // Verso da folha: do lado oposto ao da frente (normal da frente = (-sen, cos)).
  const bx = ex + Math.sin(ang) * thick;
  const by = ey - Math.cos(ang) * thick;
  return {
    front: verticalQuad(hx, WALL_H, ex, ey, 0, h),
    back: verticalQuad(ex, ey, hx, WALL_H, 0, h),
    edge: verticalQuad(ex, ey, bx, by, 0, h),
    depth: Math.max(WALL_H, ey) + 0.2,
  };
}

/**
 * Altura das paredes laterais (fix 029): 96 px, como a do fundo. Se tapar quem anda colado nelas,
 * a alternativa testada é 48.
 */
export const SIDE_WALL_H = 96;

export interface SidePiece extends WallPiece {
  /** Topo da parede (deitado em `z = h`, sobre a espessura). */
  cap: number[];
  /** Profundidade: o fim (sul) do pedaço. */
  depth: number;
}

/**
 * Face em pé de uma parede lateral, na borda interna (`x = 1 tile` ou `ROOM_W - 1 tile`), de
 * `y = WALL_H` até a parede de baixo, em pedaços de 1 tile: quem está ao sul de um pedaço fica
 * por cima dele, quem está ao norte fica atrás. Coluna `u` da textura = `y - WALL_H`.
 */
export function sideWallPieces(side: "left" | "right", h = SIDE_WALL_H): SidePiece[] {
  const xIn = side === "left" ? TILE : ROOM_W - TILE;
  const xOut = side === "left" ? 0 : ROOM_W;
  const end = ROOM_H - TILE;
  const out: SidePiece[] = [];
  for (let y = WALL_H; y < end; y += TILE) {
    const y1 = Math.min(end, y + TILE);
    const [xa, xb] = side === "left" ? [xOut, xIn] : [xIn, xOut];
    out.push({
      u0: y - WALL_H,
      u1: y1 - WALL_H,
      pts: verticalQuad(xIn, y, xIn, y1, 0, h),
      cap: [xa, y, h, xa, y1, h, xb, y1, h, xb, y, h],
      depth: y1,
    });
  }
  return out;
}

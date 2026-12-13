/**
 * Praça do bairro à noite, desenhada em código (pixel art em canvas).
 * Grama, calçamento de pedra, mureta, caixotes da feira, bancos, postes e arbustos.
 */

export const TILE = 32;
export const MAP_W = 36;
export const MAP_H = 24;
export const WORLD_W = MAP_W * TILE;
export const WORLD_H = MAP_H * TILE;

/** Área do calçamento central, em tiles. */
const PLAZA = { x0: 9, y0: 6, x1: 27, y1: 18 };

const C = {
  grassA: "#1c312d",
  grassB: "#1e342f",
  grassC: "#264139",
  grassDot: "#2f4d42",
  stoneA: "#363150",
  stoneB: "#2f2a47",
  stoneC: "#3d3859",
  mortar: "#221e36",
  wall: "#2a2542",
  wallTop: "#4a4370",
  wallShade: "#16131f",
  wood: "#8a5a36",
  woodDark: "#5e3b22",
  woodLight: "#b07a4c",
  metal: "#55546a",
  metalDark: "#2e2d3c",
  lampLight: "#ffd166",
  leaf: "#2d5a45",
  leafDark: "#1f4233",
  leafLight: "#3f7a5c",
  awningA: "#ff5d73",
  awningB: "#f2ecff",
  fruit: "#f5a623",
  fruit2: "#5fd38d",
};

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, c: string) => {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
};

const inPlaza = (tx: number, ty: number) => tx >= PLAZA.x0 && tx < PLAZA.x1 && ty >= PLAZA.y0 && ty < PLAZA.y1;
/** Caminhos em cruz ligando a praça às bordas. */
const onPath = (tx: number, ty: number) => (tx >= 17 && tx <= 18) || (ty >= 11 && ty <= 12);

export function drawGround(ctx: Ctx): void {
  const r = rng(11);
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const x = tx * TILE;
      const y = ty * TILE;
      if (inPlaza(tx, ty) || onPath(tx, ty)) {
        // Pedras 16x16 com rejunte, alternando a fileira
        rect(ctx, x, y, TILE, TILE, C.mortar);
        for (let sy = 0; sy < 2; sy++)
          for (let sx = -1; sx < 2; sx++) {
            const ox = x + sx * 16 + (sy % 2) * 8 + ((ty % 2) * 8);
            const c = [C.stoneA, C.stoneB, C.stoneC][Math.floor(r() * 3)];
            const left = Math.max(ox + 1, x);
            const right = Math.min(ox + 15, x + TILE);
            if (right > left) {
              rect(ctx, left, y + sy * 16 + 1, right - left, 14, c);
              rect(ctx, left, y + sy * 16 + 1, right - left, 1, C.stoneC);
            }
          }
      } else {
        rect(ctx, x, y, TILE, TILE, (tx + ty) % 2 ? C.grassA : C.grassB);
        for (let i = 0; i < 6; i++) {
          const gx = x + Math.floor(r() * 30);
          const gy = y + Math.floor(r() * 30);
          rect(ctx, gx, gy, 1, 2, r() > 0.5 ? C.grassC : C.grassDot);
        }
      }
    }

  // Mureta em volta do mapa
  for (let tx = 0; tx < MAP_W; tx++) {
    wallTile(ctx, tx * TILE, 0, true);
    wallTile(ctx, tx * TILE, (MAP_H - 1) * TILE, false);
  }
  for (let ty = 1; ty < MAP_H - 1; ty++) {
    wallTile(ctx, 0, ty * TILE, false);
    wallTile(ctx, (MAP_W - 1) * TILE, ty * TILE, false);
  }
}

function wallTile(ctx: Ctx, x: number, y: number, top: boolean): void {
  rect(ctx, x, y, TILE, TILE, C.wall);
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 8 : 0;
    for (let bx = -off; bx < TILE; bx += 16) rect(ctx, x + Math.max(0, bx), y + row * 8, 1, 8, C.wallShade);
    rect(ctx, x, y + row * 8 + 7, TILE, 1, C.wallShade);
  }
  rect(ctx, x, y, TILE, 3, C.wallTop);
  if (top) rect(ctx, x, y + TILE - 3, TILE, 3, C.wallShade);
}

// ---------- Objetos (texturas desenhadas a 1x) ----------

export interface PropDef {
  key: string;
  w: number;
  h: number;
  draw: (ctx: Ctx) => void;
  /** Caixa de colisão relativa ao pé do objeto (x centralizado, y pra cima). */
  body: { w: number; h: number };
}

export const PROPS: Record<string, PropDef> = {
  crate: {
    key: "prop-crate",
    w: 28,
    h: 28,
    body: { w: 28, h: 14 },
    draw(ctx) {
      rect(ctx, 0, 0, 28, 28, C.woodDark);
      rect(ctx, 2, 2, 24, 24, C.wood);
      for (let y = 2; y < 26; y += 6) rect(ctx, 2, y + 5, 24, 1, C.woodDark);
      rect(ctx, 2, 2, 24, 1, C.woodLight);
      rect(ctx, 3, 3, 2, 2, C.metalDark);
      rect(ctx, 23, 3, 2, 2, C.metalDark);
      rect(ctx, 3, 23, 2, 2, C.metalDark);
      rect(ctx, 23, 23, 2, 2, C.metalDark);
    },
  },
  bench: {
    key: "prop-bench",
    w: 56,
    h: 26,
    body: { w: 54, h: 10 },
    draw(ctx) {
      rect(ctx, 4, 18, 3, 8, C.metalDark);
      rect(ctx, 49, 18, 3, 8, C.metalDark);
      rect(ctx, 0, 0, 56, 5, C.woodDark);
      rect(ctx, 0, 0, 56, 1, C.woodLight);
      rect(ctx, 0, 7, 56, 5, C.wood);
      rect(ctx, 0, 7, 56, 1, C.woodLight);
      rect(ctx, 0, 14, 56, 5, C.wood);
      rect(ctx, 0, 14, 56, 1, C.woodLight);
      rect(ctx, 0, 19, 56, 1, C.woodDark);
    },
  },
  lamp: {
    key: "prop-lamp",
    w: 14,
    h: 64,
    body: { w: 8, h: 6 },
    draw(ctx) {
      rect(ctx, 5, 10, 4, 50, C.metalDark);
      rect(ctx, 6, 10, 1, 50, C.metal);
      rect(ctx, 2, 58, 10, 6, C.metalDark);
      rect(ctx, 1, 2, 12, 9, C.metalDark);
      rect(ctx, 3, 4, 8, 5, C.lampLight);
      rect(ctx, 4, 0, 6, 2, C.metalDark);
    },
  },
  bush: {
    key: "prop-bush",
    w: 34,
    h: 24,
    body: { w: 30, h: 10 },
    draw(ctx) {
      const r = rng(5);
      rect(ctx, 2, 6, 30, 18, C.leafDark);
      rect(ctx, 6, 2, 22, 6, C.leafDark);
      for (let i = 0; i < 40; i++) rect(ctx, 3 + Math.floor(r() * 28), 3 + Math.floor(r() * 17), 2, 2, r() > 0.4 ? C.leaf : C.leafLight);
      rect(ctx, 2, 22, 30, 2, "#14261e");
    },
  },
  stall: {
    key: "prop-stall",
    w: 72,
    h: 58,
    body: { w: 70, h: 18 },
    draw(ctx) {
      // Barraca de feira: toldo listrado, balcão com frutas
      rect(ctx, 4, 16, 3, 42, C.woodDark);
      rect(ctx, 65, 16, 3, 42, C.woodDark);
      for (let x = 0; x < 72; x += 8) rect(ctx, x, 0, 8, 14, (x / 8) % 2 ? C.awningB : C.awningA);
      for (let x = 0; x < 72; x += 8) rect(ctx, x + 2, 14, 4, 3, (x / 8) % 2 ? C.awningB : C.awningA);
      rect(ctx, 0, 36, 72, 22, C.wood);
      rect(ctx, 0, 36, 72, 2, C.woodLight);
      for (let x = 0; x < 72; x += 12) rect(ctx, x, 38, 1, 20, C.woodDark);
      const r = rng(3);
      for (let i = 0; i < 18; i++) rect(ctx, 4 + Math.floor(r() * 62), 30 + Math.floor(r() * 5), 4, 4, r() > 0.5 ? C.fruit : C.fruit2);
    },
  },
};

/** Posições dos objetos (pé do objeto, em px). */
export const LAYOUT: { prop: keyof typeof PROPS; x: number; y: number }[] = [
  // Feira no canto de cima à esquerda
  { prop: "stall", x: 4 * TILE, y: 4 * TILE },
  { prop: "crate", x: 6.6 * TILE, y: 4.2 * TILE },
  { prop: "crate", x: 7.5 * TILE, y: 4.2 * TILE },
  { prop: "crate", x: 7 * TILE, y: 3.4 * TILE },
  { prop: "stall", x: 4 * TILE, y: 8 * TILE },
  { prop: "crate", x: 2.5 * TILE, y: 9.6 * TILE },
  // Bancos na praça
  { prop: "bench", x: 12 * TILE, y: 8 * TILE },
  { prop: "bench", x: 24 * TILE, y: 8 * TILE },
  { prop: "bench", x: 12 * TILE, y: 16.5 * TILE },
  { prop: "bench", x: 24 * TILE, y: 16.5 * TILE },
  // Postes nos cantos da praça
  { prop: "lamp", x: 9.5 * TILE, y: 6.5 * TILE },
  { prop: "lamp", x: 26.5 * TILE, y: 6.5 * TILE },
  { prop: "lamp", x: 9.5 * TILE, y: 18 * TILE },
  { prop: "lamp", x: 26.5 * TILE, y: 18 * TILE },
  // Arbustos
  { prop: "bush", x: 30 * TILE, y: 4 * TILE },
  { prop: "bush", x: 32 * TILE, y: 6 * TILE },
  { prop: "bush", x: 4 * TILE, y: 20 * TILE },
  { prop: "bush", x: 6 * TILE, y: 21 * TILE },
  { prop: "bush", x: 31 * TILE, y: 20 * TILE },
  { prop: "crate", x: 29 * TILE, y: 15 * TILE },
  { prop: "crate", x: 30 * TILE, y: 15.2 * TILE },
];

/** Halo de luz dos postes: anéis pontilhados em dourado. */
export function drawGlow(ctx: Ctx, size: number): void {
  const c = size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, (y - c) * 1.6) / c;
      if (d > 1) continue;
      const alpha = d < 0.45 ? 0.16 : d < 0.75 ? ((x + y) % 2 ? 0.1 : 0.04) : (x + y) % 2 === 0 && y % 2 === 0 ? 0.06 : 0;
      if (!alpha) continue;
      ctx.fillStyle = `rgba(255, 209, 102, ${alpha})`;
      ctx.fillRect(x, y, 1, 1);
    }
}

/** Pontos livres para os NPCs passearem (centro da praça e caminhos). */
export function randomWalkTarget(random: () => number = Math.random): { x: number; y: number } {
  return {
    x: (PLAZA.x0 + 1 + random() * (PLAZA.x1 - PLAZA.x0 - 2)) * TILE,
    y: (PLAZA.y0 + 1.5 + random() * (PLAZA.y1 - PLAZA.y0 - 3)) * TILE,
  };
}

export const SPAWN = { x: 18 * TILE, y: 12.5 * TILE };

/** Ponto de entrada de cada gato na sala, lado a lado, para não nascerem um em cima do outro. */
export function spawnFor(index: number): { x: number; y: number } {
  return { x: SPAWN.x + (index - 1) * 56, y: SPAWN.y + (index === 1 ? 0 : -20) };
}

export const PUFF_FRAME = 16;
export const PUFF_FRAMES = 3;

/** Fumacinha de saída: 3 quadros de 16 px lado a lado, do núcleo cheio aos fiapos. */
export function drawPuff(ctx: Ctx): void {
  const shades = ["#e8e4f6", "#b9b2d6", "#7d76a0"];
  for (let f = 0; f < PUFF_FRAMES; f++) {
    const ox = f * PUFF_FRAME;
    const r = 3 + f * 2;
    for (let y = 0; y < PUFF_FRAME; y++)
      for (let x = 0; x < PUFF_FRAME; x++) {
        const d = Math.hypot(x - 7.5, y - 8.5);
        const ring = f === 0 ? d <= r : d <= r && d > r - 2 && (x + y + f) % 2 === 0;
        if (!ring) continue;
        ctx.fillStyle = shades[f];
        ctx.fillRect(ox + x, y, 1, 1);
      }
  }
}

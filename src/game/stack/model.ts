/**
 * Modelo dos móveis do falso 3D (spec 029), sem Phaser: cada móvel é um conjunto de caixas e
 * cada caixa vira um tampo e uma fatia por px de altura. Tampo e frente são recortes do sprite
 * que `house.js` já desenha (nenhum asset novo).
 */

/** Região do canvas do sprite do móvel (px do canvas). */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Box {
  /** Px locais do móvel (origem no canto do `rect`). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Alturas em px: a caixa vai de `z0` até `z1`. */
  z0: number;
  z1: number;
  /**
   * Tampo: recorte do sprite, cor sólida ou nada (fica escondido pela caixa de cima). `patch`:
   * áreas do recorte repintadas com a cor dominante dele (o que o 2D pinta "em pé" no tampo).
   */
  top: (Crop & { patch?: Crop[] }) | { solid: string } | null;
  /** Frente (face sul): `z1 - z0` linhas, a de cima na altura `z1`. */
  front: Crop;
}

export type StackKind = "sapateira" | "toca" | "rack" | "mesa" | "cadeira" | "sofa" | "tv";

/** Madeira dos postes e da travessa das cadeiras (`HC.woodD` e `HC.wood` de `house.js`). */
export const WOOD = { dark: "#8a5a36", base: "#b07a4c" } as const;

/** Sisal do poste da toca (`house.js`). */
export const SISAL = "#d8c08a";

/** Altura da TV em cima do rack (do pé da tela ao topo) e onde ela começa. */
export const TV_Z = { z0: 16, z1: 70 } as const;

/**
 * Caixas de um móvel. `w`, `h` = tamanho do `rect` em px; `Z` = altura do sprite (`-spr.oy`);
 * `back` = lado do encosto da cadeira. `null` para o que continua sprite 2D (planta).
 * Na TV, `w`×`h` é a pegada da tela e o canvas é o da TV.
 */
export function boxesOf(kind: string, w: number, h: number, Z: number, back: "n" | "s" | null = null): Box[] | null {
  const box = (x: number, y: number, bw: number, bh: number, z0: number, z1: number, top: Box["top"], front: Crop): Box => ({ x, y, w: bw, h: bh, z0, z1, top, front });
  const crop = (x: number, y: number, cw: number, ch: number): Crop => ({ x, y, w: cw, h: ch });
  // `block()` do house.js: tampo subido z e frente de z px.
  const block = (x: number, y: number, bw: number, bh: number, z: number) => box(x, y, bw, bh, 0, z, crop(x, Z + y - z, bw, bh), crop(x, Z + y + bh - z, bw, z));
  switch (kind) {
    case "sapateira":
    case "rack":
      return [block(0, 0, w, h, Z)];
    case "toca": {
      // Poste de sisal: no 2D é pintado em pé dentro do tampo; aqui é uma caixa própria, de pé
      // sobre a borda sul do tampo, e o tampo perde o desenho deitado (fix 029).
      const post = crop(w - 18, h - 40, 12, 40);
      const lid = block(0, 0, w, h, Z);
      lid.top = { ...(lid.top as Crop), patch: [post] };
      return [lid, box(w - 18, h - 6, 12, 6, Z, Z + 40, { solid: SISAL }, post)];
    }
    case "mesa": {
      const leg = crop(6, h + 7, 8, 23);
      const legs = [[6, 4], [w - 14, 4], [6, h - 8], [w - 14, h - 8]].map(([x, y]) => box(x, y, 8, 8, 0, 23, null, leg));
      return [...legs, box(0, 0, w, h, 23, 30, crop(0, 0, w, h), crop(0, h, w, 7))];
    }
    case "cadeira": {
      const seat = box(4, 4, w - 8, h - 8, 0, 16, crop(4, Z + 4 - 16, w - 8, h - 8), crop(4, Z + h - 4 - 16, w - 8, 16));
      // Linha do canvas onde começa o encosto.
      const yb = back === "n" ? 8 : h - 2;
      return [
        ...[10, w - 16].map((lx) => box(lx, yb - 4, 6, 4, 16, 40, { solid: WOOD.dark }, crop(lx, yb, 6, 24))),
        box(10, yb - 4, w - 20, 4, 24, 28, null, crop(10, yb + 12, w - 20, 4)),
        box(10, yb - 4, w - 20, 4, 33, 40, { solid: WOOD.base }, crop(10, yb, w - 20, 7)),
        seat,
      ];
    }
    case "sofa": {
      const bh = 48;
      return [block(0, 0, w, bh, 30), block(0, bh, w, h - bh, 16), block(0, bh - 6, 30, h - bh + 6, 22), block(w - 30, bh - 6, 30, h - bh + 6, 22)];
    }
    case "tv":
      return [box(0, 0, w, h, TV_Z.z0, TV_Z.z1, crop(0, 0, w, h), crop(0, h, w, TV_Z.z1 - TV_Z.z0))];
  }
  return null;
}

/** Cor de uma fatia: a dominante da linha da frente na altura dela (RGB). */
export interface SliceColor {
  /** Linha do recorte da frente que vira a borda sul da fatia. */
  row: number;
  side: [number, number, number];
}

/** Laterais 18% mais escuras que o miolo da fatia. */
export const SIDE_SHADE = 0.82;

/** Cor dominante de pixels RGBA (ignora os transparentes); `null` se não houver cor. */
export function dominant(px: Uint8ClampedArray): [number, number, number] | null {
  const count = new Map<number, number>();
  for (let p = 0; p < px.length; p += 4) {
    if (px[p + 3] <= 200) continue;
    const key = (px[p] << 16) | (px[p + 1] << 8) | px[p + 2];
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  let best = -1;
  let n = 0;
  for (const [key, c] of count)
    if (c > n) {
      n = c;
      best = key;
    }
  return best < 0 ? null : [best >> 16, (best >> 8) & 255, best & 255];
}

/**
 * Cores das fatias de uma caixa a partir dos pixels da frente (`w` × `rows`, RGBA): fatia `k`
 * (de baixo para cima) usa a linha `rows - 1 - k`. A cor dominante ignora as quinas e os pixels
 * transparentes; linha sem cor herda a de baixo.
 */
export function sliceSpec(front: Uint8ClampedArray, w: number, rows: number): SliceColor[] {
  const out: SliceColor[] = [];
  let last: [number, number, number] = [128, 128, 128];
  for (let k = 0; k < rows; k++) {
    const row = rows - 1 - k;
    const count = new Map<number, number>();
    for (let x = 1; x < w - 1; x++) {
      const p = (row * w + x) * 4;
      if (front[p + 3] <= 200) continue;
      const key = (front[p] << 16) | (front[p + 1] << 8) | front[p + 2];
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    let best = -1;
    let n = 0;
    for (const [key, c] of count)
      if (c > n) {
        n = c;
        best = key;
      }
    if (best >= 0) last = [best >> 16, (best >> 8) & 255, best & 255];
    out.push({ row, side: last });
  }
  return out;
}

export const shade = (c: [number, number, number], f: number): [number, number, number] => c.map((v) => Math.min(255, Math.round(v * f))) as [number, number, number];

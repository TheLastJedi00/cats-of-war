import { shadowDir } from "../hd/shadowDir";
import type { Box } from "./model";

/** Uma pilha posta na sala: canto do `rect` em px do mundo e as caixas dela. */
export interface PlacedStack {
  id: string;
  x: number;
  y: number;
  boxes: Box[];
}

export interface ShadowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** À noite a luz é a própria TV: o rack e a TV não fazem sombra. */
const NO_NIGHT_SHADOW = new Set(["rack", "tv"]);

/**
 * Sombras das fatias (spec 029): cada fatia de altura `k` projeta a pegada da caixa deslocada
 * `k · dirLuz`. A direção é a das sombras da spec 028 (`shadowDir`: de dia a janela; à noite
 * para longe da TV, até 700 px), medida no pé da pilha. Gerado uma vez por sala.
 */
export function shadowRects(stacks: PlacedStack[], night: boolean): ShadowRect[] {
  const out: ShadowRect[] = [];
  for (const st of stacks) {
    if (night && NO_NIGHT_SHADOW.has(st.id)) continue;
    const right = Math.max(...st.boxes.map((b) => b.x + b.w));
    const foot = Math.max(...st.boxes.map((b) => b.y + b.h));
    const dir = shadowDir(night, st.x + right / 2, st.y + foot);
    if (!dir) continue;
    for (const b of st.boxes)
      for (let k = b.z0; k < b.z1; k++) out.push({ x: st.x + b.x + k * dir.sx, y: st.y + b.y + k * dir.sy, w: b.w, h: b.h });
  }
  return out;
}

import { CATS, type CatId } from "./MatchService";

/**
 * Seleção ao vivo (spec 022), no estilo Pokémon Unite / Wild Rift: todos escolhem juntos e
 * quem confirma primeiro trava o gato. `taken` são os gatos travados por outros jogadores.
 */

/** Tempo para escolher; ao zerar, confirma o gato destacado. */
export const PICK_SECONDS = 30;

const free = (taken: readonly CatId[]) => CATS.filter((c) => !taken.includes(c));

/** Destaque ao abrir: o último gato usado, se estiver livre; senão o primeiro livre. */
export function initialHighlight(last: CatId | null, taken: readonly CatId[]): CatId {
  if (last && !taken.includes(last)) return last;
  return free(taken)[0] ?? CATS[0];
}

/** ←/→: o próximo gato livre na direção `dir`, dando a volta e pulando os travados. */
export function stepHighlight(current: CatId, dir: 1 | -1, taken: readonly CatId[]): CatId {
  const i = CATS.indexOf(current);
  for (let k = 1; k <= CATS.length; k++) {
    const next = CATS[(i + dir * k + CATS.length * k) % CATS.length];
    if (!taken.includes(next)) return next;
  }
  return current;
}

/**
 * O gato a usar agora: o destacado se ainda estiver livre; senão o próximo livre depois dele
 * (outro travou antes, ou o relógio zerou). null se não sobrou nenhum.
 */
export function autoPick(highlight: CatId, taken: readonly CatId[]): CatId | null {
  if (!taken.includes(highlight)) return highlight;
  const next = stepHighlight(highlight, 1, taken);
  return taken.includes(next) ? null : next;
}

/** Segundos que faltam (arredonda para cima, nunca abaixo de 0). */
export function pickSecondsLeft(startedAt: number, now: number): number {
  return Math.max(0, Math.ceil((startedAt + PICK_SECONDS * 1000 - now) / 1000));
}

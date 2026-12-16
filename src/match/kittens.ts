import { getCharacter } from "../data/characters";
import type { Level } from "../data/house";
import { critMultiplier, damageDealt, fighterStats } from "../combat/formulas";

/**
 * Ninhada em Ação (Coraline, spec 027): filhotes que seguem os aliados e dão patadas
 * nas baratas por perto. Sem Phaser e sem rede: o anfitrião aplica o dano (crédito
 * para a Coraline) e cada navegador calcula os mesmos parceiros para desenhar.
 */
export const KITTEN_MAX = 3;
/** No solo ou no treino, os filhotes ficam com a própria Coraline. */
export const KITTEN_SOLO = 2;
export const KITTEN_R = 44;
export const KITTEN_EVERY_S = 0.6;
export const KITTEN_BASE = 28;
export const KITTEN_S = 10;

const CORALINE = fighterStats(getCharacter("coraline").stats);

export interface KittenCat {
  uid: string;
  x: number;
  y: number;
  level: Level;
  fainted: boolean;
}

export interface KittenTarget {
  id: string;
  x: number;
  y: number;
  level: Level;
}

export interface Kitten {
  idx: number;
  /** uid do gato que o filhote acompanha. */
  partner: string;
  x: number;
  y: number;
  level: Level;
  /** Próxima patada (s). */
  nextAt: number;
  /** Última patada (s), para o desenho. */
  struckAt: number;
}

export interface KittenStrike {
  kitten: number;
  target: string;
}

const byUid = (a: { uid: string }, b: { uid: string }) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0);

/** Parceiros na hora do especial: 1 por aliado de pé (máx. 3); sem aliados, 2 com a dona. */
export function kittenPartners(owner: string, cats: { uid: string; fainted: boolean }[]): string[] {
  const allies = cats.filter((c) => c.uid !== owner && !c.fainted).sort(byUid);
  if (!allies.length) return Array(KITTEN_SOLO).fill(owner);
  return allies.slice(0, KITTEN_MAX).map((c) => c.uid);
}

/** Lugar do filhote em volta do parceiro (atrás e dos lados, para vários não se empilharem). */
export function kittenOffset(slot: number): { x: number; y: number } {
  const OFFS = [
    { x: -18, y: 8 },
    { x: 18, y: 8 },
    { x: 0, y: 16 },
  ];
  return OFFS[slot % OFFS.length];
}

/** Dano de uma patada de filhote, com a Garra e o crítico da Coraline. */
export function kittenDamage(reduction: number, rng: () => number = Math.random): { damage: number; crit: boolean } {
  const crit = rng() < CORALINE.critChance;
  return { damage: damageDealt({ base: KITTEN_BASE, damageMul: CORALINE.damageMul, reduction, critMul: critMultiplier(crit, false, false) }), crit };
}

/** Uma ninhada: os filhotes de um especial, do começo (`t0`) até `t0 + 10 s`. */
export class Litter {
  readonly kittens: Kitten[];
  readonly until: number;

  constructor(
    readonly owner: string,
    readonly t0: number,
    cats: KittenCat[],
  ) {
    this.until = t0 + KITTEN_S;
    this.kittens = kittenPartners(owner, cats).map((partner, idx) => {
      const p = cats.find((c) => c.uid === partner);
      return { idx, partner, x: p?.x ?? 0, y: p?.y ?? 0, level: p?.level ?? 0, nextAt: t0 + KITTEN_EVERY_S, struckAt: -1 };
    });
  }

  done(t: number): boolean {
    return t >= this.until - 1e-9;
  }

  /**
   * Segue os parceiros e escolhe as patadas deste quadro. Parceiro desmaiado ou fora da
   * sala: o filhote passa para outro gato de pé, sorteado de forma igual em todos os navegadores.
   */
  step(t: number, cats: KittenCat[], targets: KittenTarget[]): KittenStrike[] {
    if (this.done(t)) return [];
    const up = cats.filter((c) => !c.fainted).sort(byUid);
    const out: KittenStrike[] = [];
    for (const k of this.kittens) {
      let p = up.find((c) => c.uid === k.partner);
      if (!p && up.length) {
        p = up[(k.idx + Math.floor(this.t0) + Math.floor(t)) % up.length];
        k.partner = p.uid;
      }
      if (!p) continue;
      const slot = this.kittens.filter((o) => o.partner === k.partner && o.idx < k.idx).length;
      const off = kittenOffset(slot);
      k.x = p.x + off.x;
      k.y = p.y + off.y;
      k.level = p.level;
      if (t < k.nextAt - 1e-9) continue;
      let best: KittenTarget | null = null;
      let bd = KITTEN_R;
      for (const r of targets) {
        if (r.level !== k.level) continue;
        const d = Math.hypot(r.x - k.x, r.y - k.y);
        if (d <= bd) {
          bd = d;
          best = r;
        }
      }
      if (!best) continue;
      k.nextAt = t + KITTEN_EVERY_S;
      k.struckAt = t;
      out.push({ kitten: k.idx, target: best.id });
    }
    return out;
  }
}

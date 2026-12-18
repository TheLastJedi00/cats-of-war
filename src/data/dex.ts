import { fighterStats } from "../combat/formulas";
import { CHARACTERS, type Character } from "./characters";
import { MOBS, type Mob } from "./mobs";
import { MOVES_DATA, type Move, type Slot } from "./moves";

/** Entradas de gatos da Dex, na ordem do número. */
export function dexCats(): Character[] {
  return [...CHARACTERS].sort((a, b) => a.number - b.number);
}

/** Entradas de mobs hostis da Dex, na ordem do número. */
export function dexMobs(): Mob[] {
  return [...MOBS].sort((a, b) => a.number - b.number);
}

/** "1/2 catalogados": mobs liberados de todos (spec 030). */
export function mobCatalogText(mobs: readonly Mob[], unlocked: number): string {
  return `${unlocked}/${mobs.length} ${mobs.length === 1 ? "catalogado" : "catalogados"}`;
}

/** "#001" para gatos, "#M01" para mobs. */
export function dexNumber(n: number, kind: "cat" | "mob"): string {
  return kind === "cat" ? `#${String(n).padStart(3, "0")}` : `#M${String(n).padStart(2, "0")}`;
}

/** Próximo índice andando `d` casas, com volta. */
export function wrapIndex(i: number, d: number, length: number): number {
  if (length <= 0) return 0;
  return (((i + d) % length) + length) % length;
}

const px = (n: number) => `${n} px`;

export function shapeLabel(m: Move): string {
  const r = m.range;
  switch (m.shape) {
    case "melee":
      return `Corpo a corpo · ${px(r as number)}`;
    case "line":
      return Array.isArray(r) ? `Linha · ${r[0]} a ${px(r[1])}` : `Linha · ${px(r as number)}`;
    case "circle_self":
      return `Área ao redor · raio ${px(m.radius!)}`;
    case "circle_target":
      return `Área a distância · raio ${px(m.radius!)}, até ${px(r as number)}`;
    case "cone":
      return `Cone de ${m.angle}° · ${px(r as number)}`;
    case "target_blink":
      return `Alvo · até ${px(r as number)}`;
    case "self":
      return "Em si mesmo";
  }
}

export function rechargeLabel(m: Move): string {
  const rc = m.recharge;
  switch (rc.type) {
    case "ataque":
      return "Intervalo pela Agilidade";
    case "recarga":
      return `Recarga ${rc.seconds} s`;
    case "segurar":
      return `Segurar · recarga ${rc.seconds} s`;
    case "cargas":
      return `${rc.charges} cargas · ${rc.seconds} s cada`;
    case "ao_sair":
      return `Recarga ${rc.seconds} s depois do efeito`;
    case "energia":
      return "Energia";
  }
}

/** Dano base como texto, ou null para golpes sem dano. */
export function damageLabel(m: Move): string | null {
  const d = m.damageBase;
  const base = Array.isArray(d) ? `${d[0]} a ${d[1]}` : d > 0 ? String(d) : null;
  if (!base) return null;
  const times = m.ticks ?? m.hits;
  return times ? `${base} × ${times}` : base;
}

const SLOT_NAMES: Record<Slot, string> = { padrao: "Padrão", golpe1: "Golpe 1", golpe2: "Golpe 2", especial: "Especial" };
export const slotLabel = (s: Slot) => SLOT_NAMES[s];
export const slotKey = (s: Slot) => MOVES_DATA.rules.keys[s];

export interface CatDerived {
  hp: number;
  /** Redução de dano, em %. */
  reduction: number;
  /** px/s */
  speed: number;
  /** Raio em que inimigos detectam o gato, px. */
  detection: number;
  /** Chance de crítico, em %. */
  crit: number;
  /** Recarga do salto, em s. */
  jumpCooldown: number;
}

export function catDerived(c: Character): CatDerived {
  const f = fighterStats(c.stats);
  return {
    hp: f.hp,
    reduction: Math.round(f.reduction * 100),
    speed: Math.round(f.speed),
    detection: Math.round(160 - c.stats.furtividade * 1.2),
    crit: Math.round(f.critChance * 1000) / 10,
    jumpCooldown: Math.round(f.jumpCooldown * 100) / 100,
  };
}

import type { ClassId } from "./characters";
import raw from "./moves.json";

export type Slot = "padrao" | "golpe1" | "golpe2" | "especial";
export type RechargeType = "ataque" | "recarga" | "segurar" | "cargas" | "ao_sair" | "energia";
export type Shape = "melee" | "line" | "circle_self" | "circle_target" | "cone" | "target_blink" | "self";
export type FighterId = "chico" | "nezuko" | "neskau" | "cabral" | "coraline";

export interface Recharge {
  type: RechargeType;
  /** Recarga em segundos (recarga, segurar, cargas, ao_sair). */
  seconds?: number;
  /** Segurar: tempo para a carga completa. */
  holdMs?: number;
  /** Cargas: quantos usos guarda. */
  charges?: number;
  formula?: string;
}

export interface Move {
  id: string;
  /** Dono do golpe. A Patada não tem: é de todos. */
  cat?: FighterId;
  slot: Slot;
  name: string;
  ability?: string;
  shape: Shape;
  /** Alcance em px. Na Barrigada é [mínimo, máximo], conforme a carga. */
  range?: number | [number, number];
  width?: number;
  radius?: number;
  /** Abertura do cone, em graus. */
  angle?: number;
  damageBase: number | [number, number];
  /** Tempestade de Pelos e Surto Laranja: quantas vezes causa dano. */
  ticks?: number;
  /** Miau-Miau-Miau: quantas patadas. */
  hits?: number;
  recharge: Recharge;
  /** Golpe físico: tomba móveis e derruba itens da sala (spec 008). */
  physical?: boolean;
  effects?: string[];
  description: string;
  why?: string;
}

export interface BasicMove extends Move {
  boosted: Record<FighterId, string>;
}

export interface JumpStats {
  /** Altura máxima do salto, em px. */
  height: number;
  airMs: number;
  /** Distância percorrida no ar, em px. */
  distance: number;
  note: string;
}

export interface EnergySource {
  label: string;
  description: string;
}

interface MovesData {
  rules: Record<string, unknown> & { keys: Record<"move" | Slot | "salto", string> };
  recharge: Record<RechargeType, string>;
  energySources: Record<ClassId, EnergySource>;
  jump: { name: string; description: string; formula: string; frames: string; cats: Record<FighterId, JumpStats> };
  basic: BasicMove;
  moves: Move[];
}

const data = raw as unknown as MovesData;

export const MOVES_DATA = data;
export const BASIC = data.basic;
export const SLOTS: Slot[] = ["padrao", "golpe1", "golpe2", "especial"];
export const RECHARGE_LABELS = data.recharge;
export const ENERGY_SOURCES = data.energySources;

/** Os 4 golpes de um gato, na ordem dos slots: Patada, Golpe 1, Golpe 2, Especial. */
export function movesFor(cat: FighterId): Move[] {
  const own = data.moves.filter((m) => m.cat === cat);
  return SLOTS.map((slot) => (slot === "padrao" ? { ...data.basic, cat } : own.find((m) => m.slot === slot)!));
}

export function moveIn(cat: FighterId, slot: Slot): Move {
  return movesFor(cat).find((m) => m.slot === slot)!;
}

export function jumpStats(cat: FighterId): JumpStats {
  return data.jump.cats[cat];
}

import raw from "./characters.json";

export type ClassId = "tank" | "stealth" | "speedster" | "allrounder" | "support";
export type StatId = "vigor" | "garra" | "pelagem" | "agilidade" | "furtividade" | "instinto";
export type AnimId = "sit" | "stand" | "run_right" | "run_left" | "run_up" | "run_down" | "jump_right" | "jump_left";

export interface Ability {
  type: string;
  name: string;
  cooldown: number | null;
  description: string;
}

export interface Character {
  id: string;
  number: number;
  name: string;
  breed: string;
  class: ClassId;
  bio: string;
  height: string;
  weight: string;
  favoriteFood: string;
  personality: string[];
  /** "Nome: motivo." */
  strongAgainst: string;
  weakAgainst: string;
  stats: Record<StatId, number>;
  abilities: Ability[];
}

export interface GameClass {
  name: string;
  color: string;
  mechanic: string;
  mechanicDescription: string;
}

export interface Attribute {
  id: StatId;
  name: string;
  description: string;
  formula: string;
}

const data = raw as unknown as {
  attributes: Attribute[];
  rules: { scale: string; budget: number; note: string };
  classes: Record<ClassId, GameClass>;
  characters: Character[];
};

export const ATTRIBUTES = data.attributes;
export const ATTRIBUTE_RULES = data.rules;
export const CLASSES = data.classes;
export const CHARACTERS = data.characters;

/** Ritmo das animações por classe (spec 001; 027): Tank 0,75×, All-Rounder 1,05×, Speedster 1,4×. */
export const ANIM_PACE: Record<ClassId, number> = { tank: 0.75, stealth: 1, speedster: 1.4, allrounder: 1.05, support: 1 };

/** FPS base de cada animação (spec 001), antes do ritmo da classe. */
export const ANIM_FPS: Record<AnimId, number> = {
  sit: 4,
  stand: 4,
  run_right: 10,
  run_left: 10,
  run_up: 8,
  run_down: 8,
  jump_right: 10,
  jump_left: 10,
};

/** Quadros de cada animação: 4, e 5 no salto (agacha, impulso, subindo, descendo, pouso). */
export const ANIM_FRAMES: Record<AnimId, number> = {
  sit: 4,
  stand: 4,
  run_right: 4,
  run_left: 4,
  run_up: 4,
  run_down: 4,
  jump_right: 5,
  jump_left: 5,
};

export const isJumpAnim = (a: AnimId) => a === "jump_right" || a === "jump_left";

export const ANIM_IDS = Object.keys(ANIM_FPS) as AnimId[];

export function getCharacter(id: string): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function animFps(cls: ClassId, anim: AnimId): number {
  return ANIM_FPS[anim] * ANIM_PACE[cls];
}

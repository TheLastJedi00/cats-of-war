import type { FighterId } from "../data/moves";
import { sfx, type SfxRecipe, type TriggerOptions } from "./sfx";

interface SoundDef {
  recipe: SfxRecipe;
  cooldownMs?: number;
  durationMs?: number;
}

const RECIPES = {
  // --- Movimento, colisão e ambiente ---
  collision: {
    cooldownMs: 250,
    durationMs: 110,
    recipe: (b) => {
      b.tone({ type: "triangle", freq: 130, toFreq: 52, dur: 0.09, vol: 0.55 });
      b.noise({ dur: 0.06, vol: 0.25, filter: "lowpass", freq: 380 });
    },
  },
  jump: {
    cooldownMs: 80,
    durationMs: 150,
    recipe: (b) => {
      b.tone({ type: "square", freq: 210, toFreq: 520, dur: 0.13, vol: 0.32 });
      b.tone({ type: "triangle", freq: 260, toFreq: 600, dur: 0.11, delay: 0.02, vol: 0.22 });
    },
  },
  jump_bounce: {
    cooldownMs: 100,
    durationMs: 260,
    recipe: (b) => {
      b.tone({ type: "sine", freq: 180, toFreq: 560, dur: 0.11, vol: 0.48 });
      b.tone({ type: "sine", freq: 520, toFreq: 300, dur: 0.07, delay: 0.1, vol: 0.35 });
      b.tone({ type: "sine", freq: 300, toFreq: 720, dur: 0.09, delay: 0.16, vol: 0.3 });
    },
  },
  land: {
    cooldownMs: 80,
    durationMs: 100,
    recipe: (b) => {
      b.tone({ type: "triangle", freq: 145, toFreq: 68, dur: 0.08, vol: 0.4 });
      b.noise({ dur: 0.05, vol: 0.18, filter: "lowpass", freq: 500 });
    },
  },
  slip: {
    cooldownMs: 260,
    durationMs: 260,
    recipe: (b) => {
      b.tone({ type: "sine", freq: 640, toFreq: 230, dur: 0.14, vol: 0.4 });
      b.tone({ type: "sine", freq: 230, toFreq: 510, dur: 0.11, delay: 0.12, vol: 0.32 });
      b.noise({ dur: 0.12, delay: 0.04, vol: 0.22, filter: "bandpass", freq: 1400, toFreq: 650, q: 1.8 });
    },
  },

  // --- Itens caindo e móveis quebrando ---
  item_fall: {
    cooldownMs: 60,
    durationMs: 240,
    recipe: (b) => {
      b.tone({ type: "triangle", freq: 540, toFreq: 190, dur: 0.22, vol: 0.32 });
    },
  },
  remote_click: {
    cooldownMs: 80,
    durationMs: 90,
    recipe: (b) => {
      b.tone({ type: "square", freq: 1150, toFreq: 680, dur: 0.045, vol: 0.34 });
      b.noise({ dur: 0.035, vol: 0.3, filter: "highpass", freq: 1800 });
    },
  },
  slipper_hit: {
    cooldownMs: 70,
    durationMs: 140,
    recipe: (b) => {
      b.tone({ type: "triangle", freq: 230, toFreq: 75, dur: 0.1, vol: 0.52 });
      b.noise({ dur: 0.08, vol: 0.38, filter: "bandpass", freq: 720, q: 1.2 });
    },
  },
  chair_fall: {
    cooldownMs: 120,
    durationMs: 260,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 155, toFreq: 48, dur: 0.18, vol: 0.55 });
      b.noise({ dur: 0.2, vol: 0.42, filter: "lowpass", freq: 620, toFreq: 180 });
      b.tone({ type: "triangle", freq: 110, toFreq: 52, dur: 0.1, delay: 0.12, vol: 0.35 });
    },
  },
  glass_break: {
    cooldownMs: 80,
    durationMs: 360,
    recipe: (b) => {
      b.noise({ dur: 0.22, vol: 0.48, filter: "highpass", freq: 2400 });
      b.tone({ type: "triangle", freq: 2350, toFreq: 1650, dur: 0.07, vol: 0.3 });
      b.tone({ type: "triangle", freq: 3150, toFreq: 2100, dur: 0.08, delay: 0.04, vol: 0.28 });
      b.tone({ type: "triangle", freq: 1820, toFreq: 1180, dur: 0.09, delay: 0.09, vol: 0.24 });
      // Respingo d'água logo após o estilhaço
      b.noise({ dur: 0.2, delay: 0.08, vol: 0.3, filter: "bandpass", freq: 1400, toFreq: 480, q: 1.4 });
    },
  },
  plant_fall: {
    cooldownMs: 120,
    durationMs: 240,
    recipe: (b) => {
      b.noise({ dur: 0.22, vol: 0.32, filter: "bandpass", freq: 950, toFreq: 420, q: 1.3 });
      b.tone({ type: "triangle", freq: 200, toFreq: 105, dur: 0.2, vol: 0.35 });
    },
  },
  plant_break: {
    cooldownMs: 120,
    durationMs: 380,
    recipe: (b) => {
      // Barro/cerâmica espatifando + terra espalhando
      b.tone({ type: "triangle", freq: 135, toFreq: 46, dur: 0.18, vol: 0.58 });
      b.noise({ dur: 0.26, vol: 0.5, filter: "bandpass", freq: 1650, toFreq: 460, q: 1.1 });
      b.tone({ type: "square", freq: 780, toFreq: 310, dur: 0.07, delay: 0.03, vol: 0.25 });
      b.tone({ type: "square", freq: 540, toFreq: 210, dur: 0.08, delay: 0.08, vol: 0.22 });
      b.noise({ dur: 0.18, delay: 0.12, vol: 0.28, filter: "lowpass", freq: 520 });
    },
  },
  tv_fall: {
    cooldownMs: 120,
    durationMs: 280,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 170, toFreq: 62, dur: 0.25, vol: 0.45 });
      b.noise({ dur: 0.2, vol: 0.26, filter: "lowpass", freq: 500 });
    },
  },
  tv_break: {
    cooldownMs: 120,
    durationMs: 460,
    recipe: (b) => {
      // Impacto pesado + tela estourando + faísca elétrica
      b.tone({ type: "sawtooth", freq: 115, toFreq: 36, dur: 0.26, vol: 0.65 });
      b.noise({ dur: 0.28, vol: 0.55, filter: "highpass", freq: 1900 });
      b.tone({ type: "triangle", freq: 2400, toFreq: 1200, dur: 0.09, delay: 0.04, vol: 0.28 });
      b.tone({ type: "square", freq: 920, toFreq: 1850, dur: 0.06, delay: 0.14, vol: 0.28 });
      b.tone({ type: "sawtooth", freq: 1650, toFreq: 620, dur: 0.1, delay: 0.2, vol: 0.24 });
      b.noise({ dur: 0.12, delay: 0.16, vol: 0.3, filter: "bandpass", freq: 3200, q: 3 });
    },
  },

  // --- Ataques dedicados: básico e 3ª patada por classe ---
  atk_patada: {
    cooldownMs: 60,
    durationMs: 110,
    recipe: (b) => {
      b.tone({ type: "triangle", freq: 350, toFreq: 165, dur: 0.08, vol: 0.42 });
      b.noise({ dur: 0.06, vol: 0.28, filter: "bandpass", freq: 1400, q: 1.5 });
    },
  },
  atk_patada_chico: {
    cooldownMs: 80,
    durationMs: 180,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 175, toFreq: 52, dur: 0.15, vol: 0.56 });
      b.tone({ type: "sine", freq: 110, toFreq: 42, dur: 0.16, vol: 0.5 });
      b.noise({ dur: 0.09, vol: 0.34, filter: "lowpass", freq: 480 });
    },
  },
  atk_patada_nezuko: {
    cooldownMs: 80,
    durationMs: 170,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 1020, toFreq: 270, dur: 0.12, vol: 0.4 });
      b.noise({ dur: 0.11, vol: 0.36, filter: "highpass", freq: 2200 });
    },
  },
  atk_patada_neskau: {
    cooldownMs: 80,
    durationMs: 160,
    recipe: (b) => {
      b.tone({ type: "square", freq: 860, toFreq: 1380, dur: 0.06, vol: 0.36 });
      b.tone({ type: "square", freq: 1320, toFreq: 540, dur: 0.08, delay: 0.055, vol: 0.32 });
      b.noise({ dur: 0.06, delay: 0.02, vol: 0.24, filter: "bandpass", freq: 2800, q: 2.5 });
    },
  },

  // --- Ataques dedicados: Chico (Tank) ---
  atk_barrigada: {
    cooldownMs: 120,
    durationMs: 280,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 120, toFreq: 225, dur: 0.09, vol: 0.45 });
      b.tone({ type: "sawtooth", freq: 210, toFreq: 54, dur: 0.19, delay: 0.08, vol: 0.6 });
      b.noise({ dur: 0.16, delay: 0.07, vol: 0.4, filter: "lowpass", freq: 520 });
    },
  },
  atk_miado_trovao: {
    cooldownMs: 150,
    durationMs: 420,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 260, toFreq: 92, dur: 0.28, vol: 0.52 });
      b.noise({ dur: 0.3, delay: 0.04, vol: 0.42, filter: "lowpass", freq: 900, toFreq: 240 });
      b.tone({ type: "triangle", freq: 440, toFreq: 660, dur: 0.18, delay: 0.16, vol: 0.3 });
    },
  },
  atk_muralha_de_pelos: {
    cooldownMs: 150,
    durationMs: 360,
    recipe: (b) => {
      b.tone({ type: "square", freq: 190, toFreq: 380, dur: 0.18, vol: 0.4 });
      b.tone({ type: "triangle", freq: 285, toFreq: 570, dur: 0.22, delay: 0.08, vol: 0.38 });
      b.noise({ dur: 0.18, vol: 0.28, filter: "bandpass", freq: 1100, toFreq: 2200, q: 2 });
    },
  },

  // --- Ataques dedicados: Nezuko (Stealth) ---
  atk_sumico: {
    cooldownMs: 120,
    durationMs: 260,
    recipe: (b) => {
      b.noise({ dur: 0.22, vol: 0.38, filter: "bandpass", freq: 1500, toFreq: 320, q: 1.5 });
      b.tone({ type: "sine", freq: 420, toFreq: 190, dur: 0.18, vol: 0.3 });
    },
  },
  atk_unhada_na_sombra: {
    cooldownMs: 120,
    durationMs: 280,
    recipe: (b) => {
      b.tone({ type: "sine", freq: 580, toFreq: 180, dur: 0.08, vol: 0.32 });
      b.tone({ type: "sawtooth", freq: 1450, toFreq: 320, dur: 0.15, delay: 0.07, vol: 0.48 });
      b.noise({ dur: 0.12, delay: 0.07, vol: 0.42, filter: "highpass", freq: 2600 });
    },
  },
  atk_tempestade_de_pelos: {
    cooldownMs: 150,
    durationMs: 420,
    recipe: (b) => {
      b.noise({ dur: 0.38, vol: 0.44, filter: "bandpass", freq: 520, toFreq: 2100, q: 1.8 });
      b.tone({ type: "triangle", freq: 310, toFreq: 540, dur: 0.18, vol: 0.3 });
      b.tone({ type: "triangle", freq: 540, toFreq: 250, dur: 0.2, delay: 0.17, vol: 0.28 });
    },
  },

  // --- Ataques dedicados: Neskau (Speedster) ---
  atk_arranque: {
    cooldownMs: 80,
    durationMs: 200,
    recipe: (b) => {
      b.tone({ type: "square", freq: 420, toFreq: 1220, dur: 0.14, vol: 0.38 });
      b.noise({ dur: 0.14, vol: 0.3, filter: "highpass", freq: 1800 });
    },
  },
  atk_miau_miau_miau: {
    cooldownMs: 120,
    durationMs: 420,
    recipe: (b) => {
      const freqs = [560, 680, 620, 760, 880];
      freqs.forEach((f, i) => {
        b.tone({ type: "square", freq: f, toFreq: f * 0.58, dur: 0.055, delay: i * 0.075, vol: 0.3 });
      });
    },
  },
  atk_tres_da_manha: {
    cooldownMs: 150,
    durationMs: 440,
    recipe: (b) => {
      const notes = [523, 659, 784, 1046];
      notes.forEach((f, i) => {
        b.tone({ type: "square", freq: f, toFreq: f * 1.06, dur: 0.095, delay: i * 0.075, vol: 0.34 });
      });
      b.tone({ type: "triangle", freq: 1046, toFreq: 1568, dur: 0.14, delay: 0.28, vol: 0.32 });
    },
  },

  // --- Ataques dedicados: Barata (Mob) ---
  atk_barata_mordida: {
    cooldownMs: 90,
    durationMs: 110,
    recipe: (b) => {
      b.tone({ type: "square", freq: 680, toFreq: 210, dur: 0.06, vol: 0.36 });
      b.noise({ dur: 0.05, vol: 0.32, filter: "bandpass", freq: 2100, q: 2.2 });
    },
  },
  atk_barata_investida: {
    cooldownMs: 120,
    durationMs: 240,
    recipe: (b) => {
      b.tone({ type: "sawtooth", freq: 310, toFreq: 600, dur: 0.09, vol: 0.34 });
      b.tone({ type: "sawtooth", freq: 580, toFreq: 230, dur: 0.13, delay: 0.08, vol: 0.36 });
      b.noise({ dur: 0.18, vol: 0.24, filter: "bandpass", freq: 1600, toFreq: 900, q: 2.5 });
    },
  },
} satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof RECIPES;

/** Sons enviados pelo canal multiplayer `roomMatch/{roomId}/sfx` (ataques e ações de outros gatos). */
export const NET_SFX_IDS = [
  "jump",
  "jump_bounce",
  "slip",
  "atk_patada",
  "atk_patada_chico",
  "atk_patada_nezuko",
  "atk_patada_neskau",
  "atk_barrigada",
  "atk_miado_trovao",
  "atk_muralha_de_pelos",
  "atk_sumico",
  "atk_unhada_na_sombra",
  "atk_tempestade_de_pelos",
  "atk_arranque",
  "atk_miau_miau_miau",
  "atk_tres_da_manha",
] as const satisfies readonly SoundId[];

export type NetSfxId = (typeof NET_SFX_IDS)[number];

/** Mapeamento exclusivo 1:1 de cada habilidade em `moves.json` para seu som dedicado. */
export const MOVE_SOUNDS: Record<string, NetSfxId> = {
  barrigada: "atk_barrigada",
  "miado-trovao": "atk_miado_trovao",
  "muralha-de-pelos": "atk_muralha_de_pelos",
  sumico: "atk_sumico",
  "unhada-na-sombra": "atk_unhada_na_sombra",
  "tempestade-de-pelos": "atk_tempestade_de_pelos",
  arranque: "atk_arranque",
  "miau-miau-miau": "atk_miau_miau_miau",
  "tres-da-manha": "atk_tres_da_manha",
};

/** Som da 3ª patada potencializada de cada personagem. */
export const BOOSTED_PATADA_SOUNDS: Record<FighterId, NetSfxId> = {
  chico: "atk_patada_chico",
  nezuko: "atk_patada_nezuko",
  neskau: "atk_patada_neskau",
};

/** Mapeamento exclusivo 1:1 de cada ataque de mob (`${mobId}:${attackId}`) para seu som dedicado. */
export const MOB_ATTACK_SOUNDS: Record<string, SoundId> = {
  "barata:mordida": "atk_barata_mordida",
  "barata:investida": "atk_barata_investida",
};

export function basicAttackSoundId(cat: string, boosted: boolean): NetSfxId {
  return boosted ? (BOOSTED_PATADA_SOUNDS[cat as FighterId] ?? "atk_patada") : "atk_patada";
}

export function moveSoundId(moveId: string): NetSfxId {
  return MOVE_SOUNDS[moveId] ?? "atk_patada";
}

export function mobAttackSoundId(mobId: string, attackId: string): SoundId | null {
  return MOB_ATTACK_SOUNDS[`${mobId}:${attackId}`] ?? null;
}

/** Volume atenuado usado para sons sincronizados de outros jogadores. */
export const REMOTE_SFX_GAIN = 0.65;

/** Toca um efeito sonoro do catálogo. */
export function playSfx(id: SoundId, opts: Pick<TriggerOptions, "gain" | "cooldownMs"> = {}): boolean {
  const def = RECIPES[id];
  return sfx.trigger(id, def.recipe, {
    cooldownMs: opts.cooldownMs ?? def.cooldownMs,
    durationMs: def.durationMs,
    gain: opts.gain,
  });
}

export const ALL_SOUND_IDS = Object.keys(RECIPES) as SoundId[];

import { describe, expect, it } from "vitest";
import { CHARACTERS } from "../data/characters";
import { MOBS } from "../data/mobs";
import { MOVES_DATA } from "../data/moves";
import {
  ALL_SOUND_IDS,
  basicAttackSoundId,
  BOOSTED_PATADA_SOUNDS,
  MOB_ATTACK_SOUNDS,
  mobAttackSoundId,
  MOVE_SOUNDS,
  moveSoundId,
  NET_SFX_IDS,
  type SoundId,
} from "./sounds";

describe("catálogo de sons (Spec 011)", () => {
  it("possui som exclusivo dedicado para cada habilidade de personagem em moves.json", () => {
    const used = new Set<SoundId>();
    for (const m of MOVES_DATA.moves) {
      const id = MOVE_SOUNDS[m.id];
      expect(id, `falta som para habilidade ${m.id}`).toBeDefined();
      expect(ALL_SOUND_IDS).toContain(id);
      expect(used.has(id), `som duplicado ${id} para ${m.id}`).toBe(false);
      used.add(id);
      expect(moveSoundId(m.id)).toBe(id);
    }
  });

  it("possui som exclusivo para a 3ª patada potencializada de cada personagem", () => {
    const used = new Set<SoundId>(["atk_patada"]);
    for (const c of CHARACTERS) {
      const id = BOOSTED_PATADA_SOUNDS[c.id];
      expect(id).toBeDefined();
      expect(used.has(id)).toBe(false);
      used.add(id);
      expect(basicAttackSoundId(c.id, true)).toBe(id);
      expect(basicAttackSoundId(c.id, false)).toBe("atk_patada");
    }
  });

  it("possui som exclusivo dedicado para cada ataque de mob em mobs.json", () => {
    const used = new Set<SoundId>([...Object.values(MOVE_SOUNDS), ...Object.values(BOOSTED_PATADA_SOUNDS), "atk_patada"]);
    for (const mob of MOBS) {
      for (const atk of mob.attacks) {
        const key = `${mob.id}:${atk.id}`;
        const id = MOB_ATTACK_SOUNDS[key];
        expect(id, `falta som para ataque de mob ${key}`).toBeDefined();
        expect(ALL_SOUND_IDS).toContain(id);
        expect(used.has(id), `som duplicado ${id} para ${key}`).toBe(false);
        used.add(id);
        expect(mobAttackSoundId(mob.id, atk.id)).toBe(id);
      }
    }
  });

  it("todos os NET_SFX_IDS existem no catálogo principal", () => {
    for (const id of NET_SFX_IDS) {
      expect(ALL_SOUND_IDS).toContain(id);
    }
  });
});

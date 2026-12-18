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
  soundDuration,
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
      const id = basicAttackSoundId(c.id, true);
      expect(id).toBeDefined();
      expect(id).not.toBe("atk_patada");
      expect(used.has(id)).toBe(false);
      used.add(id);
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

  it("golpes duram o suficiente para contar o golpe (revisão 1): patada ≥ 0,2 s, os outros ≥ 0,35 s, nada passa de 1,7 s", () => {
    expect(soundDuration("atk_patada")).toBeGreaterThanOrEqual(0.2);
    const heavy = [...Object.values(MOVE_SOUNDS), ...Object.values(BOOSTED_PATADA_SOUNDS), "atk_barata_investida"] as SoundId[];
    for (const id of heavy) expect(soundDuration(id), id).toBeGreaterThanOrEqual(0.35);
    // O zumbido dos especiais (spec 015) dura o efeito inteiro e é cortado no fim: fica de fora.
    for (const id of ALL_SOUND_IDS.filter((id) => !id.endsWith("_loop"))) expect(soundDuration(id), id).toBeLessThanOrEqual(1.7);
    expect(soundDuration("atk_miado_trovao")).toBeGreaterThanOrEqual(1.2);
    expect(soundDuration("atk_tres_da_manha")).toBeGreaterThanOrEqual(1.4);
  });

  it("spec 027: comer item tem som próprio, curto e audível, e vai pela rede", () => {
    expect(NET_SFX_IDS).toContain("item_comer");
    expect(soundDuration("item_comer")).toBeGreaterThanOrEqual(0.35);
    expect(soundDuration("item_comer")).toBeLessThanOrEqual(0.8);
    expect(soundDuration("atk_surto_laranja")).toBeGreaterThanOrEqual(0.8);
    expect(soundDuration("atk_ninhada_em_acao")).toBeGreaterThanOrEqual(0.8);
  });

  it("spec 030: sons da Mariposa e o espirro do gato existem e duram o bastante para serem ouvidos", () => {
    for (const id of ["atk_mariposa_po", "atk_mariposa_mergulho", "moth_dive_warn", "moth_interrupt", "cat_stun"] as SoundId[]) {
      expect(ALL_SOUND_IDS, id).toContain(id);
      expect(soundDuration(id), id).toBeGreaterThanOrEqual(0.35);
      expect(soundDuration(id), id).toBeLessThanOrEqual(1);
    }
    expect(mobAttackSoundId("mariposa", "po-das-asas")).toBe("atk_mariposa_po");
    expect(mobAttackSoundId("mariposa", "mergulho")).toBe("atk_mariposa_mergulho");
  });

  it("contagem (spec 016): bip cabe no segundo de cada número, Já! e cancelar não são curtos demais", () => {
    expect(soundDuration("countdown_bip")).toBeGreaterThanOrEqual(0.3);
    expect(soundDuration("countdown_bip")).toBeLessThanOrEqual(0.8);
    expect(soundDuration("countdown_ja")).toBeGreaterThanOrEqual(0.8);
    expect(soundDuration("countdown_cancel")).toBeGreaterThanOrEqual(0.4);
  });

  it("interface (spec 019): os 6 sons existem, nenhum abaixo de 0,1 s, perigo ≥ 0,4 s, curtos para repetir", () => {
    const ui = ["ui_cursor", "ui_confirm", "ui_back", "ui_toggle_on", "ui_toggle_off", "ui_danger"] as SoundId[];
    for (const id of ui) {
      expect(ALL_SOUND_IDS, id).toContain(id);
      expect(soundDuration(id), id).toBeGreaterThanOrEqual(0.1);
      expect(soundDuration(id), id).toBeLessThanOrEqual(0.6);
    }
    expect(soundDuration("ui_cursor")).toBeLessThan(soundDuration("ui_confirm"));
    expect(soundDuration("ui_danger")).toBeGreaterThanOrEqual(0.4);
  });

  it("spec 022: travar o gato e convite existem, com duração para serem ouvidos", () => {
    for (const id of ["ui_lock", "ui_invite"] as SoundId[]) expect(ALL_SOUND_IDS, id).toContain(id);
    expect(soundDuration("ui_lock")).toBeGreaterThanOrEqual(0.3);
    expect(soundDuration("ui_lock")).toBeLessThanOrEqual(0.6);
    expect(soundDuration("ui_invite")).toBeGreaterThanOrEqual(0.5);
    expect(soundDuration("ui_invite")).toBeLessThanOrEqual(0.9);
  });

  it("todas as partituras são válidas para o chip (notas conhecidas, volume 0–15, quadros inteiros)", async () => {
    const { renderChannel, CHANNELS } = await import("./chip");
    const { RECIPES_FOR_TEST } = await import("./sounds");
    for (const [id, def] of Object.entries(RECIPES_FOR_TEST)) {
      let any = false;
      for (const c of CHANNELS) {
        const ch = def[c];
        if (!ch) continue;
        any = true;
        for (const [, vol, frames, , volTo] of ch.steps) {
          expect(Number.isInteger(frames) && frames > 0, `${id}.${c} quadros`).toBe(true);
          expect(vol >= 0 && vol <= 15 && (volTo === undefined || (volTo >= 0 && volTo <= 15)), `${id}.${c} volume`).toBe(true);
        }
        expect(() => renderChannel(ch), `${id}.${c}`).not.toThrow();
      }
      expect(any, id).toBe(true);
    }
  });
});

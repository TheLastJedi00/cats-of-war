import { describe, expect, it, vi } from "vitest";
import { SPECIAL_SOUNDS, SpecialSound, specialForOpening } from "./specialSound";
import { RECIPES_FOR_TEST, soundDuration, type SoundId } from "./sounds";
import { soundFrames } from "./chip";

function setup() {
  const played: SoundId[] = [];
  const stops: SoundId[] = [];
  const play = vi.fn((id: SoundId) => {
    played.push(id);
    return { stop: () => stops.push(id) };
  });
  return { s: new SpecialSound(play), played, stops, play };
}

describe("som dos especiais de 10 s (spec 015)", () => {
  it("todos os especiais têm zumbido e fim no catálogo, e o zumbido cobre os 10 s", () => {
    expect(Object.keys(SPECIAL_SOUNDS)).toEqual(expect.arrayContaining(["surto-laranja", "ninhada-em-acao"]));
    for (const s of Object.values(SPECIAL_SOUNDS)) {
      expect(RECIPES_FOR_TEST[s.loop]).toBeDefined();
      expect(RECIPES_FOR_TEST[s.end]).toBeDefined();
      expect(soundFrames(RECIPES_FOR_TEST[s.loop]) / 60).toBeGreaterThanOrEqual(10);
      // Fim não muito curto (sons do jogo têm corpo).
      expect(soundDuration(s.end)).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("zumbido entra quando a abertura acaba e para no fim do efeito, com o som de fim", () => {
    const { s, played, stops } = setup();
    const open = soundDuration("atk_muralha_de_pelos");
    s.start("muralha-de-pelos", 0, 10);
    s.update(open - 0.01);
    expect(played).toEqual([]);
    s.update(open);
    expect(played).toEqual(["atk_muralha_de_pelos_loop"]);
    s.update(5);
    expect(played).toHaveLength(1);
    s.update(10);
    expect(stops).toEqual(["atk_muralha_de_pelos_loop"]);
    expect(played).toEqual(["atk_muralha_de_pelos_loop", "atk_muralha_de_pelos_fim"]);
    expect(s.active).toBe(false);
  });

  it("cancelar corta o zumbido sem tocar o fim", () => {
    const { s, played, stops } = setup();
    s.start("tres-da-manha", 0, 10);
    s.update(3);
    s.cancel();
    s.update(11);
    expect(stops).toEqual(["atk_tres_da_manha_loop"]);
    expect(played).toEqual(["atk_tres_da_manha_loop"]);
  });

  it("som desligado: tenta o zumbido de novo nos quadros seguintes", () => {
    const play = vi.fn<(id: SoundId) => null>(() => null);
    const s = new SpecialSound(play);
    s.start("tempestade-de-pelos", 0, 10);
    s.update(2);
    s.update(2.1);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("outros golpes não têm zumbido", () => {
    const { s, played } = setup();
    s.start("barrigada", 0, 10);
    s.update(11);
    expect(played).toEqual([]);
  });

  it("reconhece o especial pela abertura (os aliados recebem só ela)", () => {
    expect(specialForOpening("atk_tempestade_de_pelos")).toBe("tempestade-de-pelos");
    expect(specialForOpening("atk_patada")).toBeNull();
  });
});

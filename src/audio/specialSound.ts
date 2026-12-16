import type { SfxVoice } from "./sfx";
import { playSfx, soundDuration, type SoundId } from "./sounds";

/** Abertura, zumbido e fim de cada especial de 10 s (spec 015). */
export const SPECIAL_SOUNDS: Record<string, { open: SoundId; loop: SoundId; end: SoundId }> = {
  "muralha-de-pelos": { open: "atk_muralha_de_pelos", loop: "atk_muralha_de_pelos_loop", end: "atk_muralha_de_pelos_fim" },
  "tempestade-de-pelos": { open: "atk_tempestade_de_pelos", loop: "atk_tempestade_de_pelos_loop", end: "atk_tempestade_de_pelos_fim" },
  "tres-da-manha": { open: "atk_tres_da_manha", loop: "atk_tres_da_manha_loop", end: "atk_tres_da_manha_fim" },
  "surto-laranja": { open: "atk_surto_laranja", loop: "atk_surto_laranja_loop", end: "atk_surto_laranja_fim" },
  "ninhada-em-acao": { open: "atk_ninhada_em_acao", loop: "atk_ninhada_em_acao_loop", end: "atk_ninhada_em_acao_fim" },
};

/** Golpe do especial cujo som de abertura é este (os aliados só recebem a abertura pela rede). */
export function specialForOpening(id: string): string | null {
  for (const [move, s] of Object.entries(SPECIAL_SOUNDS)) if (s.open === id) return move;
  return null;
}

type Play = (id: SoundId) => SfxVoice | null;

/**
 * Som de um especial enquanto ele dura: a abertura já tocou junto com o golpe; o zumbido
 * entra quando ela acaba e, no fim do efeito, para e dá lugar ao som de fim. Vai pelo
 * relógio da cena (`update` a cada quadro), então pausa e fim de partida não deixam som solto.
 */
export class SpecialSound {
  private cur: { loop: SoundId; end: SoundId; loopAt: number; until: number; voice: SfxVoice | null } | null = null;

  constructor(private readonly play: Play = (id) => playSfx(id)) {}

  get active(): boolean {
    return this.cur !== null;
  }

  /** O especial `moveId` começou em `now` e dura `seconds`. */
  start(moveId: string, now: number, seconds: number): void {
    const s = SPECIAL_SOUNDS[moveId];
    if (!s) return;
    this.cancel();
    this.cur = { loop: s.loop, end: s.end, loopAt: now + soundDuration(s.open), until: now + seconds, voice: null };
  }

  update(now: number): void {
    const c = this.cur;
    if (!c) return;
    if (now >= c.until) {
      c.voice?.stop();
      this.cur = null;
      this.play(c.end);
      return;
    }
    // Sem voz (som desligado ou faltou voz): tenta de novo no próximo quadro.
    if (!c.voice && now >= c.loopAt) c.voice = this.play(c.loop);
  }

  /** Corta tudo sem o som de fim (saiu da cena, desmaiou). */
  cancel(): void {
    this.cur?.voice?.stop();
    this.cur = null;
  }
}

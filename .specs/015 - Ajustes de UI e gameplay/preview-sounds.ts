// Spec 015: sons novos dos especiais de 10 s (proposta). Mesmo formato do src/audio/sounds.ts:
// passos [nota, volume 0–15, quadros (1/60 s), nota final, volume final], estilo Game Boy.
// Depois de aprovados, entram no RECIPES do sounds.ts.
import type { ChipSound, Step } from "../../src/audio/chip";

const rep = (n: number, steps: Step[]): Step[] => Array.from({ length: n }, () => steps).flat();

/** Quantas voltas de 1 s cabem no zumbido (ele é cortado com stop() quando o efeito acaba). */
const LOOPS = 10;

/** Prioridade abaixo dos golpes (5): se faltar voz, o zumbido é o primeiro a sair. */
const HUM_PRIORITY = 2;

export const PROPOSED: Record<string, ChipSound> = {
  // ---------- Muralha de Pelos (Chico) ----------
  // Zumbido: a quinta da abertura (Sol–Ré) continua baixinha, um "saw" grave pulsando como
  // respiração e o pelo arrepiado estalando 4 vezes por segundo.
  atk_muralha_de_pelos_loop: {
    priority: HUM_PRIORITY,
    wave: { table: "saw", steps: rep(LOOPS, [["G2", 4, 30, "G2", 7], ["G2", 7, 30, "G2", 4]]) },
    pulse1: { duty: 0.125, vol: 0.5, vibrato: { depth: 0.15, rate: 3 }, steps: rep(LOOPS, [["G4", 3, 60]]) },
    pulse2: { duty: 0.125, vol: 0.5, vibrato: { depth: 0.15, rate: 3, delay: 20 }, steps: rep(LOOPS, [["D5", 2, 60]]) },
    noise: { mode: "short", steps: rep(LOOPS * 4, [[90000, 4, 2], [null, 0, 13]]) },
  },
  // Fim: a quinta desce em arpejo até o Dó grave e o pelo assenta (chiado caindo).
  atk_muralha_de_pelos_fim: {
    priority: 5,
    pulse1: { duty: 0.25, steps: [["D5", 11, 6], ["G4", 11, 6], ["D4", 10, 6], ["G3", 9, 20, "C3", 0]] },
    pulse2: { duty: 0.25, delay: 3, vol: 0.6, steps: [["G4", 9, 6], ["D4", 9, 6], ["G3", 8, 6], ["C3", 8, 20, "C3", 0]] },
    wave: { table: "saw", steps: [["G2", 10, 18, "C2", 6], ["C2", 6, 20, "C2", 0]] },
    noise: { steps: [[90000, 8, 4, 30000, 5], [30000, 5, 24, 8000, 0]] },
  },

  // ---------- Tempestade de Pelos (Nezuko) ----------
  // Zumbido: o redemoinho da abertura continua girando (o "pitch" do ruído sobe e desce)
  // e o Mi agudo com vibrato largo fica pairando no ar.
  atk_tempestade_de_pelos_loop: {
    priority: HUM_PRIORITY,
    noise: { steps: rep(LOOPS, [[20000, 4, 15, 60000, 6], [60000, 6, 15, 20000, 4], [20000, 4, 15, 70000, 6], [70000, 6, 15, 25000, 4]]) },
    pulse1: { duty: 0.125, vibrato: { depth: 2, rate: 4 }, steps: rep(LOOPS, [["E5", 3, 60]]) },
    wave: { table: "tri", steps: rep(LOOPS, [["E2", 4, 60]]) },
  },
  // Fim: o vento perde força e a nuvem se desfaz num arpejo descendo de Mi.
  atk_tempestade_de_pelos_fim: {
    priority: 5,
    noise: { steps: [[60000, 10, 10, 20000, 7], [20000, 7, 30, 4000, 0]] },
    pulse1: { duty: 0.125, vibrato: { depth: 1, rate: 6 }, steps: [["E5", 9, 6], ["B4", 9, 6], ["G4", 8, 6], ["E4", 7, 24, "E4", 0]] },
    pulse2: { duty: 0.25, delay: 6, vol: 0.5, steps: [["B4", 7, 6], ["G4", 7, 6], ["E4", 6, 24, "E4", 0]] },
    wave: { table: "tri", steps: [["E2", 8, 40, "E2", 0]] },
  },
  // ---------- Três da Manhã (Neskau) ----------
  // Zumbido: a fanfarra vira um arpejo de Dó maior correndo baixinho (Dó–Mi–Sol–Mi em
  // colcheias rápidas), com patinhas no ruído curto 8 vezes por segundo.
  atk_tres_da_manha_loop: {
    priority: HUM_PRIORITY,
    pulse1: { duty: 0.125, vol: 0.6, steps: rep(LOOPS * 4, [["C6", 3, 4], ["E6", 3, 4], ["G6", 3, 4], ["E6", 2, 3]]) },
    wave: { table: "tri", steps: rep(LOOPS * 2, [["C3", 4, 7], [null, 0, 8], ["G2", 4, 7], [null, 0, 8]]) },
    noise: { mode: "short", steps: rep(LOOPS * 4, [[120000, 3, 1], [null, 0, 7], [120000, 3, 1], [null, 0, 6]]) },
  },
  // Fim: o arpejo desce as duas oitavas da abertura e termina num "bocejo" (slide grave com vibrato).
  atk_tres_da_manha_fim: {
    priority: 5,
    pulse1: { duty: 0.25, steps: [["C7", 11, 4], ["G6", 11, 4], ["E6", 11, 4], ["C6", 10, 4], ["G5", 10, 4], ["E5", 9, 4], ["C5", 9, 6], [null, 0, 4]] },
    pulse2: { duty: 0.5, delay: 34, vol: 0.7, vibrato: { depth: 0.5, rate: 5, delay: 10 }, steps: [["G4", 10, 30, "C3", 0]] },
    wave: { table: "tri", steps: [["C4", 10, 8, "C3", 8], ["C3", 8, 50, "C2", 0]] },
  },
};

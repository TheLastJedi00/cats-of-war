import type { FighterId } from "../data/moves";
import { soundFrames, type ChipSound, type Step } from "./chip";
import { sfx, type PlayOptions, type SfxVoice } from "./sfx";

/**
 * Catálogo de sons (spec 011, revisão 1): partituras do chip 8-bit no estilo Game Boy.
 * Cada passo é [nota, volume 0–15, quadros de 1/60 s, nota final, volume final].
 * O som conta o golpe: o miado do Miado Trovão mia, a Barrigada carrega, a Unhada teleporta.
 */
interface SoundDef extends ChipSound {
  cooldownMs?: number;
}

/** Prioridades (maior corta menor quando faltam vozes). */
const P = { move: 1, mob: 2, room: 3, ui: 4, attack: 5 } as const;

/** n repetições de uma sequência de passos. */
const rep = (n: number, steps: Step[]): Step[] => Array.from({ length: n }, () => steps).flat();
const hz = (note: number, semis: number) => note * 2 ** (semis / 12);
/** Voltas de 1 s no zumbido dos especiais (spec 015): mais que os 10 s do efeito. */
const LOOPS = 10;

const RECIPES = {
  // ---------- Movimento, colisão e ambiente ----------
  collision: {
    priority: P.move,
    cooldownMs: 250,
    noise: { steps: [[6000, 12, 2], [4000, 8, 2], [3000, 4, 3, undefined, 0]] },
    pulse1: { duty: 0.5, vol: 0.6, steps: [["E2", 8, 4, "C2", 0]] },
  },
  jump: {
    priority: P.move,
    cooldownMs: 80,
    pulse1: { duty: 0.5, steps: [["C4", 12, 12, "C6", 4]] },
    pulse2: { duty: 0.25, delay: 2, vol: 0.5, steps: [["G4", 9, 12, "G6", 0]] },
  },
  jump_bounce: {
    priority: P.move,
    cooldownMs: 100,
    pulse1: { duty: 0.25, vibrato: { depth: 0.6, rate: 14 }, steps: [["C4", 13, 8, "G5", 11], ["G5", 11, 6, "D5", 9], ["D5", 9, 8, "A5", 6], ["A5", 6, 8, "F5", 0]] },
    wave: { table: "tri", steps: [["C3", 10, 10, "G3", 4], ["G3", 4, 10, "C3", 0]] },
  },
  land: {
    priority: P.move,
    cooldownMs: 80,
    noise: { steps: [[5000, 10, 2], [3500, 6, 4, undefined, 0]] },
    wave: { table: "hollow", steps: [["A1", 8, 5, "F1", 0]] },
  },
  slip: {
    priority: P.move,
    cooldownMs: 260,
    pulse1: { duty: 0.125, vibrato: { depth: 0.5, rate: 10 }, steps: [["C5", 12, 10, "C6", 10], ["C6", 10, 14, "F4", 0]] },
    pulse2: { duty: 0.5, delay: 4, vol: 0.4, steps: [["G4", 8, 10, "G5", 6], ["G5", 6, 10, "C4", 0]] },
    noise: { delay: 14, steps: [[40000, 10, 6], [25000, 7, 16, 9000, 0]] },
  },

  // ---------- Itens caindo e móveis quebrando ----------
  item_fall: {
    priority: P.room,
    cooldownMs: 60,
    pulse1: { duty: 0.125, steps: [["C6", 11, 27, "C4", 2]] },
    pulse2: { duty: 0.25, delay: 3, vol: 0.5, steps: [["C6", 8, 24, "C4", 0]] },
  },
  remote_click: {
    priority: P.room,
    cooldownMs: 80,
    pulse1: { duty: 0.25, steps: [["C6", 12, 1], [null, 0, 2], ["G6", 10, 1], [null, 0, 1], ["E6", 8, 5, "E6", 0]] },
    noise: { mode: "short", steps: [[80000, 9, 1], [null, 0, 2], [90000, 7, 1]] },
  },
  slipper_hit: {
    priority: P.room,
    cooldownMs: 70,
    noise: { steps: [[14000, 15, 2], [9000, 12, 4], [6000, 8, 12, 4000, 0]] },
    pulse1: { duty: 0.5, steps: [["A2", 12, 5, "D2", 0]] },
  },
  chair_fall: {
    priority: P.room,
    cooldownMs: 120,
    pulse1: { duty: 0.125, vol: 0.6, steps: [["F3", 7, 6, "C3", 0]] },
    wave: { table: "hollow", delay: 4, steps: [["D2", 14, 6, "A1", 4], [null, 0, 8], ["E2", 11, 5, "B1", 2], [null, 0, 6], ["D2", 7, 5, "A1", 0]] },
    noise: { delay: 4, steps: [[9000, 13, 4, 6000, 4], [null, 0, 10], [8000, 9, 3, 6000, 0], [null, 0, 8], [7000, 6, 3, 5000, 0]] },
  },
  glass_break: {
    priority: P.room,
    cooldownMs: 80,
    noise: { steps: [[90000, 15, 3], [60000, 12, 4], [45000, 9, 10, 20000, 5], [16000, 7, 16, 9000, 0]] },
    pulse1: { duty: 0.125, arp: [0, 7, 12, 19], steps: [["E7", 10, 6], ["C7", 8, 6], ["A6", 6, 10, "A6", 0]] },
    pulse2: { duty: 0.25, delay: 5, arp: [0, 12, 5], steps: [["G7", 8, 5], ["D7", 6, 9, "D7", 0]] },
  },
  plant_fall: {
    priority: P.room,
    cooldownMs: 120,
    noise: { steps: [[30000, 5, 12, 15000, 9], [15000, 9, 14, 8000, 2]] },
    pulse1: { duty: 0.5, vibrato: { depth: 0.3, rate: 5 }, steps: [["A4", 10, 36, "A2", 2]] },
  },
  plant_break: {
    priority: P.room,
    cooldownMs: 120,
    noise: { steps: [[20000, 15, 4], [12000, 13, 6], [8000, 10, 16, 5000, 4], [30000, 6, 20, 40000, 0]] },
    wave: { table: "growl", steps: [["C2", 15, 4, "G1", 10], ["G1", 10, 12, "D1", 0]] },
    pulse1: { duty: 0.125, delay: 3, arp: [0, 5, 12], steps: [["C6", 10, 4], ["G5", 8, 4], ["E5", 6, 8, "E5", 0]] },
  },
  tv_fall: {
    priority: P.room,
    cooldownMs: 120,
    pulse1: { duty: 0.5, steps: [["E4", 12, 42, "E2", 6]] },
    wave: { table: "saw", steps: [["E2", 8, 42, "E1", 3]] },
    noise: { mode: "short", delay: 6, steps: [[50000, 3, 36, 70000, 12]] },
  },
  tv_break: {
    priority: P.room,
    cooldownMs: 120,
    noise: { steps: [[20000, 15, 4], [10000, 14, 8], [7000, 11, 22, 4000, 3], [30000, 4, 20, 50000, 0]] },
    wave: { table: "growl", steps: [["C2", 15, 6, "F1", 8], ["F1", 8, 22, "C1", 0]] },
    pulse2: { duty: 0.125, delay: 8, arp: [0, 13, 5, 18, 2, 11], steps: [["C6", 8, 30, "C6", 2]] },
    pulse1: { duty: 0.25, delay: 30, steps: [["B6", 10, 50, "B3", 0]] },
  },

  // ---------- Interface: botões dos menus (spec 019) ----------
  // Curtos porque repetem a cada toque, mas nunca abaixo de 0,1 s, para o som "contar".
  // Cursor: um "tic" agudo, volume caindo em 2 degraus. ~0,12 s.
  ui_cursor: {
    priority: P.ui,
    pulse1: { duty: 0.5, steps: [["B5", 10, 3], ["B5", 6, 4, "B5", 0]] },
  },
  // Confirmar: duas notas subindo (Mi → Si), o "plim" de seleção do Pokémon. ~0,22 s.
  ui_confirm: {
    priority: P.ui,
    pulse1: { duty: 0.25, steps: [["E6", 12, 4], ["B6", 12, 3], ["B6", 8, 6, "B6", 0]] },
    pulse2: { duty: 0.5, delay: 1, vol: 0.4, steps: [["E5", 9, 4], ["B5", 9, 3], ["B5", 6, 5, "B5", 0]] },
  },
  // Voltar: o contrário, duas notas descendo (Si → Mi), mais baixo. ~0,25 s.
  ui_back: {
    priority: P.ui,
    pulse1: { duty: 0.5, steps: [["B5", 10, 5], ["E5", 9, 10, "E5", 0]] },
  },
  // Ligar: arpejo Dó–Mi–Sol subindo, com eco de um quadro no pulso 2. ~0,28 s.
  ui_toggle_on: {
    priority: P.ui,
    pulse1: { duty: 0.25, steps: [["C5", 11, 4], ["E5", 11, 4], ["G5", 11, 8, "G5", 0]] },
    pulse2: { duty: 0.25, delay: 1, vol: 0.4, steps: [["C5", 8, 4], ["E5", 8, 4], ["G5", 8, 8, "G5", 0]] },
  },
  // Desligar: o mesmo arpejo descendo, sumindo em degraus. ~0,28 s.
  ui_toggle_off: {
    priority: P.ui,
    pulse1: { duty: 0.25, steps: [["G5", 11, 4], ["E5", 10, 4], ["C5", 9, 8, "C5", 0]] },
    pulse2: { duty: 0.25, delay: 1, vol: 0.4, steps: [["G5", 8, 4], ["E5", 7, 4], ["C5", 6, 8, "C5", 0]] },
  },
  // Perigo: alerta grave "bu-bum" (Mi → Ré#), o canal de onda uma oitava abaixo. ~0,52 s.
  ui_danger: {
    priority: P.ui,
    pulse1: { duty: 0.5, steps: [["E4", 13, 8], [null, 0, 3], ["D#4", 13, 6], ["D#4", 10, 14, "D#4", 0]] },
    wave: { table: "tri", steps: [["E3", 12, 8], [null, 0, 3], ["D#3", 12, 20, "D#3", 0]] },
  },

  // ---------- Amigos e seleção (spec 022) ----------
  // Travar o gato: arpejo rápido Dó–Sol–Dó subindo que "fecha" numa nota longa, com um
  // clique de ruído no começo, como a Pokébola fechando. ~0,42 s.
  ui_lock: {
    priority: P.ui,
    noise: { mode: "short", steps: [[90000, 8, 2], [60000, 4, 3, undefined, 0]] },
    pulse1: { duty: 0.25, steps: [["C5", 12, 3], ["G5", 12, 3], ["C6", 13, 4], ["C6", 11, 15, "C6", 0]] },
    pulse2: { duty: 0.5, delay: 1, vol: 0.45, steps: [["C4", 9, 3], ["G4", 9, 3], ["C5", 10, 4], ["C5", 8, 14, "C5", 0]] },
  },
  // Convite chegando: "dim-dom" de campainha (Si → Sol, duas vezes), como o aviso do PC
  // do Pokémon, com o baixo na onda. ~0,6 s.
  ui_invite: {
    priority: P.ui,
    pulse1: { duty: 0.125, steps: [["B5", 12, 5], ["G5", 11, 8, "G5", 4], ["B5", 11, 5], ["G5", 10, 16, "G5", 0]] },
    pulse2: { duty: 0.25, delay: 2, vol: 0.4, steps: [["B4", 9, 5], ["G4", 8, 8, "G4", 3], ["B4", 8, 5], ["G4", 7, 14, "G4", 0]] },
    wave: { table: "tri", steps: [["G2", 10, 13], ["G2", 9, 21, "G2", 0]] },
  },

  // ---------- Contagem antes da partida (spec 016) ----------
  // Bip de "3", "2" e "1": o Lá quadrado clássico do Game Boy, com um eco uma oitava
  // abaixo e o baixo marcando o tempo. ~0,4 s, para caber no segundo de cada número.
  countdown_bip: {
    priority: P.attack,
    pulse1: { duty: 0.5, steps: [["A5", 13, 6], ["A5", 10, 18, "A5", 0]] },
    pulse2: { duty: 0.25, delay: 2, vol: 0.5, steps: [["A4", 10, 6], ["A4", 7, 14, "A4", 0]] },
    wave: { table: "tri", steps: [["A2", 12, 4], ["A2", 8, 10, "A2", 0]] },
  },
  // "Já!": a nota sobe a oitava e abre num acorde de Lá maior (Lá–Dó#–Mi) com vibrato,
  // como a largada de uma corrida de Pokémon. ~1 s.
  countdown_ja: {
    priority: P.attack,
    pulse1: { duty: 0.5, vibrato: { depth: 0.3, rate: 7, delay: 12 }, steps: [["A6", 14, 6], ["A6", 12, 50, "A6", 0]] },
    pulse2: { duty: 0.25, vol: 0.6, steps: [["A5", 11, 3], ["C#6", 11, 3], ["E6", 11, 50, "E6", 0]] },
    wave: { table: "tri", steps: [["A3", 13, 6], ["A2", 12, 50, "A2", 0]] },
    noise: { mode: "short", steps: [[90000, 8, 2], [60000, 5, 8, undefined, 0]] },
  },
  // Contagem cancelada: duas notas descendo (Mi → Lá grave), um "ô-ô" murcho. ~0,55 s.
  countdown_cancel: {
    priority: P.attack,
    pulse1: { duty: 0.25, steps: [["E5", 12, 12], [null, 0, 2], ["A4", 11, 18, "F4", 0]] },
    pulse2: { duty: 0.5, delay: 2, vol: 0.5, steps: [["B4", 9, 12], [null, 0, 2], ["E4", 8, 18, "C4", 0]] },
    wave: { table: "tri", steps: [["E2", 10, 14], ["A1", 9, 18, "A1", 0]] },
  },

  // ---------- Golpes: Patada e 3ª patada de cada gato ----------
  atk_patada: {
    priority: P.attack,
    cooldownMs: 60,
    pulse1: { duty: 0.125, steps: [["A5", 12, 4, "D5", 8], ["D5", 8, 9, "A4", 0]] },
    noise: { delay: 3, steps: [[25000, 12, 2], [15000, 7, 5, undefined, 0]] },
  },
  atk_patada_chico: {
    priority: P.attack,
    cooldownMs: 80,
    pulse1: { duty: 0.5, steps: [["E4", 11, 5, "A3", 6]] },
    wave: { table: "growl", delay: 4, steps: [["C2", 15, 6, "G1", 10], ["G1", 12, 14, "D1", 0]] },
    noise: { delay: 4, steps: [[12000, 15, 3], [7000, 12, 6], [4500, 8, 16, 3000, 0]] },
  },
  atk_patada_nezuko: {
    priority: P.attack,
    cooldownMs: 80,
    noise: { mode: "short", steps: [[160000, 14, 3, 90000, 10], [null, 0, 3], [150000, 13, 3, 80000, 9], [null, 0, 3], [140000, 12, 5, 70000, 0]] },
    pulse1: { duty: 0.125, steps: [["E7", 10, 2, "A6", 6], [null, 0, 4], ["D7", 9, 2, "G6", 5], [null, 0, 4], ["C7", 8, 4, "F6", 0]] },
    pulse2: { duty: 0.25, delay: 16, steps: [["A5", 6, 9, "E5", 0]] },
  },
  atk_patada_neskau: {
    priority: P.attack,
    cooldownMs: 80,
    pulse1: { duty: 0.25, arp: [0, 12, 24, 12], steps: [["E5", 13, 16, "E5", 5], ["E5", 5, 8, "E5", 0]] },
    pulse2: { duty: 0.125, steps: [["B6", 8, 14, "E5", 0]] },
    noise: { mode: "short", steps: [[60000, 10, 2], [null, 0, 2], [90000, 9, 2], [null, 0, 3], [70000, 8, 2], [null, 0, 3], [100000, 6, 4, undefined, 0]] },
  },

  // ---------- 3ª patada: Cabral e Coraline (spec 027) ----------
  // Garrada Larga: o arco de 120° é um "swish" de ruído que varre de grave a agudo, com o rosnado do gato laranja por baixo.
  atk_patada_cabral: {
    priority: P.attack,
    cooldownMs: 80,
    noise: { steps: [[8000, 9, 6, 40000, 14], [40000, 14, 4, 20000, 9], [20000, 9, 12, 6000, 0]] },
    pulse1: { duty: 0.25, steps: [["G3", 10, 6, "D4", 12], ["D4", 12, 6, "A3", 8], ["A3", 8, 12, "E3", 0]] },
    wave: { table: "growl", delay: 2, steps: [["D2", 13, 10, "A1", 9], ["A1", 9, 12, "E1", 0]] },
  },
  // Patada Protetora: patinha macia e o petisco caindo com o "plim" do sininho da coleira.
  atk_patada_coraline: {
    priority: P.attack,
    cooldownMs: 80,
    pulse1: { duty: 0.5, steps: [["A4", 11, 4, "E4", 7], ["E4", 7, 4, "C4", 0]] },
    noise: { steps: [[18000, 10, 2], [10000, 6, 4, undefined, 0]] },
    pulse2: { duty: 0.125, delay: 9, vibrato: { depth: 0.3, rate: 14 }, steps: [["E7", 12, 3], ["B6", 10, 3], ["E7", 8, 14, "E7", 0]] },
  },

  // ---------- Golpes: Cabral (spec 027) ----------
  // Bola de Pelo: duas tossidas ("hack, hack") e a bola cuspida descendo em linha reta.
  atk_bola_de_pelo: {
    priority: P.attack,
    cooldownMs: 120,
    noise: { steps: [[12000, 12, 3], [8000, 8, 3, undefined, 0], [null, 0, 4], [14000, 13, 3], [9000, 9, 3, undefined, 0], [null, 0, 2], [30000, 11, 4, 8000, 0]] },
    pulse1: { duty: 0.5, steps: [["C4", 8, 6, "A3", 0], [null, 0, 4], ["D4", 9, 6, "B3", 0], [null, 0, 2], ["G5", 13, 4], ["G5", 12, 16, "C4", 0]] },
    pulse2: { duty: 0.125, delay: 18, vol: 0.5, steps: [["D6", 8, 14, "G4", 0]] },
  },
  // Bote na Presa: o salto subindo (slide até o agudo), um instante no ar e a pancada das duas patas no chão.
  atk_bote_na_presa: {
    priority: P.attack,
    cooldownMs: 120,
    pulse1: { duty: 0.25, steps: [["C4", 12, 10, "G5", 12], ["G5", 10, 4], [null, 0, 2], ["G3", 14, 4, "C3", 8], ["C3", 8, 12, "G2", 0]] },
    pulse2: { duty: 0.125, delay: 2, vol: 0.5, steps: [["G4", 9, 10, "D6", 6], ["D6", 4, 4, "D6", 0]] },
    noise: { delay: 16, steps: [[9000, 15, 3], [6000, 12, 5], [4000, 8, 14, 2500, 0]] },
    wave: { table: "hollow", delay: 16, steps: [["C2", 14, 6, "G1", 8], ["G1", 8, 10, "D1", 0]] },
  },
  // Surto Laranja: o gato surta — miado esganiçado em arpejo "maluco", patadas em rajada e rosnado grave.
  atk_surto_laranja: {
    priority: P.attack,
    cooldownMs: 150,
    pulse1: { duty: 0.25, arp: [0, 6, 1, 7], vibrato: { depth: 0.8, rate: 11 }, steps: [["A4", 12, 10, "E5", 14], ["E5", 14, 14, "A5", 12], ["A5", 12, 16, "D5", 9], ["D5", 9, 14, "A4", 0]] },
    pulse2: { duty: 0.125, delay: 6, arp: [0, 12], steps: [["E5", 9, 12, "B5", 11], ["B5", 11, 16, "E5", 6], ["E5", 6, 14, "E5", 0]] },
    noise: { steps: rep(7, [[30000, 13, 2], [12000, 8, 3], [null, 0, 3]]) },
    wave: { table: "growl", steps: [["E2", 12, 20, "A1", 13], ["A1", 13, 20, "E2", 10], ["E2", 10, 14, "A1", 0]] },
  },

  // ---------- Golpes: Coraline (spec 027) ----------
  // Presente da Rua: o arremesso (ruído varrendo para cima) e o "mrrp!" orgulhoso de quem trouxe a caça.
  atk_presente_da_rua: {
    priority: P.attack,
    cooldownMs: 120,
    noise: { steps: [[6000, 8, 8, 50000, 13], [50000, 13, 3], [30000, 7, 8, 12000, 0]] },
    pulse1: { duty: 0.25, delay: 6, steps: [["C5", 11, 4, "G5", 12], ["G5", 12, 4, "E5", 10], ["E5", 10, 10, "C6", 9], ["C6", 9, 6, "C6", 0]] },
    pulse2: { duty: 0.125, delay: 9, vol: 0.5, steps: [["G5", 8, 4, "D6", 8], ["D6", 8, 14, "D6", 0]] },
  },
  // Sopro Protetor: o "fsss!" firme (ruído agudo que vai perdendo força) com um rosnadinho por baixo.
  atk_sopro_protetor: {
    priority: P.attack,
    cooldownMs: 120,
    noise: { steps: [[120000, 9, 3, 160000, 14], [160000, 14, 10], [160000, 12, 10, 110000, 6], [110000, 6, 8, 90000, 0]] },
    pulse1: { duty: 0.125, vibrato: { depth: 0.4, rate: 18 }, steps: [["F#3", 8, 18, "D3", 6], ["D3", 6, 10, "C3", 0]] },
    wave: { table: "growl", delay: 4, steps: [["D2", 8, 20, "A1", 0]] },
  },
  // Ninhada em Ação: três miadinhos de filhote em sequência (cada um mais agudo) e o sininho da mãe.
  atk_ninhada_em_acao: {
    priority: P.attack,
    cooldownMs: 150,
    pulse1: { duty: 0.25, steps: [["E6", 11, 4, "A6", 11], ["A6", 11, 6, "F6", 0], [null, 0, 4], ["G6", 11, 4, "C7", 11], ["C7", 11, 6, "A6", 0], [null, 0, 4], ["A6", 12, 4, "E7", 12], ["E7", 12, 10, "C7", 0]] },
    pulse2: { duty: 0.125, delay: 6, vol: 0.5, steps: [["C6", 7, 8, "E6", 0], [null, 0, 6], ["E6", 7, 8, "G6", 0], [null, 0, 6], ["G6", 7, 12, "C7", 0]] },
    wave: { table: "tri", delay: 38, steps: [["C4", 10, 6], ["E4", 10, 6], ["G4", 10, 6], ["C5", 10, 16, "C5", 0]] },
    noise: { mode: "short", delay: 38, steps: rep(3, [[110000, 7, 2], [null, 0, 6]]) },
  },
  // Comer item: "nhac nhac" e a cura subindo num arpejo de Dó maior, como um item de cura de RPG de bolso.
  item_comer: {
    priority: P.attack,
    cooldownMs: 120,
    noise: { mode: "short", steps: [[40000, 10, 2], [null, 0, 4], [45000, 10, 2], [null, 0, 4]] },
    pulse1: { duty: 0.5, delay: 12, steps: [["C5", 10, 3], ["E5", 10, 3], ["G5", 11, 3], ["C6", 12, 14, "C6", 0]] },
    pulse2: { duty: 0.25, delay: 14, vol: 0.5, steps: [["E5", 8, 3], ["G5", 8, 3], ["C6", 9, 3], ["E6", 9, 12, "E6", 0]] },
  },

  // ---------- Golpes: Chico ----------
  atk_barrigada_carga: {
    priority: P.attack,
    pulse1: { duty: [0.5, 0.25, 0.25], vibrato: { depth: 0.3, rate: 12 }, steps: [["C3", 8, 30, "G4", 12], ["G4", 12, 18, "C6", 14], ["C6", 13, 24]] },
    pulse2: { duty: 0.125, arp: [0, 7], vol: 0.6, steps: [["C4", 4, 30, "G5", 8], ["G5", 8, 18, "C7", 10], ["C7", 10, 24]] },
  },
  atk_barrigada: {
    priority: P.attack,
    cooldownMs: 120,
    pulse1: { duty: 0.5, steps: [["C3", 12, 3], ["E3", 12, 3], ["C3", 12, 3], ["E3", 12, 3], ["G3", 13, 4], ["C4", 8, 10, "C3", 0]] },
    wave: { table: "growl", delay: 14, steps: [["C2", 15, 6, "F1", 12], ["F1", 11, 18, "C1", 0]] },
    noise: { delay: 14, steps: [[10000, 15, 4], [6000, 12, 8], [4000, 8, 12, 2500, 0]] },
  },
  atk_miado_trovao: {
    priority: P.attack,
    cooldownMs: 150,
    // "Miaaau": sobe, segura com vibrato e cai; o canal de onda dobra uma oitava abaixo.
    pulse1: { duty: [0.25, 0.5, 0.5], vibrato: { depth: 0.4, rate: 7, delay: 8 }, steps: [["C4", 10, 6, "G4", 13], ["G4", 13, 18, "E4", 11], ["E4", 11, 16, "C4", 0]] },
    wave: { table: "growl", steps: [["C3", 9, 6, "G3", 11], ["G3", 11, 18, "E3", 9], ["E3", 9, 16, "C3", 0]] },
    // Trovão rolando.
    noise: { delay: 14, steps: [[6000, 12, 6], [4000, 14, 10], [3000, 11, 14, 2000, 6], [2500, 6, 14, 1800, 0]] },
    // "Ding" do escudo.
    pulse2: { duty: 0.125, delay: 56, arp: [0, 12], steps: [["E6", 11, 4], ["E6", 9, 18, "E6", 0]] },
  },
  atk_muralha_de_pelos: {
    priority: P.attack,
    cooldownMs: 150,
    // Pelo arrepiando e duas vozes que se fecham numa quinta firme.
    noise: { mode: "short", steps: [[20000, 6, 24, 90000, 12], [90000, 6, 12, 90000, 0]] },
    pulse1: { duty: 0.25, steps: [["C3", 9, 20, "G4", 12], ["G4", 13, 20], ["G4", 12, 20, "G4", 0]] },
    pulse2: { duty: 0.25, steps: [["C3", 9, 20, "D5", 12], ["D5", 13, 20], ["D5", 12, 20, "D5", 0]] },
    wave: { table: "saw", delay: 20, steps: [["G2", 12, 40, "G2", 0]] },
  },

  // ---------- Golpes: Nezuko ----------
  atk_sumico: {
    priority: P.attack,
    cooldownMs: 120,
    noise: { steps: [[50000, 14, 3], [30000, 11, 6, 15000, 6], [12000, 6, 14, 8000, 0]] },
    // Some afinando: duty 50% → 12,5% e o volume caindo em degraus até zero.
    pulse1: { duty: [0.5, 0.25, 0.125], vibrato: { depth: 0.3, rate: 9 }, steps: [["G5", 11, 12, "D5", 9], ["D5", 9, 12, "G4", 5], ["G4", 5, 24, "C4", 0]] },
  },
  atk_unhada_na_sombra: {
    priority: P.attack,
    cooldownMs: 120,
    // Warp (arpejo desce-sobe) → 3 quadros de silêncio → corte.
    pulse1: { duty: 0.25, arp: [0, 12, 7, 19], steps: [["C5", 10, 6, "C4", 8], ["C4", 8, 6, "C6", 8], [null, 0, 3], ["A6", 14, 3, "E5", 10], ["E5", 10, 22, "A4", 0]] },
    noise: { mode: "short", delay: 15, steps: [[150000, 15, 3], [110000, 12, 4, 60000, 7], [60000, 7, 10, 40000, 0]] },
    pulse2: { duty: 0.125, delay: 15, steps: [["E7", 10, 3, "A5", 4], ["A5", 4, 8, "E5", 0]] },
  },
  atk_critico: {
    priority: P.attack,
    pulse1: { duty: 0.25, vibrato: { depth: 0.2, rate: 12 }, steps: [["E6", 15, 3], ["B6", 15, 26, "B6", 0]] },
    pulse2: { duty: 0.5, delay: 3, steps: [["E7", 10, 26, "E7", 0]] },
  },
  atk_tempestade_de_pelos: {
    priority: P.attack,
    cooldownMs: 150,
    // Redemoinho: o "pitch" do ruído sobe e desce; dois pulsos com vibrato largo alternando.
    noise: { steps: [[20000, 6, 10, 60000, 12], [60000, 12, 10, 20000, 9], [20000, 9, 10, 70000, 13], [70000, 13, 10, 25000, 10], [25000, 10, 10, 60000, 12], [60000, 12, 10, 20000, 8], [20000, 8, 15, 40000, 0]] },
    pulse1: { duty: 0.125, vibrato: { depth: 2, rate: 4 }, steps: [["E5", 8, 40], ["E5", 9, 35, "E5", 0]] },
    pulse2: { duty: 0.25, delay: 8, vibrato: { depth: 2, rate: 4 }, steps: [["B4", 6, 40], ["B4", 7, 30, "B4", 0]] },
    wave: { table: "tri", steps: [["E2", 6, 75, "E2", 0]] },
  },

  // ---------- Golpes: Neskau ----------
  atk_arranque: {
    priority: P.attack,
    cooldownMs: 80,
    pulse1: { duty: 0.25, steps: [["C4", 12, 10, "C6", 13], ["C6", 13, 4], ["C6", 8, 16, "G5", 0]] },
    pulse2: { duty: 0.125, delay: 2, steps: [["C5", 6, 10, "C7", 8], ["C7", 8, 6, "C7", 0]] },
    noise: { steps: [[40000, 8, 8, 150000, 14], [150000, 14, 4], [150000, 3, 2]] },
  },
  atk_miau_miau_miau: {
    priority: P.attack,
    cooldownMs: 120,
    // Cinco "mi-au" subindo de tom, um por patada (0,12 s cada).
    pulse1: { duty: 0.25, steps: [0, 1, 2, 3, 4].flatMap((i): Step[] => [[hz(659, 2 * i), 12, 3, hz(988, 2 * i), 12], [hz(988, 2 * i), 12, 3, hz(659, 2 * i), 4], [null, 0, 1]]) },
    pulse2: { duty: 0.125, vol: 0.4, delay: 1, steps: [0, 1, 2, 3, 4].flatMap((i): Step[] => [[hz(1318, 2 * i), 8, 5, hz(988, 2 * i), 0], [null, 0, 2]]) },
    noise: { mode: "short", steps: rep(5, [[90000, 10, 2], [null, 0, 5]]) },
  },
  atk_tres_da_manha: {
    priority: P.attack,
    cooldownMs: 150,
    // Fanfarra hiperativa: arpejo de Dó maior por 2 oitavas, trinado e eco (o rastro).
    pulse1: { duty: 0.25, steps: [["C5", 13, 5], ["E5", 13, 5], ["G5", 13, 5], ["C6", 13, 5], ["E6", 13, 5], ["G6", 13, 5], ["C7", 13, 5], ...rep(4, [["C7", 12, 3], ["D7", 12, 3]] as Step[]), ["C7", 12, 24, "C7", 0]] },
    pulse2: { duty: 0.5, delay: 3, vol: 0.5, steps: [["C5", 10, 5], ["E5", 10, 5], ["G5", 10, 5], ["C6", 10, 5], ["E6", 10, 5], ["G6", 10, 5], ["C7", 10, 5], ...rep(4, [["C7", 9, 3], ["D7", 9, 3]] as Step[]), ["C7", 9, 24, "C7", 0]] },
    wave: { table: "tri", steps: [["C3", 12, 6], [null, 0, 2], ["C3", 12, 6], [null, 0, 2], ["G2", 12, 6], [null, 0, 2], ["C3", 12, 6], [null, 0, 2], ["E3", 12, 6], [null, 0, 2], ["G3", 12, 6], [null, 0, 2], ["C4", 12, 30, "C4", 0]] },
    noise: { mode: "short", steps: rep(9, [[100000, 6, 2], [null, 0, 6]]) },
  },

  // ---------- Especiais de 10 s: zumbido e fim (spec 015) ----------
  // O zumbido entra quando a abertura acaba e é cortado com stop() no fim do efeito; cada
  // volta tem 1 s, e cabem 10. Prioridade abaixo dos golpes: se faltar voz, ele sai primeiro.
  // ---------- Muralha de Pelos (Chico) ----------
  // Zumbido: a quinta da abertura (Sol–Ré) continua baixinha, um "saw" grave pulsando como
  // respiração e o pelo arrepiado estalando 4 vezes por segundo.
  atk_muralha_de_pelos_loop: {
    priority: P.mob,
    wave: { table: "saw", steps: rep(LOOPS, [["G2", 4, 30, "G2", 7], ["G2", 7, 30, "G2", 4]]) },
    pulse1: { duty: 0.125, vol: 0.5, vibrato: { depth: 0.15, rate: 3 }, steps: rep(LOOPS, [["G4", 3, 60]]) },
    pulse2: { duty: 0.125, vol: 0.5, vibrato: { depth: 0.15, rate: 3, delay: 20 }, steps: rep(LOOPS, [["D5", 2, 60]]) },
    noise: { mode: "short", steps: rep(LOOPS * 4, [[90000, 4, 2], [null, 0, 13]]) },
  },
  // Fim: a quinta desce em arpejo até o Dó grave e o pelo assenta (chiado caindo).
  atk_muralha_de_pelos_fim: {
    priority: P.attack,
    pulse1: { duty: 0.25, steps: [["D5", 11, 6], ["G4", 11, 6], ["D4", 10, 6], ["G3", 9, 20, "C3", 0]] },
    pulse2: { duty: 0.25, delay: 3, vol: 0.6, steps: [["G4", 9, 6], ["D4", 9, 6], ["G3", 8, 6], ["C3", 8, 20, "C3", 0]] },
    wave: { table: "saw", steps: [["G2", 10, 18, "C2", 6], ["C2", 6, 20, "C2", 0]] },
    noise: { steps: [[90000, 8, 4, 30000, 5], [30000, 5, 24, 8000, 0]] },
  },

  // ---------- Tempestade de Pelos (Nezuko) ----------
  // Zumbido: o redemoinho da abertura continua girando (o "pitch" do ruído sobe e desce)
  // e o Mi agudo com vibrato largo fica pairando no ar.
  atk_tempestade_de_pelos_loop: {
    priority: P.mob,
    noise: { steps: rep(LOOPS, [[20000, 4, 15, 60000, 6], [60000, 6, 15, 20000, 4], [20000, 4, 15, 70000, 6], [70000, 6, 15, 25000, 4]]) },
    pulse1: { duty: 0.125, vibrato: { depth: 2, rate: 4 }, steps: rep(LOOPS, [["E5", 3, 60]]) },
    wave: { table: "tri", steps: rep(LOOPS, [["E2", 4, 60]]) },
  },
  // Fim: o vento perde força e a nuvem se desfaz num arpejo descendo de Mi.
  atk_tempestade_de_pelos_fim: {
    priority: P.attack,
    noise: { steps: [[60000, 10, 10, 20000, 7], [20000, 7, 30, 4000, 0]] },
    pulse1: { duty: 0.125, vibrato: { depth: 1, rate: 6 }, steps: [["E5", 9, 6], ["B4", 9, 6], ["G4", 8, 6], ["E4", 7, 24, "E4", 0]] },
    pulse2: { duty: 0.25, delay: 6, vol: 0.5, steps: [["B4", 7, 6], ["G4", 7, 6], ["E4", 6, 24, "E4", 0]] },
    wave: { table: "tri", steps: [["E2", 8, 40, "E2", 0]] },
  },
  // ---------- Três da Manhã (Neskau) ----------
  // Zumbido: a fanfarra vira um arpejo de Dó maior correndo baixinho (Dó–Mi–Sol–Mi em
  // colcheias rápidas), com patinhas no ruído curto 8 vezes por segundo.
  atk_tres_da_manha_loop: {
    priority: P.mob,
    pulse1: { duty: 0.125, vol: 0.6, steps: rep(LOOPS * 4, [["C6", 3, 4], ["E6", 3, 4], ["G6", 3, 4], ["E6", 2, 3]]) },
    wave: { table: "tri", steps: rep(LOOPS * 2, [["C3", 4, 7], [null, 0, 8], ["G2", 4, 7], [null, 0, 8]]) },
    noise: { mode: "short", steps: rep(LOOPS * 4, [[120000, 3, 1], [null, 0, 7], [120000, 3, 1], [null, 0, 6]]) },
  },
  // Fim: o arpejo desce as duas oitavas da abertura e termina num "bocejo" (slide grave com vibrato).
  atk_tres_da_manha_fim: {
    priority: P.attack,
    pulse1: { duty: 0.25, steps: [["C7", 11, 4], ["G6", 11, 4], ["E6", 11, 4], ["C6", 10, 4], ["G5", 10, 4], ["E5", 9, 4], ["C5", 9, 6], [null, 0, 4]] },
    pulse2: { duty: 0.5, delay: 34, vol: 0.7, vibrato: { depth: 0.5, rate: 5, delay: 10 }, steps: [["G4", 10, 30, "C3", 0]] },
    wave: { table: "tri", steps: [["C4", 10, 8, "C3", 8], ["C3", 8, 50, "C2", 0]] },
  },

  // ---------- Surto Laranja (Cabral, spec 027) ----------
  // Zumbido: patadas em rajada a cada 0,35 s (o raio que acerta sozinho) e o rosnado do surto pulsando.
  atk_surto_laranja_loop: {
    priority: P.mob,
    noise: { steps: rep(LOOPS * 3, [[28000, 6, 2], [14000, 4, 3], [null, 0, 15]]) },
    wave: { table: "growl", steps: rep(LOOPS, [["E2", 5, 30, "A1", 7], ["A1", 7, 30, "E2", 5]]) },
    pulse1: { duty: 0.125, vol: 0.5, arp: [0, 6], vibrato: { depth: 0.6, rate: 9 }, steps: rep(LOOPS, [["E5", 2, 60]]) },
  },
  // Fim: o surto passa — um miado longo descendo e o gato ofegando (três respiradas no ruído).
  atk_surto_laranja_fim: {
    priority: P.attack,
    pulse1: { duty: 0.25, vibrato: { depth: 0.5, rate: 6 }, steps: [["A5", 11, 10, "E5", 10], ["E5", 10, 20, "A4", 0]] },
    wave: { table: "growl", steps: [["A1", 9, 24, "E1", 0]] },
    noise: { delay: 26, steps: rep(3, [[9000, 7, 6, 5000, 0], [null, 0, 6]]) },
  },

  // ---------- Ninhada em Ação (Coraline, spec 027) ----------
  // Zumbido: patinhas correndo baixinho (ruído curto) e um miadinho de filhote a cada segundo, alternando o tom.
  atk_ninhada_em_acao_loop: {
    priority: P.mob,
    noise: { mode: "short", steps: rep(LOOPS * 4, [[120000, 3, 1], [null, 0, 6], [120000, 2, 1], [null, 0, 7]]) },
    pulse1: { duty: 0.25, vol: 0.6, steps: rep(LOOPS / 2, [["E6", 4, 4, "A6", 4], ["A6", 4, 6, "F6", 0], [null, 0, 50], ["G6", 4, 4, "C7", 4], ["C7", 4, 6, "A6", 0], [null, 0, 50]]) },
  },
  // Fim: os filhotes voltam para perto da mãe — três miadinhos descendo e o sininho.
  atk_ninhada_em_acao_fim: {
    priority: P.attack,
    pulse1: { duty: 0.25, steps: [["A6", 10, 4, "E7", 10], ["E7", 10, 6, "C7", 0], [null, 0, 3], ["G6", 9, 4, "C7", 9], ["C7", 9, 6, "A6", 0], [null, 0, 3], ["E6", 8, 4, "A6", 8], ["A6", 8, 8, "E6", 0]] },
    pulse2: { duty: 0.125, delay: 34, vibrato: { depth: 0.3, rate: 14 }, steps: [["E7", 9, 3], ["B6", 8, 3], ["E7", 7, 16, "E7", 0]] },
  },

  // ---------- Golpes: Barata ----------
  atk_barata_mordida: {
    priority: P.mob,
    cooldownMs: 120,
    noise: { mode: "short", steps: [[70000, 13, 2], [null, 0, 3], [80000, 12, 2], [null, 0, 1], [60000, 6, 5, undefined, 0]] },
    pulse1: { duty: 0.125, steps: [["D6", 9, 2], [null, 0, 3], ["F6", 8, 2], [null, 0, 1], ["D6", 4, 5, "A5", 0]] },
  },
  atk_barata_investida: {
    priority: P.mob,
    cooldownMs: 120,
    // "Bzzz" das asas subindo e a batida no fim.
    pulse1: { duty: 0.125, arp: [0, 1], steps: [["A3", 8, 24, "A4", 12]] },
    pulse2: { duty: 0.25, arp: [1, 0], vol: 0.6, steps: [["A3", 6, 24, "A4", 9]] },
    noise: { delay: 24, steps: [[15000, 14, 3], [9000, 9, 7, 6000, 0]] },
  },
  // ---------- Mariposa (spec 030) ----------
  atk_mariposa_po: {
    priority: P.mob,
    cooldownMs: 200,
    // Asas sacudindo (ruído fofo) e o pó cintilando: arpejo agudo descendo de leve.
    noise: { steps: [[11000, 7, 3], [null, 0, 2], [12000, 6, 3], [null, 0, 2], [9000, 4, 8, 7000, 0]] },
    pulse1: { duty: 0.125, delay: 2, steps: [["E7", 7, 3], ["B6", 6, 3], ["G#6", 6, 3], ["E6", 5, 3], ["B6", 4, 3], ["G#6", 3, 3], ["E6", 2, 6, "E6", 0]] },
  },
  atk_mariposa_mergulho: {
    priority: P.mob,
    cooldownMs: 150,
    // Mergulho rasante: assobio caindo rápido e o vento no fim.
    pulse1: { duty: 0.25, steps: [["A6", 11, 16, "A3", 8], ["A3", 8, 6, "E3", 0]] },
    pulse2: { duty: 0.125, delay: 1, vol: 0.5, arp: [0, 7], steps: [["A6", 8, 16, "A3", 3]] },
    noise: { delay: 6, steps: [[20000, 5, 12, 6000, 9], [6000, 9, 6, 4000, 0]] },
  },
  moth_dive_warn: {
    priority: P.mob,
    cooldownMs: 300,
    // Trinado de aviso: as asas vibrando fortes antes do mergulho.
    pulse1: { duty: 0.125, arp: [0, 2], steps: [["C#7", 9, 22, "C#7", 5]] },
    pulse2: { duty: 0.25, vol: 0.4, vibrato: { depth: 0.8, rate: 18 }, steps: [["F#6", 6, 22, "F#6", 0]] },
  },
  moth_interrupt: {
    priority: P.mob + 1,
    cooldownMs: 150,
    // Estalo seco e a mariposa caindo tonta.
    noise: { steps: [[30000, 15, 2], [8000, 10, 3, 4000, 0]] },
    pulse1: { duty: 0.5, delay: 2, steps: [["G5", 12, 4], ["D5", 10, 4], ["G4", 8, 6, "C4", 0]] },
    pulse2: { duty: 0.125, delay: 10, vol: 0.5, vibrato: { depth: 1, rate: 10 }, steps: [["E6", 6, 14, "C6", 0]] },
  },
  cat_stun: {
    priority: P.attack,
    cooldownMs: 400,
    // "Atchim!": puxa o ar (sobe), espirra (ruído) e fica tonto (vibrato descendo).
    pulse1: { duty: 0.5, steps: [["A4", 6, 8, "E5", 9], [null, 0, 2], ["E5", 10, 3, "A4", 6]] },
    noise: { delay: 10, steps: [[16000, 14, 4], [12000, 8, 4, 8000, 0]] },
    pulse2: { duty: 0.25, delay: 18, vol: 0.6, vibrato: { depth: 1.2, rate: 8 }, steps: [["C6", 7, 16, "G5", 0]] },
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
  // Spec 027
  "atk_patada_cabral",
  "atk_patada_coraline",
  "atk_bola_de_pelo",
  "atk_bote_na_presa",
  "atk_surto_laranja",
  "atk_presente_da_rua",
  "atk_sopro_protetor",
  "atk_ninhada_em_acao",
  "item_comer",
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
  "bola-de-pelo": "atk_bola_de_pelo",
  "bote-na-presa": "atk_bote_na_presa",
  "surto-laranja": "atk_surto_laranja",
  "presente-da-rua": "atk_presente_da_rua",
  "sopro-protetor": "atk_sopro_protetor",
  "ninhada-em-acao": "atk_ninhada_em_acao",
};

/** Som que toca enquanto o golpe de segurar carrega (só local). */
export const HOLD_SOUNDS: Record<string, SoundId> = {
  barrigada: "atk_barrigada_carga",
};

/** Som da 3ª patada potencializada de cada personagem. */
export const BOOSTED_PATADA_SOUNDS: Record<FighterId, NetSfxId> = {
  chico: "atk_patada_chico",
  nezuko: "atk_patada_nezuko",
  neskau: "atk_patada_neskau",
  cabral: "atk_patada_cabral",
  coraline: "atk_patada_coraline",
};

/** Mapeamento exclusivo 1:1 de cada ataque de mob (`${mobId}:${attackId}`) para seu som dedicado. */
export const MOB_ATTACK_SOUNDS: Record<string, SoundId> = {
  "barata:mordida": "atk_barata_mordida",
  "barata:investida": "atk_barata_investida",
  "mariposa:po-das-asas": "atk_mariposa_po",
  "mariposa:mergulho": "atk_mariposa_mergulho",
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
/** Volume dos sons das baratas (são muitas na horda). */
export const ROACH_SFX_GAIN = 0.6;

/** Duração de um som, s. */
export function soundDuration(id: SoundId): number {
  return soundFrames(RECIPES[id]) / 60;
}

/** Toca um efeito sonoro do catálogo. Devolve a voz (para `stop()`) ou null. */
export function playSfx(id: SoundId, opts: Pick<PlayOptions, "gain" | "cooldownMs" | "transpose" | "priority"> = {}): SfxVoice | null {
  const def: SoundDef = RECIPES[id];
  return sfx.play(id, def, { ...opts, cooldownMs: opts.cooldownMs ?? def.cooldownMs });
}

export const ALL_SOUND_IDS = Object.keys(RECIPES) as SoundId[];
/** Só para os testes conferirem as partituras. */
export const RECIPES_FOR_TEST: Record<string, SoundDef> = RECIPES;

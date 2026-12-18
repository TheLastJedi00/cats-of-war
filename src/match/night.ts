/**
 * A noite da partida (spec 009), sem Phaser e sem rede: relógio, hordas e a fila de
 * baratas em cada entrada. Todo tempo `t` aqui é em segundos desde o começo da partida
 * (o `startsAt` do servidor), então todos os navegadores calculam a mesma coisa.
 */

/** "Anoitecendo": tempo para os gatos se posicionarem antes das 00:00, s. */
export const PREP_S = 10;
/** A noite: de 00:00 a 04:00, s. */
export const NIGHT_S = 240;
/** 1 minuto real = 1 hora da noite. */
export const HOUR_S = 60;
/** Aviso antes de cada horda, s. */
export const WARN_S = 5;
/** Fila na entrada: uma barata a cada tanto, s. */
export const SPAWN_EVERY_S = 0.6;

export type EntryId = "porta" | "janela" | "cozinha";
export const ENTRY_IDS: EntryId[] = ["porta", "janela", "cozinha"];
export const ENTRY_NAMES: Record<EntryId, string> = { porta: "Porta", janela: "Janela", cozinha: "Cozinha" };

/** Sorteio da noite: entrada da 1ª horda e as 2 da 2ª. */
export interface NightPlan {
  seed: number;
  h1: EntryId[];
  h2: EntryId[];
}

export interface Wave {
  entry: EntryId;
  count: number;
}

export interface Horde {
  index: number;
  /** Hora da noite em que começa (0 = 00:00). */
  hour: number;
  /** Começo, em s desde o começo da partida. */
  at: number;
  waves: Wave[];
  total: number;
}

export interface Spawn {
  /** Estável: `h<horda>-<entrada>-<n>`. */
  id: string;
  horde: number;
  entry: EntryId;
  /** Quando sai, em s desde o começo da partida. */
  at: number;
}

export type NightPhase = "prep" | "night" | "dawn";
export type HordeStatus = "por vir" | "entrando" | "encerrada";

/** Gerador pseudoaleatório com seed (mulberry32): mesma seed, mesma sequência. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makePlan(seed: number): NightPlan {
  const rng = seededRng(seed);
  const pick = (from: EntryId[]) => from[Math.min(from.length - 1, Math.floor(rng() * from.length))];
  const h1 = [pick(ENTRY_IDS)];
  const a = pick(ENTRY_IDS);
  const b = pick(ENTRY_IDS.filter((e) => e !== a));
  return { seed, h1, h2: ENTRY_IDS.filter((e) => e === a || e === b) };
}

const all = (count: number): Wave[] => ENTRY_IDS.map((entry) => ({ entry, count }));

export function hordes(plan: NightPlan): Horde[] {
  const waves: Wave[][] = [plan.h1.map((entry) => ({ entry, count: 10 })), plan.h2.map((entry) => ({ entry, count: 10 })), all(10), all(15)];
  return waves.map((w, i) => ({ index: i, hour: i, at: PREP_S + i * HOUR_S, waves: w, total: w.reduce((s, x) => s + x.count, 0) }));
}

export const TOTAL_ROACHES = 105;

const cache = new WeakMap<NightPlan, Spawn[]>();

/** Todas as baratas da noite, na ordem em que saem. */
export function schedule(plan: NightPlan): Spawn[] {
  let s = cache.get(plan);
  if (s) return s;
  s = [];
  for (const h of hordes(plan))
    for (const w of h.waves)
      for (let i = 0; i < w.count; i++) s.push({ id: `h${h.index}-${w.entry}-${i}`, horde: h.index, entry: w.entry, at: h.at + Math.round(i * SPAWN_EVERY_S * 1000) / 1000 });
  s.sort((a, b) => a.at - b.at);
  cache.set(plan, s);
  return s;
}

/** Baratas que saem em (from, to]. */
export function spawnsBetween(plan: NightPlan, from: number, to: number): Spawn[] {
  return schedule(plan).filter((x) => x.at > from && x.at <= to);
}

export function phaseAt(t: number): NightPhase {
  if (t < PREP_S) return "prep";
  return t < PREP_S + NIGHT_S ? "night" : "dawn";
}

/** Hora no relógio da noite: 23:50 no Anoitecendo, 00:00 a 03:59 e 04:00 ao amanhecer. */
export function clockLabel(t: number): string {
  const minutes = Math.floor(Math.min(t, PREP_S + NIGHT_S) - PREP_S + 1e-9);
  const total = ((minutes % 1440) + 1440) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function currentHorde(plan: NightPlan, t: number): Horde | null {
  const hs = hordes(plan).filter((h) => h.at <= t);
  return hs.length ? hs[hs.length - 1] : null;
}

export function nextHorde(plan: NightPlan, t: number): Horde | null {
  return hordes(plan).find((h) => h.at > t) ?? null;
}

/** Horda que começa nos próximos 5 s, com a contagem (5…1). */
export function warningAt(plan: NightPlan, t: number): { horde: Horde; secs: number } | null {
  const h = nextHorde(plan, t);
  if (!h || h.at - t > WARN_S) return null;
  return { horde: h, secs: Math.ceil(h.at - t - 1e-9) };
}

/** Quantas ainda vão sair em cada entrada que está soltando baratas agora. */
export function leftToSpawn(plan: NightPlan, t: number): Partial<Record<EntryId, number>> {
  const out: Partial<Record<EntryId, number>> = {};
  const started = new Set<string>();
  for (const x of schedule(plan)) if (x.at <= t) started.add(`${x.horde}:${x.entry}`);
  for (const x of schedule(plan)) if (x.at > t && started.has(`${x.horde}:${x.entry}`)) out[x.entry] = (out[x.entry] ?? 0) + 1;
  return out;
}

export function hordeStatus(plan: NightPlan, t: number): HordeStatus[] {
  const s = schedule(plan);
  return hordes(plan).map((h) => {
    if (h.at > t) return "por vir";
    return s.some((x) => x.horde === h.index && x.at > t) ? "entrando" : "encerrada";
  });
}

/**
 * Por onde a horda entra: "pela Porta", "pela Janela e pela Cozinha", "por todas as entradas".
 * Fix 024.3: sem a contagem de baratas; o topo do HUD já mostra quantas estão na sala.
 */
export function wavesText(waves: readonly Wave[]): string {
  if (waves.length === ENTRY_IDS.length) return "por todas as entradas";
  return waves.map((w) => `pela ${ENTRY_NAMES[w.entry]}`).join(" e ");
}


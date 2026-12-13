import { furniture, HOUSE, houseEvent, TILE, type Point } from "../data/house";
import { inPoly } from "./terrain";

/**
 * Eventos da sala em função do tempo (s), sem estado escondido: com o mesmo relógio
 * (o do servidor, no Lobby) todo mundo vê a porta, a TV e o sol iguais.
 */

export interface DoorDef {
  hinge: [number, number];
  cycleS: number;
  warnS: number;
  sweepS: number;
  openS: number;
  radius: number;
  push: number;
}
export interface SunDef {
  cycleS: number;
  stillS: number;
  healPctPerS: number;
  length: number;
  width: number;
  swing: number;
}

export const DOOR = houseEvent<DoorDef>("porta");
export const SUN = houseEvent<SunDef>("sol");
export const TV = furniture("rack").mechanic as unknown as { onS: number; offS: number; cone: [number, number][] };

export type DoorPhase = "warn" | "sweep" | "open" | "close" | "closed";
export interface DoorState {
  phase: DoorPhase;
  /** Abertura: 0 fechada, 1 aberta (90°). */
  a: number;
  /** Tempo dentro do ciclo. */
  t: number;
  /** Fechada: quanto falta para o próximo aviso. */
  next?: number;
}

export function doorState(time: number): DoorState {
  const c = DOOR.cycleS;
  const t = ((time % c) + c) % c;
  const s = DOOR.warnS;
  const w = DOOR.sweepS;
  const o = DOOR.openS;
  if (t < s) return { phase: "warn", a: 0, t };
  if (t < s + w) return { phase: "sweep", a: (t - s) / w, t };
  if (t < s + w + o) return { phase: "open", a: 1, t };
  if (t < s + w + o + w) return { phase: "close", a: 1 - (t - s - w - o) / w, t };
  return { phase: "closed", a: 0, t, next: c - t };
}

/** Varrendo: empurrão (px) em quem está no arco que a folha já passou; senão null. */
export function doorPush(d: DoorState, x: number, y: number): Point | null {
  if (d.phase !== "sweep") return null;
  const hx = DOOR.hinge[0] * TILE;
  const hy = DOOR.hinge[1] * TILE;
  const dx = x - hx;
  const dy = y - hy;
  const r = Math.hypot(dx, dy);
  const phi = Math.atan2(dy, dx);
  const ang = (d.a * Math.PI) / 2 + 0.12;
  if (r >= DOOR.radius + 8 || phi < -0.05 || phi > ang) return null;
  return { x: -Math.sin(phi) * DOOR.push, y: Math.cos(phi) * DOOR.push };
}

/** TV: liga e desliga num ciclo; o controle inverte até o próximo ciclo. */
export class TvSwitch {
  broken = false;
  private flipCycle = -1;

  private cycle(t: number): number {
    return Math.floor(t / (TV.onS + TV.offS));
  }

  on(t: number): boolean {
    if (this.broken) return false;
    const normal = t - this.cycle(t) * (TV.onS + TV.offS) < TV.onS;
    return this.flipCycle === this.cycle(t) ? !normal : normal;
  }

  /** Aperta o botão. Devolve false se a TV está quebrada. */
  toggle(t: number): boolean {
    if (this.broken) return false;
    const c = this.cycle(t);
    this.flipCycle = this.flipCycle === c ? -1 : c;
    return true;
  }
}

const JANELA = HOUSE.openings.find((o) => o.id === "janela")!;

/** Faixa de sol no chão, saindo da janela (4 cantos em px). */
export function sunPoly(t: number): Point[] {
  const yc = ((JANELA.from + JANELA.to) / 2) * TILE;
  const half = (SUN.width * TILE) / 2;
  const len = SUN.length * TILE;
  const shift = Math.sin((t / SUN.cycleS) * Math.PI * 2) * SUN.swing * TILE;
  const x0 = (HOUSE.floor.x + HOUSE.floor.w) * TILE;
  return [
    { x: x0, y: yc - half },
    { x: x0, y: yc + half },
    { x: x0 - len, y: yc + half + shift },
    { x: x0 - len, y: yc - half + shift },
  ];
}

export const inSun = (t: number, x: number, y: number) => inPoly(sunPoly(t), x, y);

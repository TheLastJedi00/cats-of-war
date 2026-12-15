import type { NetSfxId } from "../audio/sounds";
import type { BellState } from "../match/bell";
import type { NightPlan } from "../match/night";
import type { ScoreJSON } from "../match/score";
import type { Bite, RoachSnap, SimAction, Snapshot } from "../match/sim";
import type { WhimState } from "../match/whims";

/** Bagunça pela rede (spec 008 → 009): o que um jogador derrubou. */
export type NetMessKind = "fall" | "kick" | "tip" | "chin" | "tv";
export interface NetMess {
  uid: string;
  k: NetMessKind;
  /** Tempo da partida, s. */
  t: number;
  /** Item ou móvel. */
  id?: string;
  x?: number;
  y?: number;
  dir?: 1 | -1;
  rot?: number;
}

export interface NetSfx {
  uid: string;
  s: NetSfxId;
  /** Tempo da partida, s. */
  t: number;
}

/**
 * Canal da partida (spec 009). O anfitrião simula as baratas e publica o estado e o
 * placar; cada jogador manda as próprias ações e recebe os ataques no próprio gato.
 * Posições e integrantes continuam no RoomChannel (spec 003).
 */
export interface MatchChannel {
  readonly uid: string;
  /** Anfitrião atual (null = vaga livre). */
  onHost(cb: (uid: string | null) => void): () => void;
  /** Tenta ser o anfitrião: só se a vaga está livre, é sua ou é de quem não está em `members`. */
  claimHost(members: string[]): Promise<boolean>;
  onPlan(cb: (plan: NightPlan | null) => void): () => void;
  setPlan(plan: NightPlan): Promise<void>;
  /** Uma barata mudou (null = saiu: derrotada ou foi embora). */
  onRoach(cb: (id: string, snap: RoachSnap | null) => void): () => void;
  sendRoaches(snap: Snapshot): Promise<void>;
  /** Último estado publicado, para o novo anfitrião continuar dele. */
  loadRoaches(): Promise<{ t: number; roaches: Record<string, RoachSnap> }>;
  onScore(cb: (score: ScoreJSON | null) => void): () => void;
  sendScore(score: ScoreJSON): Promise<void>;
  /** Spec 024: estado do Guizo Dourado (anfitrião publica). */
  onBell?(cb: (bell: BellState | null) => void): () => void;
  sendBell?(bell: BellState): Promise<void>;
  /** Spec 024: estado do Capricho de Gato ativo (anfitrião publica). */
  onWhim?(cb: (whim: WhimState | null) => void): () => void;
  sendWhim?(whim: WhimState | null): Promise<void>;
  /** Golpe do jogador numa barata (vai para o anfitrião). */
  sendAction(a: SimAction): void;
  /** Anfitrião: cada ação nova, uma vez. */
  onActions(cb: (a: SimAction) => void): () => void;
  /** Anfitrião: ataque de uma barata num gato. */
  sendBite(b: Bite): void;
  /** Ataques no próprio gato, uma vez cada. */
  onBites(cb: (b: Bite) => void): () => void;
  sendMess(e: Omit<NetMess, "uid">): void;
  /** Bagunça feita pelos outros jogadores. */
  onMess(cb: (e: NetMess) => void): () => void;
  /** Publica um som de ataque/ação deste gato para os aliados ouvirem (spec 011). */
  sendSfx(s: NetSfxId, t: number): void;
  /** Sons disparados pelos outros jogadores. */
  onSfx(cb: (e: NetSfx) => void): () => void;
  onEnded(cb: (ended: boolean) => void): () => void;
  /** Anfitrião: a noite acabou. */
  end(): Promise<void>;
  close(): void;
}

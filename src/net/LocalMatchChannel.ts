import type { NetSfxId } from "../audio/sounds";
import type { BellState } from "../match/bell";
import type { NightPlan } from "../match/night";
import type { ScoreJSON } from "../match/score";
import type { Bite, RoachSnap, SimAction, Snapshot } from "../match/sim";
import type { WhimState } from "../match/whims";
import type { MatchChannel, NetItem, NetMess, NetSfx } from "./MatchChannel";

type Fn<T extends unknown[]> = (...a: T) => void;

/** Lista de ouvintes com cancelamento. */
class Hub<T extends unknown[]> {
  private fns = new Set<Fn<T>>();
  on(fn: Fn<T>): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }
  emit(...a: T): void {
    for (const fn of [...this.fns]) fn(...a);
  }
  clear(): void {
    this.fns.clear();
  }
}

/**
 * Partida sem rede (noite solo e testes): o jogador é o anfitrião e tudo passa na hora,
 * em memória. Mesma interface do canal do Realtime Database.
 */
export class LocalMatchChannel implements MatchChannel {
  readonly uid = "local";
  private host: string | null = null;
  private plan: NightPlan | null = null;
  private score: ScoreJSON | null = null;
  private bell: BellState | null = null;
  private whim: WhimState | null = null;
  private ended = false;
  private t = 0;
  private readonly roaches = new Map<string, RoachSnap>();
  private readonly hosts = new Hub<[string | null]>();
  private readonly plans = new Hub<[NightPlan | null]>();
  private readonly roachHub = new Hub<[string, RoachSnap | null]>();
  private readonly scores = new Hub<[ScoreJSON | null]>();
  private readonly bells = new Hub<[BellState | null]>();
  private readonly whims = new Hub<[WhimState | null]>();
  private readonly actions = new Hub<[SimAction]>();
  private readonly bites = new Hub<[Bite]>();
  private readonly endHub = new Hub<[boolean]>();
  private readonly itemHub = new Hub<[string, NetItem | null]>();
  private readonly items = new Map<string, NetItem>();

  onHost(cb: (uid: string | null) => void): () => void {
    cb(this.host);
    return this.hosts.on(cb);
  }

  async claimHost(): Promise<boolean> {
    this.host = this.uid;
    this.hosts.emit(this.host);
    return true;
  }

  onPlan(cb: (plan: NightPlan | null) => void): () => void {
    cb(this.plan);
    return this.plans.on(cb);
  }

  async setPlan(plan: NightPlan): Promise<void> {
    if (this.plan) return;
    this.plan = plan;
    this.plans.emit(plan);
  }

  onRoach(cb: (id: string, snap: RoachSnap | null) => void): () => void {
    for (const [id, s] of this.roaches) cb(id, s);
    return this.roachHub.on(cb);
  }

  async sendRoaches(snap: Snapshot): Promise<void> {
    this.t = snap.t;
    for (const [id, s] of Object.entries(snap.set)) {
      this.roaches.set(id, s);
      this.roachHub.emit(id, s);
    }
    for (const id of snap.removed) {
      this.roaches.delete(id);
      this.roachHub.emit(id, null);
    }
  }

  async loadRoaches(): Promise<{ t: number; roaches: Record<string, RoachSnap> }> {
    return { t: this.t, roaches: Object.fromEntries(this.roaches) };
  }

  onScore(cb: (score: ScoreJSON | null) => void): () => void {
    cb(this.score);
    return this.scores.on(cb);
  }

  async sendScore(score: ScoreJSON): Promise<void> {
    this.score = score;
    this.scores.emit(score);
  }

  onBell(cb: (bell: BellState | null) => void): () => void {
    cb(this.bell);
    return this.bells.on(cb);
  }

  async sendBell(bell: BellState): Promise<void> {
    this.bell = bell;
    this.bells.emit(bell);
  }

  onWhim(cb: (whim: WhimState | null) => void): () => void {
    cb(this.whim);
    return this.whims.on(cb);
  }

  async sendWhim(whim: WhimState | null): Promise<void> {
    this.whim = whim;
    this.whims.emit(whim);
  }

  sendAction(a: SimAction): void {
    this.actions.emit(a);
  }

  onActions(cb: (a: SimAction) => void): () => void {
    return this.actions.on(cb);
  }

  sendBite(b: Bite): void {
    if (b.to === this.uid) this.bites.emit(b);
  }

  onBites(cb: (b: Bite) => void): () => void {
    return this.bites.on(cb);
  }

  /** Sozinho, ninguém mais faz bagunça. */
  sendMess(_e: Omit<NetMess, "uid">): void {}

  onMess(_cb: (e: NetMess) => void): () => void {
    return () => {};
  }

  /** Sozinho, ninguém mais dispara sons remotos. */
  sendSfx(_s: NetSfxId, _t: number): void {}

  onSfx(_cb: (e: NetSfx) => void): () => void {
    return () => {};
  }

  sendItem(i: Omit<NetItem, "uid" | "by">): void {
    const item: NetItem = { ...i, uid: this.uid };
    this.items.set(i.id, item);
    this.itemHub.emit(i.id, item);
  }

  removeItem(id: string): void {
    if (this.items.delete(id)) this.itemHub.emit(id, null);
  }

  async takeItem(id: string): Promise<boolean> {
    const i = this.items.get(id);
    if (!i || i.by) return false;
    i.by = this.uid;
    this.itemHub.emit(id, { ...i });
    return true;
  }

  onItems(cb: (id: string, item: NetItem | null) => void): () => void {
    return this.itemHub.on(cb);
  }

  onEnded(cb: (ended: boolean) => void): () => void {
    cb(this.ended);
    return this.endHub.on(cb);
  }

  async end(): Promise<void> {
    this.ended = true;
    this.endHub.emit(true);
  }

  close(): void {
    for (const h of [this.hosts, this.plans, this.roachHub, this.scores, this.bells, this.whims, this.actions, this.bites, this.endHub, this.itemHub]) h.clear();
  }
}

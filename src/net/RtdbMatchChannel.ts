import {
  get,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  set,
  update,
  type Database,
} from "firebase/database";
import type { NetSfxId } from "../audio/sounds";
import type { BellState } from "../match/bell";
import { ENTRY_IDS, planTier, type EntryId, type NightPlan } from "../match/night";
import type { ScoreJSON } from "../match/score";
import type { Bite, RoachSnap, SimAction, Snapshot } from "../match/sim";
import type { WhimState } from "../match/whims";
import type { MatchChannel, NetItem, NetMess, NetSfx } from "./MatchChannel";

const isEntry = (v: unknown): v is EntryId => typeof v === "string" && (ENTRY_IDS as string[]).includes(v);

export function toPlan(v: Record<string, unknown> | null): NightPlan | null {
  if (!v || typeof v.seed !== "number" || typeof v.h1 !== "string" || typeof v.h2 !== "string") return null;
  const h1 = [v.h1].filter(isEntry);
  const h2 = v.h2.split("|").filter(isEntry);
  // Spec 030: planos sem tier (partidas antigas) são do tier 1.
  return h1.length === 1 && h2.length === 2 ? { seed: v.seed, h1, h2, tier: planTier({ tier: v.tier as number | undefined }) } : null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Ação como vai pela rede (os campos de cada tipo, sem `undefined`). */
function actionJSON(a: SimAction, t: number): Record<string, unknown> {
  return clean({ ...a, t, dmg: "dmg" in a ? round1(a.dmg) : undefined });
}

function toAction(v: Record<string, unknown>): SimAction | null {
  const base = { uid: String(v.uid), cat: v.cat as SimAction["cat"] };
  switch (v.type) {
    case "hit":
      return v.crit === true
        ? { type: "hit", ...base, roach: String(v.roach), dmg: Number(v.dmg) || 0, chinelo: v.chinelo === true, crit: true }
        : { type: "hit", ...base, roach: String(v.roach), dmg: Number(v.dmg) || 0, chinelo: v.chinelo === true };
    case "status":
      return { type: "status", ...base, roach: String(v.roach), status: v.status as "stun" | "slow", secs: Number(v.secs) || 0 };
    case "push":
      return { type: "push", ...base, roach: String(v.roach), dx: Number(v.dx) || 0, dy: Number(v.dy) || 0, px: Number(v.px) || 0 };
    case "faint":
      return { type: "faint", ...base };
    case "tag":
      return { type: "tag", ...base };
    case "slipper_hit":
      return { type: "slipper_hit", ...base, targetUid: String(v.targetUid ?? "") };
    case "mess_pts":
      return { type: "mess_pts", ...base, pct: Number(v.pct) || 0 };
    case "summon":
      return { type: "summon", ...base };
  }
  return null;
}

function toBite(to: string, v: Record<string, unknown>): Bite {
  const b: Bite = { to, roach: String(v.roach), kind: v.kind as Bite["kind"], base: Number(v.base) || 0 };
  if (typeof v.dx === "number" && typeof v.dy === "number") b.dir = { x: v.dx, y: v.dy };
  if (typeof v.kb === "number") b.knockback = v.kb;
  if (typeof v.stun === "number") b.stun = v.stun;
  return b;
}

/**
 * MatchChannel no Realtime Database: roomMatch/{sala}. Ações e ataques são filas
 * (push): quem recebe aplica uma vez e apaga. A bagunça fica, para quem recarregar a
 * página reconstruir a sala.
 */
export class RtdbMatchChannel implements MatchChannel {
  private unsubs: (() => void)[] = [];
  private readonly base: string;

  constructor(
    private readonly db: Database,
    readonly roomId: string,
    readonly uid: string,
    /** Tempo da partida em s (para carimbar ações e bagunça). */
    private readonly clock: () => number = () => 0,
  ) {
    this.base = `roomMatch/${roomId}`;
  }

  private r(path = "") {
    return ref(this.db, path ? `${this.base}/${path}` : this.base);
  }

  onHost(cb: (uid: string | null) => void): () => void {
    return this.track(
      onValue(
        this.r("host"),
        (s) => cb((s.val() as string | null) ?? null),
        () => cb(null),
      ),
    );
  }

  async claimHost(members: string[]): Promise<boolean> {
    const me = this.uid;
    try {
      const res = await runTransaction(this.r("host"), (cur: string | null) => (!cur || cur === me || !members.includes(cur) ? me : undefined), {
        applyLocally: false,
      });
      if (!res.committed || res.snapshot.val() !== me) return false;
      // Se a conexão cair, a vaga fica livre para outro assumir.
      await onDisconnect(this.r("host")).remove();
      return true;
    } catch {
      return false;
    }
  }

  onPlan(cb: (plan: NightPlan | null) => void): () => void {
    return this.track(
      onValue(
        this.r("plan"),
        (s) => cb(toPlan(s.val())),
        () => cb(null),
      ),
    );
  }

  async setPlan(plan: NightPlan): Promise<void> {
    await set(this.r("plan"), { seed: plan.seed, h1: plan.h1[0], h2: plan.h2.join("|"), tier: planTier(plan) });
  }

  onRoach(cb: (id: string, snap: RoachSnap | null) => void): () => void {
    const node = this.r("roaches");
    const emit = (key: string | null, v: unknown) => key && cb(key, (v as RoachSnap | null) ?? null);
    const offs = [
      onChildAdded(node, (s) => emit(s.key, s.val()), () => {}),
      onChildChanged(node, (s) => emit(s.key, s.val()), () => {}),
      onChildRemoved(node, (s) => emit(s.key, null), () => {}),
    ];
    return this.track(() => offs.forEach((off) => off()));
  }

  async sendRoaches(snap: Snapshot): Promise<void> {
    const changes: Record<string, unknown> = { t: round1(snap.t) };
    for (const [id, s] of Object.entries(snap.set)) changes[`roaches/${id}`] = clean(s);
    for (const id of snap.removed) changes[`roaches/${id}`] = null;
    await update(this.r(), changes);
  }

  async loadRoaches(): Promise<{ t: number; roaches: Record<string, RoachSnap> }> {
    const [t, roaches] = await Promise.all([get(this.r("t")), get(this.r("roaches"))]);
    return { t: Number(t.val()) || 0, roaches: (roaches.val() as Record<string, RoachSnap> | null) ?? {} };
  }

  onScore(cb: (score: ScoreJSON | null) => void): () => void {
    return this.track(
      onValue(
        this.r("score"),
        (s) => cb((s.val() as ScoreJSON | null) ?? null),
        () => cb(null),
      ),
    );
  }

  async sendScore(score: ScoreJSON): Promise<void> {
    await set(this.r("score"), score);
  }

  onBell(cb: (bell: BellState | null) => void): () => void {
    return this.track(
      onValue(
        this.r("bell"),
        (s) => cb((s.val() as BellState | null) ?? null),
        () => cb(null),
      ),
    );
  }

  async sendBell(bell: BellState): Promise<void> {
    await set(this.r("bell"), clean(bell));
  }

  onWhim(cb: (whim: WhimState | null) => void): () => void {
    return this.track(
      onValue(
        this.r("whim"),
        (s) => cb((s.val() as WhimState | null) ?? null),
        () => cb(null),
      ),
    );
  }

  async sendWhim(whim: WhimState | null): Promise<void> {
    await set(this.r("whim"), whim ? clean(whim) : null);
  }

  sendAction(a: SimAction): void {
    void push(this.r("actions"), actionJSON(a, round1(this.clock()))).catch(() => {});
  }

  onActions(cb: (a: SimAction) => void): () => void {
    return this.track(
      onChildAdded(
        this.r("actions"),
        (s) => {
          const a = toAction(s.val() as Record<string, unknown>);
          void remove(s.ref).catch(() => {});
          if (a) cb(a);
        },
        () => {},
      ),
    );
  }

  sendBite(b: Bite): void {
    const v = clean({ roach: b.roach, kind: b.kind, base: b.base, t: round1(this.clock()), dx: b.dir ? round1(b.dir.x) : undefined, dy: b.dir ? round1(b.dir.y) : undefined, kb: b.knockback, stun: b.stun });
    void push(this.r(`bites/${b.to}`), v).catch(() => {});
  }

  onBites(cb: (b: Bite) => void): () => void {
    return this.track(
      onChildAdded(
        this.r(`bites/${this.uid}`),
        (s) => {
          void remove(s.ref).catch(() => {});
          cb(toBite(this.uid, s.val() as Record<string, unknown>));
        },
        () => {},
      ),
    );
  }

  sendMess(e: Omit<NetMess, "uid">): void {
    void push(this.r("mess"), clean({ ...e, uid: this.uid, t: round1(e.t) })).catch(() => {});
  }

  onMess(cb: (e: NetMess) => void): () => void {
    return this.track(
      onChildAdded(
        this.r("mess"),
        (s) => {
          const v = s.val() as NetMess;
          if (v && v.uid !== this.uid) cb(v);
        },
        () => {},
      ),
    );
  }

  sendSfx(s: NetSfxId, t: number): void {
    void push(this.r("sfx"), { uid: this.uid, s, t: round1(t) }).catch(() => {});
  }

  onSfx(cb: (e: NetSfx) => void): () => void {
    return this.track(
      onChildAdded(
        this.r("sfx"),
        (snap) => {
          const v = snap.val() as NetSfx;
          if (v && v.uid !== this.uid) cb(v);
        },
        () => {},
      ),
    );
  }

  sendItem(i: Omit<NetItem, "uid" | "by">): void {
    const { id, ...rest } = i;
    void set(this.r(`items/${id}`), { ...rest, uid: this.uid, x: round1(i.x), y: round1(i.y), t: round1(i.t) }).catch(() => {});
  }

  removeItem(id: string): void {
    void remove(this.r(`items/${id}`)).catch(() => {});
  }

  async takeItem(id: string): Promise<boolean> {
    try {
      await set(this.r(`items/${id}/by`), this.uid);
      return true;
    } catch {
      return false;
    }
  }

  onItems(cb: (id: string, item: NetItem | null) => void): () => void {
    const emit = (s: { key: string | null; val(): unknown }) => {
      const v = s.val() as Omit<NetItem, "id"> | null;
      if (s.key && v) cb(s.key, { ...v, id: s.key });
    };
    const offAdd = onChildAdded(this.r("items"), emit, () => {});
    const offChange = onChildChanged(this.r("items"), emit, () => {});
    const offRemove = onChildRemoved(this.r("items"), (s) => s.key && cb(s.key, null), () => {});
    return this.track(() => {
      offAdd();
      offChange();
      offRemove();
    });
  }

  onEnded(cb: (ended: boolean) => void): () => void {
    return this.track(
      onValue(
        this.r("ended"),
        (s) => cb(s.val() === true),
        () => {},
      ),
    );
  }

  async end(): Promise<void> {
    await set(this.r("ended"), true);
  }

  close(): void {
    this.unsubs.splice(0).forEach((off) => off());
  }

  private track(off: () => void): () => void {
    this.unsubs.push(off);
    return () => {
      off();
      this.unsubs = this.unsubs.filter((o) => o !== off);
    };
  }
}

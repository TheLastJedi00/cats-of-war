import type { Auth } from "firebase/auth";
import { doc, onSnapshot, runTransaction, serverTimestamp, type DocumentData, type Firestore } from "firebase/firestore";
import { LocalPlayerStatsService, localRankSeed } from "./LocalPlayerStatsService";
import {
  MEDAL_IDS,
  applyMatchDelta,
  emptyStats,
  sanitizeStats,
  type MatchStatsDelta,
  type PlayerStats,
  type PlayerStatsService,
} from "./PlayerStatsService";

type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface Pending {
  id: string;
  delta: MatchStatsDelta;
}

export interface FirestoreStatsOptions {
  /** Onde ficam o cache e as partidas ainda não enviadas (padrão: localStorage). */
  storage?: KeyValue | null;
  /** Pontos da spec 024 usados na primeira criação do documento (padrão: cow_rank_points_*). */
  seed?: () => PlayerStats;
}

const cacheKey = (uid: string) => `cow_stats_${uid}`;
const pendingKey = (uid: string) => `cow_stats_pending_${uid}`;
/** Uid que já levou os pontos locais da spec 024: em aparelho compartilhado, só a primeira conta migra. */
const MIGRATED_KEY = "cow_stats_migrated_by";

const millis = (v: unknown): number | undefined =>
  v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : undefined;

function fromDoc(d: DocumentData): PlayerStats {
  const s = sanitizeStats(d);
  const at = millis(d.updatedAt);
  if (at !== undefined) s.updatedAt = at;
  return s;
}

/** Documento no formato exato das regras (`validStatsDoc`). */
function toDoc(s: PlayerStats): DocumentData {
  const medals: Record<string, number> = {};
  for (const id of MEDAL_IDS) medals[id] = s.medals[id];
  return {
    soloPoints: s.soloPoints,
    multiPoints: s.multiPoints,
    kills: s.kills,
    faints: s.faints,
    medals,
    updatedAt: serverTimestamp(),
  };
}

const hasProgress = (s: PlayerStats) => s.soloPoints > 0 || s.multiPoints > 0;

function defaultStorage(): KeyValue | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Estatísticas em `users/{uid}/stats/summary` (spec 025). O jogador lê e soma as próprias;
 * amigos confirmados só leem. Guarda um cache local para pintar o menu na hora e uma fila
 * de partidas para quando a rede falha. Sem ninguém logado, usa o fallback local.
 */
export class FirestorePlayerStatsService implements PlayerStatsService {
  private readonly storage: KeyValue | null;
  private readonly seed: () => PlayerStats;
  private readonly local = new LocalPlayerStatsService();
  private readonly mine = new Map<string, Set<(s: PlayerStats) => void>>();
  private readonly memory = new Map<string, string>();
  private syncing: Promise<void> = Promise.resolve();

  constructor(
    private readonly db: Firestore,
    private readonly auth: Auth,
    opts: FirestoreStatsOptions = {},
  ) {
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.seed = opts.seed ?? localRankSeed;
  }

  current(): PlayerStats {
    const uid = this.uid();
    return uid ? this.effective(uid) : this.local.current();
  }

  watch(uid: string, cb: (s: PlayerStats | null) => void): () => void {
    const own = uid === this.uid();
    if (own) {
      const set = this.mine.get(uid) ?? new Set();
      set.add(cb);
      this.mine.set(uid, set);
    }
    cb(own ? this.effective(uid) : null);

    const off = onSnapshot(
      doc(this.db, "users", uid, "stats", "summary"),
      (snap) => {
        const server = snap.exists() ? fromDoc(snap.data({ serverTimestamps: "estimate" })) : null;
        if (!own) {
          cb(server ?? emptyStats());
          return;
        }
        if (server) this.write(cacheKey(uid), server);
        cb(this.effective(uid));
        // Partidas pendentes ou pontos da spec 024 ainda não enviados: manda agora.
        if (this.pending(uid).length || (!server && hasProgress(this.seedFor(uid)))) void this.sync(uid);
      },
      () => cb(own ? this.effective(uid) : emptyStats()),
    );

    return () => {
      off();
      this.mine.get(uid)?.delete(cb);
    };
  }

  async recordMatch(delta: MatchStatsDelta): Promise<PlayerStats> {
    const uid = this.uid();
    if (!uid) return this.local.recordMatch(delta);
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    this.write(pendingKey(uid), [...this.pending(uid), { id, delta }]);
    this.notify(uid);
    await this.sync(uid);
    return this.effective(uid);
  }

  // ---------- interno ----------

  private uid(): string | null {
    return this.auth.currentUser?.uid ?? null;
  }

  /** Último resumo do servidor (ou a semente da 024) + partidas ainda não enviadas. */
  private effective(uid: string): PlayerStats {
    const cached = this.read(cacheKey(uid));
    const base = cached ? sanitizeStats(cached) : this.seedFor(uid);
    return this.pending(uid).reduce((s, p) => applyMatchDelta(s, p.delta), base);
  }

  private seedFor(uid: string): PlayerStats {
    const by = this.read(MIGRATED_KEY);
    return by === null || by === uid ? this.seed() : emptyStats();
  }

  private pending(uid: string): Pending[] {
    const list = this.read(pendingKey(uid));
    return Array.isArray(list) ? (list as Pending[]).filter((p) => p && typeof p.id === "string" && p.delta) : [];
  }

  /** Envia as partidas pendentes numa transação. Uma de cada vez; erro de rede deixa para depois. */
  private sync(uid: string): Promise<void> {
    this.syncing = this.syncing.then(() => this.syncNow(uid)).catch(() => undefined);
    return this.syncing;
  }

  private async syncNow(uid: string): Promise<void> {
    if (uid !== this.uid()) return;
    const batch = this.pending(uid);
    const ref = doc(this.db, "users", uid, "stats", "summary");
    let usedSeed = false;
    const next = await runTransaction(this.db, async (tx) => {
      const snap = await tx.get(ref);
      usedSeed = !snap.exists();
      const base = snap.exists() ? fromDoc(snap.data()) : this.seedFor(uid);
      if (!batch.length && (snap.exists() || !hasProgress(base))) return snap.exists() ? base : null;
      const after = batch.reduce((s, p) => applyMatchDelta(s, p.delta), base);
      tx.set(ref, toDoc(after));
      return after;
    });
    if (!next) return;
    if (usedSeed && this.read(MIGRATED_KEY) === null) this.write(MIGRATED_KEY, uid);
    const sent = new Set(batch.map((p) => p.id));
    this.write(pendingKey(uid), this.pending(uid).filter((p) => !sent.has(p.id)));
    this.write(cacheKey(uid), next);
    this.notify(uid);
  }

  private notify(uid: string): void {
    const s = this.effective(uid);
    for (const cb of this.mine.get(uid) ?? []) cb(s);
  }

  private read(key: string): unknown {
    try {
      const raw = this.storage?.getItem(key) ?? this.memory.get(key) ?? null;
      return raw === null ? null : JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    const raw = JSON.stringify(value);
    this.memory.set(key, raw);
    try {
      this.storage?.setItem(key, raw);
    } catch {
      // storage cheio/bloqueado: fica em memória
    }
  }
}

import { onValue, ref, type Database } from "firebase/database";

const offsets = new WeakMap<Database, number>();

/** Começa a acompanhar a diferença entre o relógio local e o do servidor. */
export function trackServerTime(db: Database): () => void {
  return onValue(ref(db, ".info/serverTimeOffset"), (snap) => offsets.set(db, Number(snap.val()) || 0));
}

/** Horário do servidor em ms (estimado pelo relógio local + diferença). */
export function serverNow(db: Database): number {
  return Date.now() + (offsets.get(db) ?? 0);
}

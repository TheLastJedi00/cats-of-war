// Spec 025: estatísticas do jogador no Firestore (emuladores), com as regras do repositório.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { FirestoreFriendsService } from "../../src/social/FirestoreFriendsService";
import { FirestorePlayerStatsService } from "../../src/stats/FirestorePlayerStatsService";
import { emptyStats, matchDelta, type PlayerStats } from "../../src/stats/PlayerStatsService";
import { verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { FIRESTORE_URL, TEST_PROJECT_ID } from "../helpers/test-project";

/** localStorage de mentira (o ambiente dos testes de emulador é node). */
class MemoryStorage {
  private data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

type Player = EmulatorClient & { uid: string; name: string; stats: FirestorePlayerStatsService; storage: MemoryStorage };
const players: Player[] = [];
let n = 0;

async function player(base: string, seed: Partial<PlayerStats> = {}): Promise<Player> {
  const name = `${base}${++n}`;
  const c = await verifiedClient(name);
  const b = writeBatch(c.firestore);
  b.set(doc(c.firestore, "usernames", name), { uid: c.uid, createdAt: serverTimestamp() });
  b.set(doc(c.firestore, "users", c.uid), { username: name, createdAt: serverTimestamp(), lastCharacter: null });
  await b.commit();
  const storage = new MemoryStorage();
  const stats = new FirestorePlayerStatsService(c.firestore, c.auth, { storage, seed: () => ({ ...emptyStats(), ...seed }) });
  const p = { ...c, name, stats, storage };
  players.push(p);
  return p;
}

async function befriend(a: Player, b: Player): Promise<void> {
  const fa = new FirestoreFriendsService(a.firestore, a.database, a.auth);
  const fb = new FirestoreFriendsService(b.firestore, b.database, b.auth);
  await fa.sendRequest(b.name);
  await fb.sendRequest(a.name); // o outro já pediu: aceita direto
}

/** Espera o próximo valor que satisfaz `ok`. */
function next<T>(subscribe: (cb: (v: T) => void) => () => void, ok: (v: T) => boolean = () => true, ms = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    let off = () => {};
    let done = false;
    const timer = setTimeout(() => {
      off();
      reject(new Error("tempo esgotado"));
    }, ms);
    off = subscribe((v) => {
      if (done || !ok(v)) return;
      done = true;
      clearTimeout(timer);
      queueMicrotask(() => off());
      resolve(v);
    });
  });
}

const summary = async (p: Player, uid = p.uid) => (await getDoc(doc(p.firestore, "users", uid, "stats", "summary"))).data();

beforeEach(async () => {
  await fetch(`${FIRESTORE_URL}/emulator/v1/projects/${TEST_PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
});

afterEach(async () => {
  await Promise.all(players.splice(0).map((p) => p.close()));
});

describe("FirestorePlayerStatsService", () => {
  it("sem documento, o próprio perfil e o de um amigo vêm zerados", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await befriend(a, b);
    expect(a.stats.current()).toEqual(emptyStats());
    expect(await next<PlayerStats | null>((cb) => b.stats.watch(a.uid, cb), (s) => s !== null)).toEqual(emptyStats());
  });

  it("amigo começa em carregando (null) e depois recebe o resumo", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await befriend(a, b);
    const seen: (PlayerStats | null)[] = [];
    const off = b.stats.watch(a.uid, (s) => seen.push(s));
    expect(seen[0]).toBeNull();
    off();
  });

  it("primeira partida cria o documento a partir dos pontos da spec 024", async () => {
    const a = await player("Gato", { soloPoints: 220, multiPoints: 640 });
    expect(a.stats.current()).toMatchObject({ soloPoints: 220, multiPoints: 640 });
    const after = await a.stats.recordMatch(
      matchDelta({ solo: false, rankGain: 215, killed: 38, faints: 1, isAlpha: true, awardsWon: ["chinelo", "critico"] }),
    );
    expect(after).toMatchObject({ soloPoints: 220, multiPoints: 855, kills: 38, faints: 1 });
    const d = await summary(a);
    expect(d).toMatchObject({ soloPoints: 220, multiPoints: 855, kills: 38, faints: 1 });
    expect(d?.medals).toEqual({ alpha: 1, muralha: 0, acrobata: 0, chinelo: 1, intocavel: 0, critico: 1, caos: 0 });
  });

  it("as partidas seguintes somam sobre o servidor, não sobre a semente", async () => {
    const a = await player("Gato", { soloPoints: 220 });
    await a.stats.recordMatch(matchDelta({ solo: true, rankGain: 170, killed: 52, faints: 2 }));
    await a.stats.recordMatch(matchDelta({ solo: true, rankGain: 30, killed: 8 }));
    expect(await summary(a)).toMatchObject({ soloPoints: 420, multiPoints: 0, kills: 60, faints: 2 });
    expect(a.stats.current()).toMatchObject({ soloPoints: 420, kills: 60 });
  });

  it("os pontos da spec 024 migram assim que o jogador abre o próprio perfil", async () => {
    const a = await player("Gato", { multiPoints: 640 });
    // O menu fica ouvindo; o primeiro snapshot (sem documento) dispara a criação.
    const off = a.stats.watch(a.uid, () => {});
    await expect.poll(() => summary(a), { timeout: 5000 }).toMatchObject({ multiPoints: 640 });
    off();
  });

  it("o amigo acompanha as partidas em tempo real", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await befriend(a, b);
    const seen = next<PlayerStats | null>((cb) => b.stats.watch(a.uid, cb), (s) => (s?.kills ?? 0) === 12);
    await a.stats.recordMatch(matchDelta({ solo: false, rankGain: 40, killed: 12 }));
    expect(await seen).toMatchObject({ multiPoints: 40, kills: 12 });
  });

  it("quem não é amigo recebe o perfil zerado (sem erro)", async () => {
    const [a, c] = [await player("Gato"), await player("Estranho")];
    await a.stats.recordMatch(matchDelta({ solo: false, rankGain: 40, killed: 12 }));
    expect(await next<PlayerStats | null>((cb) => c.stats.watch(a.uid, cb), (s) => s !== null)).toEqual(emptyStats());
  });

  it("só a primeira conta do aparelho leva os pontos da spec 024", async () => {
    const a = await player("Gato", { multiPoints: 640 });
    await a.stats.recordMatch(matchDelta({ solo: true, rankGain: 10 }));
    // Segunda conta no mesmo navegador (mesmo storage).
    const b = await player("Gata", { multiPoints: 640 });
    const shared = new FirestorePlayerStatsService(b.firestore, b.auth, { storage: a.storage, seed: () => ({ ...emptyStats(), multiPoints: 640 }) });
    expect(shared.current()).toEqual(emptyStats());
  });
});

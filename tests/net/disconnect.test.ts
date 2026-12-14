import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { goOffline } from "firebase/database";
import { RtdbMatchService } from "../../src/net/RtdbMatchService";
import { clearDatabase, readAsAdmin, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { createWith, joinWith } from "../helpers/match-helpers";

const clients: EmulatorClient[] = [];

async function player(name: string) {
  const c = await verifiedClient(name);
  clients.push(c);
  return { ...c, match: new RtdbMatchService(c.database, c.auth, { consolidatePasses: 0 }) };
}

async function waitFor<T>(read: () => Promise<T>, ok: (v: T) => boolean, ms = 5000): Promise<T> {
  const start = Date.now();
  let v = await read();
  while (!ok(v) && Date.now() - start < ms) {
    await new Promise((r) => setTimeout(r, 100));
    v = await read();
  }
  return v;
}

beforeEach(async () => {
  await clearDatabase();
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

describe("queda de conexão", () => {
  it("quem cai perde a vaga, sai da lista e da sala atual; os outros continuam", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    await joinWith(bob.match, room.code, "nezuko");

    goOffline(bob.database);

    const slots = await waitFor(
      () => readAsAdmin<Record<string, string>>(`rooms/${room.roomId}/slots`),
      (s) => !s?.nezuko,
    );
    expect(slots).toEqual({ chico: alice.uid });
    expect(await readAsAdmin(`roomPlayers/${room.roomId}/${bob.uid}`)).toBeNull();
    expect(await readAsAdmin(`userRoom/${bob.uid}`)).toBeNull();
    expect(await readAsAdmin(`roomPlayers/${room.roomId}/${alice.uid}`)).not.toBeNull();
  });

  it("quem cai na seleção (sem gato) libera a vaga da sala (spec 022)", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    await bob.match.joinByCode(room.code);
    expect(Object.values(await readAsAdmin<Record<string, string>>(`rooms/${room.roomId}/seats`))).toHaveLength(2);

    goOffline(bob.database);

    const seats = await waitFor(
      () => readAsAdmin<Record<string, string> | string[]>(`rooms/${room.roomId}/seats`),
      (s) => Object.values(s ?? {}).filter(Boolean).length === 1,
    );
    expect(Object.values(seats).filter(Boolean)).toEqual([alice.uid]);
    expect(await readAsAdmin(`roomPlayers/${room.roomId}/${bob.uid}`)).toBeNull();
  });

  it("quem trava o gato e cai libera a vaga e o gato", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    await joinWith(bob.match, room.code, "neskau");

    goOffline(bob.database);

    const r = await waitFor(
      () => readAsAdmin<{ slots: Record<string, string>; seats: unknown }>(`rooms/${room.roomId}`),
      (v) => !v?.slots?.neskau && Object.values((v?.seats ?? {}) as object).filter(Boolean).length === 1,
    );
    expect(r.slots).toEqual({ chico: alice.uid });
  });

  it("depois de trocar de gato, a queda libera a vaga nova (e não a antiga)", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    const bobRoom = await joinWith(bob.match, room.code, "nezuko");
    await bob.match.pickCharacter(bobRoom, "neskau");
    // Alice pega a vaga que o Bob largou.
    await alice.match.pickCharacter(room, "nezuko");

    goOffline(bob.database);

    const slots = await waitFor(
      () => readAsAdmin<Record<string, string>>(`rooms/${room.roomId}/slots`),
      (s) => !s?.neskau,
    );
    expect(slots).toEqual({ nezuko: alice.uid });
  });

  it("quem sai normalmente não deixa limpeza pendente para a sala seguinte", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    const first = await joinWith(bob.match, room.code, "nezuko");
    await bob.match.leave(first);
    const again = await joinWith(bob.match, room.code, "neskau");

    goOffline(alice.database);
    await waitFor(
      () => readAsAdmin<Record<string, string>>(`rooms/${room.roomId}/slots`),
      (s) => !s?.chico,
    );
    // A queda da Alice não mexe no Bob.
    expect(await readAsAdmin(`rooms/${room.roomId}/slots/${again.character}`)).toBe(bob.uid);
    expect(await readAsAdmin(`userRoom/${bob.uid}`)).toBe(room.roomId);
  });
});

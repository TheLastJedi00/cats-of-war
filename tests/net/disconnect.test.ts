import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { goOffline } from "firebase/database";
import { RtdbMatchService } from "../../src/net/RtdbMatchService";
import { clearAuthAccounts, clearDatabase, readAsAdmin, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";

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
  await clearAuthAccounts();
  await clearDatabase();
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

describe("queda de conexão", () => {
  it("quem cai perde a vaga, sai da lista e da sala atual; os outros continuam", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await alice.match.createRoom("chico");
    await bob.match.joinByCode(room.code, "nezuko");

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

  it("depois de trocar de gato, a queda libera a vaga nova (e não a antiga)", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await alice.match.createRoom("chico");
    const bobRoom = await bob.match.joinByCode(room.code, "nezuko");
    await bob.match.changeCharacter(bobRoom, "neskau");
    // Alice pega a vaga que o Bob largou.
    await alice.match.changeCharacter(room, "nezuko");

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
    const room = await alice.match.createRoom("chico");
    const first = await bob.match.joinByCode(room.code, "nezuko");
    await bob.match.leave(first);
    const again = await bob.match.joinByCode(room.code, "neskau");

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

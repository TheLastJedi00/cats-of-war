import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { goOffline } from "firebase/database";
import type { RoomSummary } from "../../src/net/MatchService";
import type { PosUpdate, RoomMember, RoomPlayer } from "../../src/net/RoomChannel";
import { RtdbMatchService } from "../../src/net/RtdbMatchService";
import { RtdbRoomChannel } from "../../src/net/RtdbRoomChannel";
import { clearDatabase, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { createWith, joinWith } from "../helpers/match-helpers";

const clients: EmulatorClient[] = [];
const channels: RtdbRoomChannel[] = [];

async function player(name: string) {
  const c = await verifiedClient(name);
  clients.push(c);
  return { ...c, match: new RtdbMatchService(c.database, c.auth, { consolidatePasses: 0 }) };
}

function channel(p: Awaited<ReturnType<typeof player>>, roomId: string): RtdbRoomChannel {
  const ch = new RtdbRoomChannel(p.database, roomId, p.uid);
  channels.push(ch);
  return ch;
}

/** Espera o próximo valor que satisfaz `ok`. */
function next<T>(subscribe: (cb: (v: T) => void) => () => void, ok: (v: T) => boolean = () => true, ms = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    let off = () => {};
    const timer = setTimeout(() => {
      off();
      reject(new Error("tempo esgotado"));
    }, ms);
    off = subscribe((v) => {
      if (!ok(v)) return;
      clearTimeout(timer);
      queueMicrotask(() => off());
      resolve(v);
    });
  });
}

const pos = (extra: Partial<PosUpdate> = {}): PosUpdate => ({ x: 100, y: 80, vx: 0, vy: 0, anim: "stand", seq: 1, ...extra });

beforeEach(async () => {
  await clearDatabase();
});

afterEach(async () => {
  channels.splice(0).forEach((c) => c.close());
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

describe("RtdbRoomChannel", () => {
  it("lista os integrantes e acompanha quem entra e o Pronto", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    const ch = channel(alice, room.roomId);

    const first = await next<RoomPlayer[]>((cb) => ch.onPlayers(cb));
    expect(first.map((p) => p.character)).toEqual(["chico"]);

    const joined = next<RoomPlayer[]>((cb) => ch.onPlayers(cb), (ps) => ps.length === 2);
    await joinWith(bob.match, room.code, "nezuko");
    expect((await joined).map((p) => [p.username, p.character])).toEqual([
      ["Alice", "chico"],
      ["Bob", "nezuko"],
    ]);

    const ready = next<RoomPlayer[]>((cb) => ch.onPlayers(cb), (ps) => ps.some((p) => p.uid === bob.uid && p.ready));
    await bob.match.setReady(room.roomId, true);
    await ready;
  });

  it("quem ainda escolhe o gato aparece só em onMembers (spec 022)", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    const ch = channel(alice, room.roomId);
    const members = next<RoomMember[]>((cb) => ch.onMembers(cb), (ms) => ms.length === 2);
    const b = await bob.match.joinByCode(room.code);
    expect((await members).map((m) => [m.username, m.character])).toEqual([
      ["Alice", "chico"],
      ["Bob", null],
    ]);
    expect((await next<RoomPlayer[]>((cb) => ch.onPlayers(cb))).map((p) => p.username)).toEqual(["Alice"]);

    const picked = next<RoomPlayer[]>((cb) => ch.onPlayers(cb), (ps) => ps.length === 2);
    await bob.match.pickCharacter(b, "neskau");
    expect((await picked).map((p) => p.character)).toEqual(["chico", "neskau"]);
  });

  it("leva a altura na sala e o esconderijo (spec 008)", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    await joinWith(bob.match, room.code, "nezuko");
    const received = next<[string, PosUpdate | null]>((cb) => channel(bob, room.roomId).onPosition((u, p) => cb([u, p])), ([, p]) => p?.seq === 3);
    await channel(alice, room.roomId).sendPosition(pos({ seq: 3, level: 2, hidden: true }));
    const [, p] = await received;
    expect(p).toMatchObject({ level: 2, hidden: true });
  });

  it("entrega a posição dos outros, mas não a própria", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    await joinWith(bob.match, room.code, "nezuko");
    const aliceCh = channel(alice, room.roomId);
    const bobCh = channel(bob, room.roomId);

    const seen: string[] = [];
    aliceCh.onPosition((uid) => seen.push(uid));
    const received = next<[string, PosUpdate | null]>((cb) => bobCh.onPosition((u, p) => cb([u, p])), ([, p]) => p?.seq === 2);

    await aliceCh.sendPosition(pos({ x: 120.456, vx: 155.7, anim: "run_right", seq: 2 }));
    const [uid, p] = await received;
    expect(uid).toBe(alice.uid);
    expect(p).toEqual({ x: 120.5, y: 80, vx: 156, vy: 0, z: 0, anim: "run_right", seq: 2, level: 0, hidden: false });
    expect(seen).not.toContain(alice.uid);
  });

  it("entrega o salto: altura z e animação jump_*", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "neskau");
    await joinWith(bob.match, room.code, "chico");
    const received = next<[string, PosUpdate | null]>(
      (cb) => channel(bob, room.roomId).onPosition((u, p) => cb([u, p])),
      ([, p]) => p?.seq === 3,
    );
    await channel(alice, room.roomId).sendPosition(pos({ z: 13.27, anim: "jump_left", seq: 3 }));
    const [, p] = await received;
    expect(p).toMatchObject({ z: 13.3, anim: "jump_left" });
  });

  it("avisa quando um jogador sai (posição vira null)", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    const bobRoom = await joinWith(bob.match, room.code, "nezuko");
    const aliceCh = channel(alice, room.roomId);
    await channel(bob, room.roomId).sendPosition(pos());

    const gone = next<[string, PosUpdate | null]>((cb) => aliceCh.onPosition((u, p) => cb([u, p])), ([, p]) => p === null);
    await bob.match.leave(bobRoom);
    expect((await gone)[0]).toBe(bob.uid);
  });

  it("estado da sala chega a todos (contagem)", async () => {
    const [alice, bob, carol] = await Promise.all(["Alice", "Bob", "Carol"].map(player));
    const room = await createWith(alice.match, "chico");
    await joinWith(bob.match, room.code, "nezuko");
    await joinWith(carol.match, room.code, "neskau");
    const ch = channel(carol, room.roomId);
    await Promise.all([alice, bob, carol].map((p) => p.match.setReady(room.roomId, true)));

    const starting = next<RoomSummary | null>((cb) => ch.onRoom(cb), (r) => r?.status === "starting");
    await alice.match.startCountdown(room.roomId);
    expect((await starting)?.startsAt).toBeGreaterThan(0);
  });

  it("quem não está na sala recebe lista vazia", async () => {
    const alice = await player("Alice");
    const dan = await player("Dan");
    const room = await createWith(alice.match, "chico");
    expect(await next<RoomPlayer[]>((cb) => channel(dan, room.roomId).onPlayers(cb))).toEqual([]);
  });
});

describe("rejoin", () => {
  it("depois de cair, volta para a mesma sala com o mesmo gato", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await createWith(alice.match, "chico");
    await joinWith(bob.match, room.code, "nezuko");

    goOffline(bob.database);
    await new Promise((r) => setTimeout(r, 500));
    // "Recarregou a página": novo cliente na mesma conta.
    const bob2 = { ...bob, match: new RtdbMatchService(bob.database, bob.auth, { consolidatePasses: 0 }) };
    const { goOnline } = await import("firebase/database");
    goOnline(bob.database);

    expect(await bob2.match.rejoin(room.roomId, "nezuko")).toEqual({ roomId: room.roomId, code: room.code, character: "nezuko" });
  });

  it("se o gato foi pego enquanto estava fora, volta sem gato (para a seleção)", async () => {
    const [alice, bob, carol] = await Promise.all(["Alice", "Bob", "Carol"].map(player));
    const room = await createWith(alice.match, "chico");
    const bobRoom = await joinWith(bob.match, room.code, "nezuko");
    await bob.match.leave(bobRoom);
    await joinWith(carol.match, room.code, "nezuko");

    expect((await bob.match.rejoin(room.roomId, "nezuko")).character).toBeNull();
  });

  it("sala que acabou: room_not_found", async () => {
    const alice = await player("Alice");
    const room = await createWith(alice.match, "chico");
    await alice.match.leave(room);
    await expect(alice.match.rejoin(room.roomId, "chico")).rejects.toMatchObject({ code: "room_not_found" });
  });

  it("ainda na sala: devolve a sala sem mexer em nada", async () => {
    const alice = await player("Alice");
    const room = await createWith(alice.match, "chico");
    expect(await alice.match.rejoin(room.roomId, "nezuko")).toEqual(room);
  });
});

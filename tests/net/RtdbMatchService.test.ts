import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MatchError, type CatId } from "../../src/net/MatchService";
import { RtdbMatchService } from "../../src/net/RtdbMatchService";
import { clearDatabase, readAsAdmin, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";

type Player = EmulatorClient & { uid: string; match: RtdbMatchService };
const players: Player[] = [];

async function player(name: string): Promise<Player> {
  const c = await verifiedClient(name);
  const p = { ...c, match: new RtdbMatchService(c.database, c.auth, { consolidatePasses: 0 }) };
  players.push(p);
  return p;
}

async function expectMatchError(promise: Promise<unknown>, code: string, freeCats?: CatId[]): Promise<void> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(MatchError);
  expect((err as MatchError).code).toBe(code);
  if (freeCats) expect([...(err as MatchError).freeCats].sort()).toEqual([...freeCats].sort());
}

beforeEach(async () => {
  await clearDatabase();
});

afterEach(async () => {
  await Promise.all(players.splice(0).map((p) => p.close()));
});

describe("RtdbMatchService", () => {
  it("cria sala privada com código e volta para ela", async () => {
    const alice = await player("Alice");
    const room = await alice.match.createRoom("chico");
    expect(room.code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(room.character).toBe("chico");
    expect(await readAsAdmin(`codes/${room.code}`)).toBe(room.roomId);
    expect(await alice.match.currentRoom()).toEqual(room);
  });

  it("entra com código, em minúsculas e com espaços", async () => {
    const alice = await player("Alice");
    const bob = await player("Bob");
    const room = await alice.match.createRoom("chico");
    const joined = await bob.match.joinByCode(` ${room.code.toLowerCase()} `, "nezuko");
    expect(joined).toEqual({ roomId: room.roomId, code: room.code, character: "nezuko" });
    expect(await readAsAdmin(`rooms/${room.roomId}/slots`)).toEqual({ chico: alice.uid, nezuko: bob.uid });
  });

  it("erros ao entrar com código", async () => {
    const [alice, bob, carol, dan] = await Promise.all(["Alice", "Bob", "Carol", "Dan"].map(player));
    const room = await alice.match.createRoom("chico");

    await expectMatchError(bob.match.joinByCode("AB", "nezuko"), "invalid_code");
    await expectMatchError(bob.match.joinByCode("ZZZZ", "nezuko"), "room_not_found");
    await expectMatchError(bob.match.joinByCode(room.code, "chico"), "character_taken", ["nezuko", "neskau"]);

    await bob.match.joinByCode(room.code, "nezuko");
    await carol.match.joinByCode(room.code, "neskau");
    await expectMatchError(dan.match.joinByCode(room.code, "chico"), "room_full");
  });

  it("não entra em sala com a contagem começada", async () => {
    const [alice, bob, carol, dan] = await Promise.all(["Alice", "Bob", "Carol", "Dan"].map(player));
    const room = await alice.match.createRoom("chico");
    await bob.match.joinByCode(room.code, "nezuko");
    await carol.match.joinByCode(room.code, "neskau");
    await Promise.all([alice, bob, carol].map((p) => p.match.setReady(room.roomId, true)));
    await alice.match.startCountdown(room.roomId);
    expect(await readAsAdmin(`rooms/${room.roomId}/status`)).toBe("starting");
    await bob.match.leave({ ...room, character: "nezuko" });
    await expectMatchError(dan.match.joinByCode(room.code, "nezuko"), "room_started");
  });

  it("busca rápida entra na sala pública com o gato livre, ou cria uma", async () => {
    const [alice, bob, carol] = await Promise.all(["Alice", "Bob", "Carol"].map(player));
    const a = await alice.match.quickMatch("chico");
    const b = await bob.match.quickMatch("nezuko");
    expect(b.roomId).toBe(a.roomId);
    // Mesmo gato: não cabe na sala da Alice, então cria outra.
    const c = await carol.match.quickMatch("chico");
    expect(c.roomId).not.toBe(a.roomId);
  });

  it("busca rápida ignora salas privadas", async () => {
    const [alice, bob] = await Promise.all(["Alice", "Bob"].map(player));
    const priv = await alice.match.createRoom("chico");
    const b = await bob.match.quickMatch("nezuko");
    expect(b.roomId).not.toBe(priv.roomId);
  });

  it("trocar de gato libera a vaga antiga e zera o Pronto", async () => {
    const [alice, bob] = await Promise.all(["Alice", "Bob"].map(player));
    const room = await alice.match.createRoom("chico");
    const bobRoom = await bob.match.joinByCode(room.code, "nezuko");
    await alice.match.setReady(room.roomId, true);

    const moved = await alice.match.changeCharacter(room, "neskau");
    expect(moved.character).toBe("neskau");
    expect(await readAsAdmin(`rooms/${room.roomId}/slots`)).toEqual({ neskau: alice.uid, nezuko: bob.uid });
    expect(await readAsAdmin(`roomPlayers/${room.roomId}/${alice.uid}/ready`)).toBe(false);

    await expectMatchError(alice.match.changeCharacter(moved, bobRoom.character), "character_taken", ["chico"]);
  });

  it("contagem: começa com 3/3 prontos, cancela ao desmarcar, termina em started", async () => {
    const [alice, bob, carol] = await Promise.all(["Alice", "Bob", "Carol"].map(player));
    const room = await alice.match.createRoom("chico");
    await bob.match.joinByCode(room.code, "nezuko");
    await carol.match.joinByCode(room.code, "neskau");
    await Promise.all([alice, bob, carol].map((p) => p.match.setReady(room.roomId, true)));

    await alice.match.startCountdown(room.roomId);
    const startsAt = await readAsAdmin<number>(`rooms/${room.roomId}/startsAt`);
    expect(startsAt).toBeGreaterThan(Date.now() + 1000);

    await carol.match.setReady(room.roomId, false);
    expect(await readAsAdmin(`rooms/${room.roomId}/status`)).toBe("open");
    expect(await readAsAdmin(`rooms/${room.roomId}/lobby`)).toBe("private:open");

    await carol.match.setReady(room.roomId, true);
    await alice.match.startCountdown(room.roomId);
    await new Promise((r) => setTimeout(r, 3300));
    await bob.match.markStarted(room.roomId);
    expect(await readAsAdmin(`rooms/${room.roomId}/status`)).toBe("started");
  });

  it("contagem: também começa com apenas 2 jogadores prontos", async () => {
    const [alice, bob] = await Promise.all(["Alice", "Bob"].map(player));
    const room = await alice.match.createRoom("chico");
    await bob.match.joinByCode(room.code, "nezuko");
    await Promise.all([alice, bob].map((p) => p.match.setReady(room.roomId, true)));

    await alice.match.startCountdown(room.roomId);
    expect(await readAsAdmin(`rooms/${room.roomId}/status`)).toBe("starting");
  });

  it("sair libera a vaga; o último a sair apaga a sala e o código", async () => {
    const [alice, bob] = await Promise.all(["Alice", "Bob"].map(player));
    const room = await alice.match.createRoom("chico");
    const bobRoom = await bob.match.joinByCode(room.code, "nezuko");

    await bob.match.leave(bobRoom);
    expect(await readAsAdmin(`rooms/${room.roomId}/slots`)).toEqual({ chico: alice.uid });
    expect(await bob.match.currentRoom()).toBeNull();

    await alice.match.leave(room);
    expect(await readAsAdmin(`rooms/${room.roomId}`)).toBeNull();
    expect(await readAsAdmin(`codes/${room.code}`)).toBeNull();
  });

  it("entrar em outra sala sai da anterior", async () => {
    const [alice, bob] = await Promise.all(["Alice", "Bob"].map(player));
    const first = await alice.match.createRoom("chico");
    const bobRoom = await bob.match.createRoom("nezuko");
    await alice.match.joinByCode(bobRoom.code, "chico");
    expect(await readAsAdmin(`rooms/${first.roomId}`)).toBeNull();
    expect((await alice.match.currentRoom())?.roomId).toBe(bobRoom.roomId);
  });
});

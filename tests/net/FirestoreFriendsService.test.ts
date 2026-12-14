// Spec 022: amigos e convites no Firestore (emuladores), com as regras do repositório.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { FirestoreFriendsService } from "../../src/social/FirestoreFriendsService";
import { FriendError, type Friend, type FriendRequest, type RoomInvite } from "../../src/social/FriendsService";
import { verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { FIRESTORE_URL, TEST_PROJECT_ID } from "../helpers/test-project";

type Player = EmulatorClient & { uid: string; name: string; friends: FirestoreFriendsService };
const players: Player[] = [];
let n = 0;

/** Jogador com perfil e username reservados (como depois do cadastro). Nomes únicos por teste. */
async function player(base: string): Promise<Player> {
  const name = `${base}${++n}`;
  const c = await verifiedClient(name);
  // Perfil e reserva juntos, como o cadastro (as regras exigem os dois).
  const b = writeBatch(c.firestore);
  b.set(doc(c.firestore, "usernames", name), { uid: c.uid, createdAt: serverTimestamp() });
  b.set(doc(c.firestore, "users", c.uid), { username: name, createdAt: serverTimestamp(), lastCharacter: null });
  await b.commit();
  const p = { ...c, name, friends: new FirestoreFriendsService(c.firestore, c.database, c.auth) };
  players.push(p);
  return p;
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

async function expectFriendError(p: Promise<unknown>, code: string): Promise<void> {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(FriendError);
  expect((err as FriendError).code).toBe(code);
}

beforeEach(async () => {
  await fetch(`${FIRESTORE_URL}/emulator/v1/projects/${TEST_PROJECT_ID}/databases/(default)/documents`, {
    method: "DELETE",
  });
});

afterEach(async () => {
  await Promise.all(players.splice(0).map((p) => p.close()));
});

describe("FirestoreFriendsService", () => {
  it("pedido, aceite e os dois na lista um do outro", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    expect(await a.friends.sendRequest(b.name)).toEqual({ kind: "sent", username: b.name });

    const out = await next<FriendRequest[]>((cb) => a.friends.onOutgoing(cb), (r) => r.length === 1);
    expect(out[0]).toMatchObject({ from: a.uid, to: b.uid, toName: b.name });
    const inc = await next<FriendRequest[]>((cb) => b.friends.onIncoming(cb), (r) => r.length === 1);
    expect(inc[0]).toMatchObject({ from: a.uid, fromName: a.name });

    await b.friends.accept(inc[0]);
    const fa = await next<Friend[]>((cb) => a.friends.onFriends(cb), (f) => f.length === 1);
    expect(fa).toEqual([{ uid: b.uid, username: b.name }]);
    const fb = await next<Friend[]>((cb) => b.friends.onFriends(cb), (f) => f.length === 1);
    expect(fb).toEqual([{ uid: a.uid, username: a.name }]);
    await next<FriendRequest[]>((cb) => a.friends.onOutgoing(cb), (r) => r.length === 0);
  });

  it("erros de Enviar pedido", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await expectFriendError(a.friends.sendRequest("ninguem_aqui"), "not_found");
    await expectFriendError(a.friends.sendRequest("a b"), "invalid");
    await expectFriendError(a.friends.sendRequest(a.name), "self");
    // Busca exata: maiúsculas importam.
    await expectFriendError(a.friends.sendRequest(b.name.toUpperCase()), "not_found");
    await a.friends.sendRequest(b.name);
    await expectFriendError(a.friends.sendRequest(b.name), "already_sent");
  });

  it("se o outro já pediu, enviar aceita direto", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await a.friends.sendRequest(b.name);
    expect(await b.friends.sendRequest(a.name)).toEqual({ kind: "accepted", username: a.name });
    await next<Friend[]>((cb) => a.friends.onFriends(cb), (f) => f.length === 1);
    await expectFriendError(a.friends.sendRequest(b.name), "already_friends");
  });

  it("recusar e cancelar apagam o pedido", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await a.friends.sendRequest(b.name);
    const inc = await next<FriendRequest[]>((cb) => b.friends.onIncoming(cb), (r) => r.length === 1);
    await b.friends.dismissRequest(inc[0]);
    await next<FriendRequest[]>((cb) => a.friends.onOutgoing(cb), (r) => r.length === 0);

    await a.friends.sendRequest(b.name);
    const out = await next<FriendRequest[]>((cb) => a.friends.onOutgoing(cb), (r) => r.length === 1);
    await a.friends.dismissRequest(out[0]);
    await next<FriendRequest[]>((cb) => b.friends.onIncoming(cb), (r) => r.length === 0);
  });

  it("remover tira dos dois lados", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await a.friends.sendRequest(b.name);
    await b.friends.sendRequest(a.name);
    await next<Friend[]>((cb) => a.friends.onFriends(cb), (f) => f.length === 1);
    await a.friends.remove(b.uid);
    await next<Friend[]>((cb) => a.friends.onFriends(cb), (f) => f.length === 0);
    await next<Friend[]>((cb) => b.friends.onFriends(cb), (f) => f.length === 0);
  });

  it("convite para a sala: chega ao amigo, substitui o anterior e some ao recusar", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    await a.friends.sendRequest(b.name);
    await b.friends.sendRequest(a.name);
    await next<Friend[]>((cb) => a.friends.onFriends(cb), (f) => f.length === 1);

    await a.friends.invite(b.uid, { roomId: "-Nsala1", code: "KTZQ" });
    const first = await next<RoomInvite[]>((cb) => b.friends.onInvites(cb), (i) => i.length === 1);
    expect(first[0]).toMatchObject({ from: a.uid, fromName: a.name, roomId: "-Nsala1", code: "KTZQ" });
    expect(first[0].createdAt).toBeGreaterThan(Date.now() - 60_000);

    await a.friends.invite(b.uid, { roomId: "-Nsala2", code: "WXYZ" });
    const second = await next<RoomInvite[]>((cb) => b.friends.onInvites(cb), (i) => i.length === 1 && i[0].code === "WXYZ");
    await b.friends.dismissInvite(second[0]);
    await next<RoomInvite[]>((cb) => b.friends.onInvites(cb), (i) => i.length === 0);
  });

  it("presença: online, na sala e offline", async () => {
    const [a, b] = [await player("Gato"), await player("Gata")];
    const { setPresence } = await import("../../src/net/presence");
    await setPresence(a.database, a.uid, "room");
    expect(await next((cb) => b.friends.onPresence(a.uid, cb), (s) => s === "room")).toBe("room");
    await setPresence(a.database, a.uid, "offline");
    expect(await next((cb) => b.friends.onPresence(a.uid, cb), (s) => s === "offline")).toBe("offline");
  });
});

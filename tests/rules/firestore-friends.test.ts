// Spec 022: amigos (pedido com aceite) e convites para a sala, no Firestore.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import { createRulesEnv, unverified, verified } from "../helpers/rules-env";

let env: RulesTestEnvironment;
const now = () => firebase.firestore.FieldValue.serverTimestamp();

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const createdAt = new Date(2026, 0, 1);
    for (const [uid, username] of [["alice", "Alice"], ["bob", "Bob"], ["carol", "Carol"]]) {
      await ctx.firestore().doc(`users/${uid}`).set({ username, createdAt, lastCharacter: null });
      await ctx.firestore().doc(`usernames/${username}`).set({ uid, createdAt });
    }
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (uid: string, token = verified(`${uid}@cats.test`)) => env.authenticatedContext(uid, token).firestore();
const NAMES: Record<string, string> = { alice: "Alice", bob: "Bob", carol: "Carol" };

const request = (from: string, to: string, extra: Record<string, unknown> = {}) => ({
  from,
  fromName: NAMES[from],
  to,
  toName: NAMES[to],
  createdAt: now(),
  ...extra,
});
const sendRequest = (from: string, to: string, extra: Record<string, unknown> = {}, by = from) =>
  as(by).doc(`friendRequests/${from}_${to}`).set(request(from, to, extra));

/** Quem recebeu (`to`) aceita: cria os dois lados e apaga o pedido, numa escrita só. */
function accept(from: string, to: string, by = to) {
  const db = as(by);
  const batch = db.batch();
  batch.set(db.doc(`users/${to}/friends/${from}`), { username: NAMES[from], since: now() });
  batch.set(db.doc(`users/${from}/friends/${to}`), { username: NAMES[to], since: now() });
  batch.delete(db.doc(`friendRequests/${from}_${to}`));
  return batch.commit();
}

async function seedFriends(a: string, b: string): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const since = new Date(2026, 0, 2);
    await ctx.firestore().doc(`users/${a}/friends/${b}`).set({ username: NAMES[b], since });
    await ctx.firestore().doc(`users/${b}/friends/${a}`).set({ username: NAMES[a], since });
  });
}

const invite = (from: string, to: string, extra: Record<string, unknown> = {}) => ({
  from,
  fromName: NAMES[from],
  to,
  roomId: "-Nsala1",
  code: "KTZQ",
  createdAt: now(),
  ...extra,
});
const sendInvite = (from: string, to: string, extra: Record<string, unknown> = {}, by = from) =>
  as(by).doc(`invites/${to}_${from}`).set(invite(from, to, extra));

describe("friendRequests: enviar", () => {
  it("envia pedido para outra pessoa", async () => {
    await assertSucceeds(sendRequest("alice", "bob"));
  });

  it("precisa ter e-mail confirmado", async () => {
    await assertFails(
      env.authenticatedContext("alice", unverified()).firestore().doc("friendRequests/alice_bob").set(request("alice", "bob")),
    );
  });

  it("não envia em nome de outra pessoa", async () => {
    await assertFails(sendRequest("alice", "bob", {}, "carol"));
  });

  it("não envia para si mesmo", async () => {
    await assertFails(as("alice").doc("friendRequests/alice_alice").set({ ...request("alice", "bob"), to: "alice", toName: "Alice" }));
  });

  it("o id é from_to", async () => {
    await assertFails(as("alice").doc("friendRequests/qualquer").set(request("alice", "bob")));
    await assertFails(as("alice").doc("friendRequests/bob_alice").set(request("alice", "bob")));
  });

  it("os nicknames são os dos perfis", async () => {
    await assertFails(sendRequest("alice", "bob", { fromName: "Outro" }));
    await assertFails(sendRequest("alice", "bob", { toName: "Outro" }));
  });

  it("não envia para quem não existe", async () => {
    await assertFails(as("alice").doc("friendRequests/alice_dan").set({ ...request("alice", "bob"), to: "dan", toName: "Dan" }));
  });

  it("sem campos extras e com a hora do servidor", async () => {
    await assertFails(sendRequest("alice", "bob", { msg: "oi" }));
    await assertFails(sendRequest("alice", "bob", { createdAt: new Date(2020, 0, 1) }));
  });

  it("não envia para quem já é amigo", async () => {
    await seedFriends("alice", "bob");
    await assertFails(sendRequest("alice", "bob"));
  });

  it("não envia se o outro já mandou pedido (tem que aceitar)", async () => {
    await assertSucceeds(sendRequest("bob", "alice"));
    await assertFails(sendRequest("alice", "bob"));
  });

  it("não altera um pedido", async () => {
    await assertSucceeds(sendRequest("alice", "bob"));
    await assertFails(as("alice").doc("friendRequests/alice_bob").update({ toName: "Carol" }));
  });
});

describe("friendRequests: ler e apagar", () => {
  beforeEach(async () => {
    await assertSucceeds(sendRequest("alice", "bob"));
  });

  it("quem enviou e quem recebeu leem; os outros, não", async () => {
    await assertSucceeds(as("alice").doc("friendRequests/alice_bob").get());
    await assertSucceeds(as("bob").doc("friendRequests/alice_bob").get());
    await assertFails(as("carol").doc("friendRequests/alice_bob").get());
  });

  it("cada um lista os recebidos e os enviados; ninguém lista todos", async () => {
    const got = await assertSucceeds(as("bob").collection("friendRequests").where("to", "==", "bob").get());
    expect(got.size).toBe(1);
    await assertSucceeds(as("alice").collection("friendRequests").where("from", "==", "alice").get());
    await assertFails(as("carol").collection("friendRequests").where("to", "==", "bob").get());
    await assertFails(as("bob").collection("friendRequests").get());
  });

  it("quem enviou cancela; quem recebeu recusa; os outros, não", async () => {
    await assertFails(as("carol").doc("friendRequests/alice_bob").delete());
    await assertSucceeds(as("bob").doc("friendRequests/alice_bob").delete());
    await assertSucceeds(sendRequest("alice", "bob"));
    await assertSucceeds(as("alice").doc("friendRequests/alice_bob").delete());
  });
});

describe("amigos: aceitar", () => {
  beforeEach(async () => {
    await assertSucceeds(sendRequest("alice", "bob"));
  });

  it("quem recebeu aceita: os dois lados num batch que apaga o pedido", async () => {
    await assertSucceeds(accept("alice", "bob"));
    const mine = await assertSucceeds(as("bob").doc("users/bob/friends/alice").get());
    expect(mine.data()?.username).toBe("Alice");
  });

  it("quem enviou não aceita o próprio pedido", async () => {
    await assertFails(accept("alice", "bob", "alice"));
  });

  it("sem apagar o pedido, não vira amigo", async () => {
    const db = as("bob");
    const batch = db.batch();
    batch.set(db.doc("users/bob/friends/alice"), { username: "Alice", since: now() });
    batch.set(db.doc("users/alice/friends/bob"), { username: "Bob", since: now() });
    await assertFails(batch.commit());
  });

  it("não se coloca na lista de ninguém sem pedido", async () => {
    await assertFails(as("carol").doc("users/alice/friends/carol").set({ username: "Carol", since: now() }));
    await assertFails(as("carol").doc("users/carol/friends/alice").set({ username: "Alice", since: now() }));
  });

  it("o nickname guardado é o do perfil", async () => {
    const db = as("bob");
    const batch = db.batch();
    batch.set(db.doc("users/bob/friends/alice"), { username: "Falsa", since: now() });
    batch.set(db.doc("users/alice/friends/bob"), { username: "Bob", since: now() });
    batch.delete(db.doc("friendRequests/alice_bob"));
    await assertFails(batch.commit());
  });
});

describe("amigos: ler e remover", () => {
  beforeEach(async () => {
    await seedFriends("alice", "bob");
  });

  it("cada um lê só a própria lista", async () => {
    await assertSucceeds(as("alice").collection("users/alice/friends").get());
    await assertFails(as("bob").collection("users/alice/friends").get());
  });

  it("remover apaga os dois lados; quem é de fora não remove", async () => {
    await assertFails(as("carol").doc("users/alice/friends/bob").delete());
    const db = as("alice");
    const batch = db.batch();
    batch.delete(db.doc("users/alice/friends/bob"));
    batch.delete(db.doc("users/bob/friends/alice"));
    await assertSucceeds(batch.commit());
  });

  it("não altera um amigo", async () => {
    await assertFails(as("alice").doc("users/alice/friends/bob").update({ username: "Outro" }));
  });
});

describe("convites para a sala", () => {
  beforeEach(async () => {
    await seedFriends("alice", "bob");
  });

  it("convida um amigo", async () => {
    await assertSucceeds(sendInvite("alice", "bob"));
  });

  it("não convida quem não é amigo", async () => {
    await assertFails(sendInvite("alice", "carol"));
  });

  it("não convida em nome de outra pessoa", async () => {
    await assertFails(sendInvite("alice", "bob", {}, "carol"));
  });

  it("o id é to_from, com o nickname do perfil e um código de sala válido", async () => {
    await assertFails(as("alice").doc("invites/alice_bob").set(invite("alice", "bob")));
    await assertFails(sendInvite("alice", "bob", { fromName: "Outro" }));
    await assertFails(sendInvite("alice", "bob", { code: "ABCI" }));
    await assertFails(sendInvite("alice", "bob", { extra: 1 }));
  });

  it("um convite novo substitui o anterior", async () => {
    await assertSucceeds(sendInvite("alice", "bob"));
    await assertSucceeds(sendInvite("alice", "bob", { code: "WXYZ" }));
  });

  it("o convidado lista os seus; os outros, não", async () => {
    await assertSucceeds(sendInvite("alice", "bob"));
    const got = await assertSucceeds(as("bob").collection("invites").where("to", "==", "bob").get());
    expect(got.size).toBe(1);
    await assertFails(as("carol").collection("invites").where("to", "==", "bob").get());
    await assertFails(as("carol").doc("invites/bob_alice").get());
  });

  it("convidado recusa (apaga); quem convidou também apaga; os outros, não", async () => {
    await assertSucceeds(sendInvite("alice", "bob"));
    await assertFails(as("carol").doc("invites/bob_alice").delete());
    await assertSucceeds(as("bob").doc("invites/bob_alice").delete());
    await assertSucceeds(sendInvite("alice", "bob"));
    await assertSucceeds(as("alice").doc("invites/bob_alice").delete());
  });
});

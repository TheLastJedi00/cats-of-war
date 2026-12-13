import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import { createRulesEnv, unverified, verified } from "../helpers/rules-env";

let env: RulesTestEnvironment;
const now = () => firebase.firestore.FieldValue.serverTimestamp();
const profile = (username = "Chico", extra: Record<string, unknown> = {}) => ({
  username,
  createdAt: now(),
  lastCharacter: null,
  ...extra,
});
const reservation = (uid: string, extra: Record<string, unknown> = {}) => ({
  uid,
  createdAt: now(),
  ...extra,
});

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearFirestore();
});
afterAll(async () => {
  await env.cleanup();
});

const as = (uid: string, token = verified()) => env.authenticatedContext(uid, token).firestore();

/** Cria perfil + reserva de username atomicamente (como faz o cadastro). */
function createAccount(
  db: ReturnType<typeof as>,
  uid: string,
  username: string,
  profileExtra: Record<string, unknown> = {},
  reservationExtra: Record<string, unknown> = {},
) {
  const batch = db.batch();
  batch.set(db.doc(`usernames/${username}`), reservation(uid, reservationExtra));
  batch.set(db.doc(`users/${uid}`), profile(username, profileExtra));
  return batch.commit();
}

async function seedAlice(): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const createdAt = new Date(2026, 0, 1);
    await ctx.firestore().doc("usernames/Alice").set({ uid: "alice", createdAt });
    await ctx.firestore().doc("users/alice").set({ username: "Alice", createdAt, lastCharacter: null });
  });
}

describe("users/{uid} + usernames/{username}: criar", () => {
  it("cada um cria o próprio perfil + reserva de username, mesmo sem confirmar e-mail", async () => {
    await assertSucceeds(createAccount(as("alice", unverified()), "alice", "Chico_01"));
  });

  it("não cria o perfil de outra pessoa", async () => {
    await assertFails(createAccount(as("alice"), "bob", "Bob_01"));
  });

  it("visitante sem login não cria", async () => {
    await assertFails(createAccount(env.unauthenticatedContext().firestore(), "alice", "Alice_01"));
  });

  it("não cria users/{uid} sem reservar usernames/{username}", async () => {
    await assertFails(as("alice").doc("users/alice").set(profile("Alice_01")));
  });

  it("não reserva usernames/{username} sem criar users/{uid} com o mesmo username", async () => {
    await assertFails(as("alice").doc("usernames/Alice_01").set(reservation("alice")));
    const db = as("alice");
    const batch = db.batch();
    batch.set(db.doc("usernames/Alice_01"), reservation("alice"));
    batch.set(db.doc("users/alice"), profile("Outro_01"));
    await assertFails(batch.commit());
  });

  it("username tem de 3 a 16 caracteres, só letras ASCII, números e _ (sem espaços nem acentos)", async () => {
    await assertFails(createAccount(as("alice"), "alice", "Al"));
    await assertFails(createAccount(as("alice"), "alice", "A".repeat(17)));
    await assertFails(createAccount(as("alice"), "alice", "Gato Um"));
    await assertFails(createAccount(as("alice"), "alice", "Gatão"));
    await assertFails(createAccount(as("alice"), "alice", "gato-1"));
    await assertFails(createAccount(as("alice"), "alice", "gato.1"));
    await assertSucceeds(createAccount(as("alice"), "alice", "A".repeat(16)));
  });

  it("case-sensitive: Chico e chico são usernames diferentes", async () => {
    await assertSucceeds(createAccount(as("alice"), "alice", "Chico"));
    await assertSucceeds(createAccount(as("bob"), "bob", "chico"));
  });

  it("bloqueia username duplicado (exatamente igual)", async () => {
    await assertSucceeds(createAccount(as("alice"), "alice", "Chico"));
    await assertFails(createAccount(as("bob"), "bob", "Chico"));
  });

  it("createdAt precisa ser o horário do servidor", async () => {
    await assertFails(createAccount(as("alice"), "alice", "Alice", { createdAt: new Date(2020, 0, 1) }));
    await assertFails(createAccount(as("alice"), "alice", "Alice", {}, { createdAt: new Date(2020, 0, 1) }));
  });

  it("lastCharacter só aceita null ou um gato do jogo", async () => {
    await assertFails(createAccount(as("alice"), "alice", "Alice", { lastCharacter: "garfield" }));
    await assertSucceeds(createAccount(as("alice"), "alice", "Alice", { lastCharacter: "nezuko" }));
  });

  it("não aceita campos fora do perfil ou da reserva", async () => {
    await assertFails(createAccount(as("alice"), "alice", "Alice", { admin: true }));
    await assertFails(createAccount(as("alice"), "alice", "Alice", {}, { admin: true }));
  });
});

describe("usernames/{username}: leitura, alteração e remoção", () => {
  beforeEach(seedAlice);

  it("permite checar disponibilidade com get (mesmo sem login), mas bloqueia list", async () => {
    await assertSucceeds(env.unauthenticatedContext().firestore().doc("usernames/Alice").get());
    await assertSucceeds(as("bob").doc("usernames/Alice").get());
    await assertFails(env.unauthenticatedContext().firestore().collection("usernames").get());
    await assertFails(as("alice").collection("usernames").get());
  });

  it("não permite alterar nem apagar uma reserva", async () => {
    await assertFails(as("alice").doc("usernames/Alice").update({ uid: "bob" }));
    await assertFails(as("bob").doc("usernames/Alice").set(reservation("bob")));
    await assertFails(as("alice").doc("usernames/Alice").delete());
  });
});

describe("users/{uid}: ler, alterar e apagar", () => {
  beforeEach(seedAlice);

  it("cada um lê só o próprio perfil", async () => {
    await assertSucceeds(as("alice").doc("users/alice").get());
    await assertFails(as("bob").doc("users/alice").get());
  });

  it("altera apenas lastCharacter mantendo o username fixo", async () => {
    await assertSucceeds(as("alice").doc("users/alice").update({ lastCharacter: "chico" }));
  });

  it("username é fixo e não pode ser alterado", async () => {
    await assertFails(as("alice").doc("users/alice").update({ username: "Alice2" }));
  });

  it("não altera o perfil de outra pessoa", async () => {
    await assertFails(as("bob").doc("users/alice").update({ lastCharacter: "chico" }));
  });

  it("createdAt não muda depois de criado", async () => {
    await assertFails(as("alice").doc("users/alice").update({ createdAt: now() }));
  });

  it("alteração também valida campos", async () => {
    await assertFails(as("alice").doc("users/alice").update({ lastCharacter: "garfield" }));
    await assertFails(as("alice").doc("users/alice").update({ admin: true }));
  });

  it("ninguém apaga o perfil pelo app", async () => {
    await assertFails(as("alice").doc("users/alice").delete());
  });
});

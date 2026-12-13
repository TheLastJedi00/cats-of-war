import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import { createRulesEnv, unverified, verified } from "../helpers/rules-env";

let env: RulesTestEnvironment;
const now = () => firebase.firestore.FieldValue.serverTimestamp();
const profile = (extra: Record<string, unknown> = {}) => ({ displayName: "Chico", createdAt: now(), lastCharacter: null, ...extra });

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

async function seedAlice(): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc("users/alice").set({ displayName: "Alice", createdAt: new Date(2026, 0, 1), lastCharacter: null });
  });
}

describe("users/{uid}: criar", () => {
  it("cada um cria o próprio perfil, mesmo sem ter confirmado o e-mail", async () => {
    await assertSucceeds(as("alice", unverified()).doc("users/alice").set(profile()));
  });

  it("não cria o perfil de outra pessoa", async () => {
    await assertFails(as("alice").doc("users/bob").set(profile()));
  });

  it("visitante sem login não cria", async () => {
    await assertFails(env.unauthenticatedContext().firestore().doc("users/alice").set(profile()));
  });

  it("nome com 3 a 16 caracteres", async () => {
    await assertFails(as("alice").doc("users/alice").set(profile({ displayName: "Al" })));
    await assertFails(as("alice").doc("users/alice").set(profile({ displayName: "A".repeat(17) })));
    await assertFails(as("alice").doc("users/alice").set(profile({ displayName: 42 })));
    await assertSucceeds(as("alice").doc("users/alice").set(profile({ displayName: "A".repeat(16) })));
  });

  it("createdAt precisa ser o horário do servidor", async () => {
    await assertFails(as("alice").doc("users/alice").set(profile({ createdAt: new Date(2020, 0, 1) })));
  });

  it("lastCharacter só aceita null ou um gato do jogo", async () => {
    await assertFails(as("alice").doc("users/alice").set(profile({ lastCharacter: "garfield" })));
    await assertSucceeds(as("alice").doc("users/alice").set(profile({ lastCharacter: "nezuko" })));
  });

  it("não aceita campos fora do perfil", async () => {
    await assertFails(as("alice").doc("users/alice").set(profile({ admin: true })));
  });
});

describe("users/{uid}: ler, alterar e apagar", () => {
  beforeEach(seedAlice);

  it("cada um lê só o próprio perfil", async () => {
    await assertSucceeds(as("alice").doc("users/alice").get());
    await assertFails(as("bob").doc("users/alice").get());
  });

  it("altera nome e último gato", async () => {
    await assertSucceeds(as("alice").doc("users/alice").update({ displayName: "Alice2", lastCharacter: "chico" }));
  });

  it("não altera o perfil de outra pessoa", async () => {
    await assertFails(as("bob").doc("users/alice").update({ displayName: "Hacker" }));
  });

  it("createdAt não muda depois de criado", async () => {
    await assertFails(as("alice").doc("users/alice").update({ createdAt: now() }));
  });

  it("alteração também valida nome e campos", async () => {
    await assertFails(as("alice").doc("users/alice").update({ displayName: "x" }));
    await assertFails(as("alice").doc("users/alice").update({ admin: true }));
  });

  it("ninguém apaga o perfil pelo app", async () => {
    await assertFails(as("alice").doc("users/alice").delete());
  });
});

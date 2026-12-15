// Spec 025: estatísticas do jogador em users/{uid}/stats/summary (dono escreve, amigos leem).
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import firebase from "firebase/compat/app";
import { createRulesEnv, unverified, verified } from "../helpers/rules-env";

let env: RulesTestEnvironment;
const now = () => firebase.firestore.FieldValue.serverTimestamp();
const MEDALS = ["alpha", "muralha", "acrobata", "chinelo", "intocavel", "critico", "caos"] as const;

const medals = (extra: Record<string, unknown> = {}) => ({ ...Object.fromEntries(MEDALS.map((m) => [m, 0])), ...extra });
const stats = (extra: Record<string, unknown> = {}) => ({
  soloPoints: 220,
  multiPoints: 640,
  kills: 10,
  faints: 2,
  medals: medals(),
  updatedAt: now(),
  ...extra,
});
const path = (uid: string) => `users/${uid}/stats/summary`;

beforeAll(async () => {
  env = await createRulesEnv();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const at = new Date(2026, 0, 1);
    for (const [uid, username] of [["alice", "Alice"], ["bob", "Bob"], ["carol", "Carol"]]) {
      await db.doc(`users/${uid}`).set({ username, createdAt: at, lastCharacter: null });
    }
    // alice e bob são amigos; carol não é amiga de ninguém.
    await db.doc("users/alice/friends/bob").set({ username: "Bob", since: at });
    await db.doc("users/bob/friends/alice").set({ username: "Alice", since: at });
    await db.doc(path("alice")).set({ ...stats(), updatedAt: at });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (uid: string, token = verified(`${uid}@cats.test`)) => env.authenticatedContext(uid, token).firestore();

describe("stats/summary: leitura", () => {
  it("o dono lê o próprio resumo", async () => {
    await assertSucceeds(as("alice").doc(path("alice")).get());
  });

  it("amigo confirmado lê o resumo", async () => {
    await assertSucceeds(as("bob").doc(path("alice")).get());
  });

  it("amigo lê mesmo quando o resumo ainda não existe", async () => {
    await assertSucceeds(as("alice").doc(path("bob")).get());
  });

  it("quem não é amigo não lê", async () => {
    await assertFails(as("carol").doc(path("alice")).get());
  });

  it("amigo sem e-mail confirmado não lê", async () => {
    await assertFails(as("bob", unverified("bob@cats.test")).doc(path("alice")).get());
  });

  it("visitante sem login não lê", async () => {
    await assertFails(env.unauthenticatedContext().firestore().doc(path("alice")).get());
  });

  it("não lista os resumos de outra pessoa", async () => {
    await assertFails(as("carol").collection("users/alice/stats").get());
  });
});

describe("stats/summary: criação", () => {
  it("o dono cria um resumo válido", async () => {
    await assertSucceeds(as("bob").doc(path("bob")).set(stats()));
  });

  it("não cria o resumo de outra pessoa", async () => {
    await assertFails(as("alice").doc(path("bob")).set(stats()));
  });

  it("só aceita o id summary", async () => {
    await assertFails(as("bob").doc("users/bob/stats/outro").set(stats()));
  });

  it("recusa chave extra", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ hack: 1 })));
  });

  it("recusa chave faltando", async () => {
    const { kills: _, ...sem } = stats();
    await assertFails(as("bob").doc(path("bob")).set(sem));
  });

  it("recusa número negativo", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ faints: -1 })));
  });

  it("recusa número não inteiro", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ soloPoints: 1.5 })));
  });

  it("recusa texto no lugar de número", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ kills: "10" })));
  });

  it("recusa updatedAt diferente da hora do servidor", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ updatedAt: new Date(2020, 0, 1) })));
  });

  it("recusa medalha desconhecida", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ medals: medals({ laser: 1 }) })));
  });

  it("recusa medalha faltando", async () => {
    const { caos: _, ...sem } = medals();
    await assertFails(as("bob").doc(path("bob")).set(stats({ medals: sem })));
  });

  it("recusa medalha negativa", async () => {
    await assertFails(as("bob").doc(path("bob")).set(stats({ medals: medals({ alpha: -1 }) })));
  });
});

describe("stats/summary: atualização", () => {
  it("o dono soma uma partida", async () => {
    await assertSucceeds(
      as("alice").doc(path("alice")).set(stats({ multiPoints: 855, kills: 48, faints: 3, medals: medals({ alpha: 1, chinelo: 1 }) })),
    );
  });

  it("aceita salvar os mesmos valores", async () => {
    await assertSucceeds(as("alice").doc(path("alice")).set(stats()));
  });

  it("amigo não altera o resumo", async () => {
    await assertFails(as("bob").doc(path("alice")).set(stats({ kills: 99 })));
  });

  for (const key of ["soloPoints", "multiPoints", "kills", "faints"]) {
    it(`recusa diminuir ${key}`, async () => {
      await assertFails(as("alice").doc(path("alice")).set(stats({ [key]: 0 })));
    });
  }

  for (const m of MEDALS) {
    it(`recusa diminuir a medalha ${m}`, async () => {
      await env.withSecurityRulesDisabled((ctx) =>
        ctx.firestore().doc(path("alice")).set({ ...stats(), medals: medals({ [m]: 2 }), updatedAt: new Date(2026, 0, 1) }),
      );
      await assertFails(as("alice").doc(path("alice")).set(stats({ medals: medals({ [m]: 1 }) })));
    });
  }

  it("recusa chave extra na atualização", async () => {
    await assertFails(as("alice").doc(path("alice")).set(stats({ extra: true })));
  });
});

describe("stats/summary: remoção", () => {
  it("ninguém apaga o resumo", async () => {
    await assertFails(as("alice").doc(path("alice")).delete());
  });
});

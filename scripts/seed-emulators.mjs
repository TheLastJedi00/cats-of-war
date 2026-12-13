#!/usr/bin/env node
// Recria as contas de teste no emulador de Auth (e perfis/usernames no Firestore), já com e-mail confirmado.
// Uso direto (com os emuladores no ar): node scripts/seed-emulators.mjs
import { pathToFileURL } from "node:url";
import { TEST_USERS } from "./test-users.mjs";

const AUTH_HOST = "http://127.0.0.1:9099";
const FIRESTORE_HOST = "http://127.0.0.1:8080";
const PROJECT = "demo-cats-of-war";

async function authCall(path, body) {
  const res = await fetch(`${AUTH_HOST}/identitytoolkit.googleapis.com/v1/${path}?key=demo-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${JSON.stringify(json.error ?? json)}`);
  return json;
}

async function firestoreSet(docPath, fields) {
  const res = await fetch(`${FIRESTORE_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/${docPath}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new Error(`firestoreSet(${docPath}): ${await res.text()}`);
}

export async function seedTestUsers() {
  await fetch(`${AUTH_HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  const now = new Date().toISOString();
  for (const u of TEST_USERS) {
    const { localId } = await authCall("accounts:signUp", { email: u.email, password: u.password });
    await authCall(`projects/${PROJECT}/accounts:update`, { localId, emailVerified: true, displayName: u.username });
    await firestoreSet(`users/${localId}`, {
      username: { stringValue: u.username },
      createdAt: { timestampValue: now },
      lastCharacter: { nullValue: null },
    });
    await firestoreSet(`usernames/${u.username}`, {
      uid: { stringValue: localId },
      createdAt: { timestampValue: now },
    });
  }
  return TEST_USERS.map((u) => u.email);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const emails = await seedTestUsers();
  console.log(`contas de teste: ${emails.join(", ")}`);
}

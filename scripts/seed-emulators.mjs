#!/usr/bin/env node
// Recria as contas de teste no emulador de Auth, já com e-mail confirmado.
// Uso direto (com os emuladores no ar): node scripts/seed-emulators.mjs
import { pathToFileURL } from "node:url";
import { TEST_USERS } from "./test-users.mjs";

const HOST = "http://127.0.0.1:9099";
const PROJECT = "demo-cats-of-war";

async function call(path, body) {
  const res = await fetch(`${HOST}/identitytoolkit.googleapis.com/v1/${path}?key=demo-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${JSON.stringify(json.error ?? json)}`);
  return json;
}

export async function seedTestUsers() {
  await fetch(`${HOST}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  for (const u of TEST_USERS) {
    const { localId } = await call("accounts:signUp", { email: u.email, password: u.password });
    await call(`projects/${PROJECT}/accounts:update`, { localId, emailVerified: true, displayName: u.displayName });
  }
  return TEST_USERS.map((u) => u.email);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const emails = await seedTestUsers();
  console.log(`contas de teste: ${emails.join(", ")}`);
}

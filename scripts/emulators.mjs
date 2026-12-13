#!/usr/bin/env node
// Sobe os emuladores do Firebase e cria as 3 contas de teste assim que o Auth responder.
// Ctrl+C encerra tudo. Os dados não são salvos entre execuções.
import { spawn } from "node:child_process";
import { seedTestUsers } from "./seed-emulators.mjs";

const child = spawn("node scripts/firebase.mjs emulators:start --project demo-cats-of-war", {
  stdio: "inherit",
  shell: true,
});
child.on("exit", (code) => process.exit(code ?? 0));

async function waitForAuth(timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch("http://127.0.0.1:9099/");
      if (res.ok) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("O emulador de Auth não respondeu em 2 minutos.");
}

try {
  await waitForAuth();
  const emails = await seedTestUsers();
  console.log(`\n✔ Contas de teste prontas: ${emails.join(", ")} (senhas em scripts/test-users.mjs)\n`);
} catch (err) {
  console.error(`\nNão consegui criar as contas de teste: ${err.message}\n`);
}

#!/usr/bin/env node
// Roda os testes de regras/emulador. Se os emuladores já estiverem no ar (npm run emulators),
// usa eles; senão, sobe emuladores temporários com `firebase emulators:exec`.
import { spawn, spawnSync } from "node:child_process";

const VITEST = "vitest run -c vitest.emulator.config.ts";
const extra = process.argv.slice(2).join(" ");

async function running() {
  try {
    await Promise.all(["9099", "8080", "9000"].map((p) => fetch(`http://127.0.0.1:${p}/`)));
    return true;
  } catch {
    return false;
  }
}

const check = spawnSync("node scripts/build-database-rules.mjs --check", { stdio: "inherit", shell: true });
if (check.status !== 0) process.exit(1);

const command = (await running())
  ? `${VITEST} ${extra}`
  : `node scripts/firebase.mjs emulators:exec --project demo-cats-of-war --only auth,firestore,database "${VITEST} ${extra}"`;

const child = spawn(command, { stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 1));

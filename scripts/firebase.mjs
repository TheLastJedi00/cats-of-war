#!/usr/bin/env node
// Roda a Firebase CLI com um Java 21+ (exigido pelos emuladores).
// O caminho vem de COW_JAVA_HOME (variável de ambiente ou .env.local); sem ele, usa o Java do sistema.
// Uso: node scripts/firebase.mjs <argumentos da firebase CLI>
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";

function readLocalEnv(key) {
  if (!existsSync(".env.local")) return undefined;
  const line = readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim() || undefined;
}

const env = { ...process.env };
const javaHome = process.env.COW_JAVA_HOME || readLocalEnv("COW_JAVA_HOME");
if (javaHome) {
  if (!existsSync(join(javaHome, "bin"))) {
    console.error(`COW_JAVA_HOME aponta para uma pasta sem bin/: ${javaHome}`);
    process.exit(1);
  }
  env.JAVA_HOME = javaHome;
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = join(javaHome, "bin") + delimiter + (env[pathKey] ?? "");
}

const quote = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const child = spawn(["firebase", ...process.argv.slice(2)].map(quote).join(" "), { env, stdio: "inherit", shell: true });
child.on("exit", (code) => process.exit(code ?? 1));

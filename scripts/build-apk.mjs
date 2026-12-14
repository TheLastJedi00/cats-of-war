#!/usr/bin/env node
// Gera o APK do jogo (spec 004): vite build → cap sync android → gradlew assembleDebug → dist-apk/.
// Uso: npm run apk
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { ANDROID_DIR, findAndroidSdk, findJavaHome, runGradle } from "./android.mjs";

const OUT_DIR = "dist-apk";
const BUILT_APK = join(ANDROID_DIR, "app", "build", "outputs", "apk", "debug", "app-debug.apk");

function run(command) {
  console.log(`\n▶ ${command}\n`);
  return new Promise((done, reject) => {
    const child = spawn(command, { stdio: "inherit", shell: true });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? done() : reject(new Error(`"${command}" terminou com erro (código ${code}).`))));
  });
}

try {
  // Confere SDK e JDK antes do build da web, para falhar cedo com a mensagem certa.
  findAndroidSdk();
  findJavaHome();

  await run("npm run build");
  await run("npx cap sync android");
  await runGradle(["assembleDebug"]);

  if (!existsSync(BUILT_APK)) throw new Error(`O Gradle terminou, mas não achei ${BUILT_APK}.`);
  mkdirSync(OUT_DIR, { recursive: true });
  const target = join(OUT_DIR, "cats-of-war.apk");
  copyFileSync(BUILT_APK, target);
  console.log(`\n✔ APK pronto: ${target}\n`);
} catch (err) {
  console.error(`\n✖ ${err.message}\n`);
  process.exit(1);
}

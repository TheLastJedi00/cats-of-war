#!/usr/bin/env node
// Acha o Android SDK e o JDK e roda o Gradle do projeto android/ (spec 004).
// Caminhos: COW_ANDROID_HOME e COW_ANDROID_JAVA_HOME (variável de ambiente ou .env.local);
// sem elas, tenta os locais padrão do Android Studio.
// Uso direto: node scripts/android.mjs <tarefas do Gradle>   (ex.: assembleDebug)
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ANDROID_DIR = resolve("android");

function readLocalEnv(key) {
  if (!existsSync(".env.local")) return undefined;
  const line = readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim() || undefined;
}

const fromEnv = (key) => process.env[key] || readLocalEnv(key);

function sdkCandidates() {
  const home = homedir();
  return [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Android", "Sdk"),
    join(home, "Library", "Android", "sdk"),
    join(home, "Android", "Sdk"),
  ].filter(Boolean);
}

function jdkCandidates() {
  const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
  return [
    join(programFiles, "Android", "Android Studio", "jbr"),
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs", "Android Studio", "jbr"),
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home",
    "/opt/android-studio/jbr",
    join(homedir(), "android-studio", "jbr"),
    process.env.JAVA_HOME,
  ].filter(Boolean);
}

/** compileSdk do projeto (android/variables.gradle). */
export function compileSdk() {
  const text = readFileSync(join(ANDROID_DIR, "variables.gradle"), "utf8");
  const match = text.match(/compileSdkVersion\s*=\s*(\d+)/);
  if (!match) throw new Error("Não achei compileSdkVersion em android/variables.gradle.");
  return Number(match[1]);
}

function fail(lines) {
  throw new Error(lines.join("\n"));
}

export function findAndroidSdk() {
  const configured = fromEnv("COW_ANDROID_HOME");
  const sdk = configured ?? sdkCandidates().find((p) => existsSync(join(p, "platforms")));
  if (!sdk || !existsSync(join(sdk, "platforms"))) {
    fail([
      configured
        ? `COW_ANDROID_HOME aponta para uma pasta que não é um Android SDK: ${configured}`
        : "Não achei o Android SDK.",
      "Instale o Android Studio e, no SDK Manager, o Android SDK Platform e as Build-Tools.",
      "Se o SDK estiver em outro lugar, ponha o caminho em COW_ANDROID_HOME no .env.local",
      "(no Android Studio: Settings → Languages & Frameworks → Android SDK → Android SDK Location).",
    ]);
  }
  const api = compileSdk();
  const platforms = [`android-${api}`, `android-${api}.0`];
  if (!platforms.some((p) => existsSync(join(sdk, "platforms", p)))) {
    fail([
      `O SDK em ${sdk} não tem o Android SDK Platform ${api}.`,
      `Instale pelo SDK Manager do Android Studio (SDK Platforms → API ${api}).`,
    ]);
  }
  if (!existsSync(join(sdk, "licenses", "android-sdk-license"))) {
    fail([
      `As licenças do Android SDK ainda não foram aceitas (${sdk}).`,
      "Abra o SDK Manager do Android Studio e aceite, ou rode sdkmanager --licenses.",
    ]);
  }
  return sdk;
}

export function findJavaHome() {
  const configured = fromEnv("COW_ANDROID_JAVA_HOME");
  const javaBin = (home) => join(home, "bin", process.platform === "win32" ? "java.exe" : "java");
  const jdk = configured ?? jdkCandidates().find((p) => existsSync(javaBin(p)));
  if (!jdk || !existsSync(javaBin(jdk))) {
    fail([
      configured
        ? `COW_ANDROID_JAVA_HOME aponta para uma pasta sem bin/java: ${configured}`
        : "Não achei o JDK do Android Studio.",
      "O Android Studio traz um JDK na pasta jbr/ da instalação.",
      "Ponha esse caminho em COW_ANDROID_JAVA_HOME no .env.local",
      "(ex.: C:\\Program Files\\Android\\Android Studio\\jbr).",
    ]);
  }
  return jdk;
}

/** Roda o gradlew do android/ com o SDK e o JDK achados. Resolve quando o Gradle termina bem. */
export function runGradle(tasks) {
  const sdk = findAndroidSdk();
  const javaHome = findJavaHome();
  const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, JAVA_HOME: javaHome };
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = join(javaHome, "bin") + delimiter + (env[pathKey] ?? "");

  // Caminho completo e entre aspas: a pasta do projeto tem espaço no nome.
  const gradlew = join(ANDROID_DIR, process.platform === "win32" ? "gradlew.bat" : "gradlew");
  console.log(`\n▶ Gradle ${tasks.join(" ")}\n  SDK: ${sdk}\n  JDK: ${javaHome}\n`);
  return new Promise((done, reject) => {
    const child = spawn([`"${gradlew}"`, ...tasks].join(" "), { cwd: ANDROID_DIR, env, stdio: "inherit", shell: true });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? done() : reject(new Error(`O Gradle terminou com erro (código ${code}).`))));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const tasks = process.argv.slice(2);
  try {
    await runGradle(tasks.length ? tasks : ["tasks"]);
  } catch (err) {
    console.error(`\n✖ ${err.message}\n`);
    process.exit(1);
  }
}

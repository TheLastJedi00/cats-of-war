#!/usr/bin/env node
// Migra contas existentes (displayName -> username único e idempotente, substituindo espaços por _).
// Uso:
//   Emulador (dry-run): node scripts/migrate-usernames.mjs --emulator --dry-run
//   Emulador (aplicar): node scripts/migrate-usernames.mjs --emulator
//   Produção (dry-run): FIREBASE_ACCESS_TOKEN=... node scripts/migrate-usernames.mjs --dry-run
//   Produção (aplicar): FIREBASE_ACCESS_TOKEN=... node scripts/migrate-usernames.mjs
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { planUsernameMigration } from "./username-migration.mjs";

function parseArgs(argv) {
  const args = { dryRun: false, emulator: false, project: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--emulator") args.emulator = true;
    else if (a === "--project" && argv[i + 1]) args.project = argv[++i];
  }
  return args;
}

function defaultProject(emulator) {
  if (emulator) return "demo-cats-of-war";
  if (existsSync(".firebaserc")) {
    const rc = JSON.parse(readFileSync(".firebaserc", "utf8"));
    if (rc.projects?.default) return rc.projects.default;
  }
  throw new Error("Informe --project <id> ou configure .firebaserc.");
}

function docId(name) {
  return name.slice(name.lastIndexOf("/") + 1);
}

async function listCollection(baseUrl, collection, headers) {
  const docs = [];
  let pageToken = "";
  do {
    const qs = new URLSearchParams({ pageSize: "300" });
    if (pageToken) qs.set("pageToken", pageToken);
    const res = await fetch(`${baseUrl}/${collection}?${qs}`, { headers });
    if (!res.ok) throw new Error(`listCollection(${collection}): ${res.status} ${await res.text()}`);
    const json = await res.json();
    if (Array.isArray(json.documents)) docs.push(...json.documents);
    pageToken = json.nextPageToken ?? "";
  } while (pageToken);
  return docs;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const project = args.project || defaultProject(args.emulator);
  const token = args.emulator ? "owner" : process.env.FIREBASE_ACCESS_TOKEN;
  if (!token) {
    throw new Error("Defina FIREBASE_ACCESS_TOKEN (ou use --emulator para rodar no emulador local).");
  }

  const firestoreHost = args.emulator ? "http://127.0.0.1:8080" : "https://firestore.googleapis.com";
  const authHost = args.emulator ? "http://127.0.0.1:9099" : "https://identitytoolkit.googleapis.com";
  const baseUrl = `${firestoreHost}/v1/projects/${project}/databases/(default)/documents`;
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const [userDocs, usernameDocs] = await Promise.all([
    listCollection(baseUrl, "users", headers),
    listCollection(baseUrl, "usernames", headers),
  ]);

  const existingUsernames = new Map();
  for (const d of usernameDocs) {
    const uid = d.fields?.uid?.stringValue;
    if (uid) existingUsernames.set(docId(d.name), uid);
  }

  const users = userDocs.map((d) => ({
    uid: docId(d.name),
    username: d.fields?.username?.stringValue,
    displayName: d.fields?.displayName?.stringValue,
    createdAt: d.fields?.createdAt,
    lastCharacter: d.fields?.lastCharacter ?? { nullValue: null },
  }));

  const actions = planUsernameMigration(users, existingUsernames);
  const byUid = new Map(users.map((u) => [u.uid, u]));

  console.log(`Projeto: ${project} (${args.emulator ? "emulador" : "produção"})`);
  console.log(`Usuários encontrados: ${users.length} | A migrar: ${actions.length} | Já migrados: ${users.length - actions.length}`);

  for (const a of actions) {
    const prev = byUid.get(a.uid);
    const label = prev?.displayName ?? prev?.username ?? "(sem nome)";
    console.log(`  - ${a.uid}: "${label}" -> "${a.username}"`);
  }

  if (args.dryRun || actions.length === 0) {
    if (args.dryRun) console.log("Modo --dry-run: nenhuma alteração foi gravada.");
    return;
  }

  const now = new Date().toISOString();
  for (const a of actions) {
    const prev = byUid.get(a.uid);
    const createdAt = prev?.createdAt ?? { timestampValue: now };

    if (a.needsReservation) {
      const res = await fetch(`${baseUrl}/usernames/${encodeURIComponent(a.username)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          fields: {
            uid: { stringValue: a.uid },
            createdAt,
          },
        }),
      });
      if (!res.ok) throw new Error(`usernames/${a.username}: ${res.status} ${await res.text()}`);
    }

    if (a.needsUserUpdate) {
      // Substitui o documento para garantir que `displayName` seja removido e `username` gravado.
      const res = await fetch(`${baseUrl}/users/${encodeURIComponent(a.uid)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          fields: {
            username: { stringValue: a.username },
            createdAt,
            lastCharacter: prev?.lastCharacter ?? { nullValue: null },
          },
        }),
      });
      if (!res.ok) throw new Error(`users/${a.uid}: ${res.status} ${await res.text()}`);
    }

    if (a.needsAuthUpdate) {
      const authUrl = args.emulator
        ? `${authHost}/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update?key=demo-api-key`
        : `${authHost}/v1/projects/${project}/accounts:update`;
      const res = await fetch(authUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ localId: a.uid, displayName: a.username }),
      });
      if (!res.ok) {
        const text = await res.text();
        // No emulador pode haver doc de teste sem conta no Auth: avisa sem abortar o restante.
        console.warn(`  [aviso] Auth update falhou para ${a.uid}: ${res.status} ${text}`);
      }
    }
  }

  console.log(`Migração concluída: ${actions.length} conta(s) atualizada(s).`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

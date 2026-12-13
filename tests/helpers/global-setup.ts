import { readFileSync } from "node:fs";
import { DB_URL, FIRESTORE_URL, TEST_DB_NS, TEST_PROJECT_ID } from "./test-project";

/** Carrega as regras do repositório no projeto de testes dos emuladores. */
export default async function setup(): Promise<void> {
  const db = await fetch(`${DB_URL}/.settings/rules.json?ns=${TEST_DB_NS}`, {
    method: "PUT",
    headers: { Authorization: "Bearer owner" },
    body: readFileSync("database.rules.json", "utf8"),
  });
  if (!db.ok) throw new Error(`Regras do Realtime Database: ${db.status} ${await db.text()}`);

  const fs = await fetch(`${FIRESTORE_URL}/emulator/v1/projects/${TEST_PROJECT_ID}:securityRules`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rules: { files: [{ name: "firestore.rules", content: readFileSync("firestore.rules", "utf8") }] } }),
  });
  if (!fs.ok) throw new Error(`Regras do Firestore: ${fs.status} ${await fs.text()}`);
}

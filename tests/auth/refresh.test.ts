import { afterEach, describe, expect, it, vi } from "vitest";
import { FirebaseAuthService } from "../../src/auth/FirebaseAuthService";
import { REFRESH_INTERVAL_MS } from "../../src/auth/session";
import { EMULATOR_HOST, EMULATOR_PORTS, EMULATOR_PROJECT_ID } from "../../src/firebase.config";
import { emulatorClient, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";

const AUTH_URL = `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`;

let client: (EmulatorClient & { uid: string }) | null = null;
let now = 1_000_000;

async function loggedIn(name: string): Promise<FirebaseAuthService> {
  client = await verifiedClient(name);
  const service = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => "", now: () => now });
  await service.init();
  // Conta com perfil (users/{uid}); sem ele o status seria needs_username (spec 026).
  await service.reserveUsername(client.uid, `${name}_${Date.now().toString(36).slice(-5)}`.slice(0, 16));
  await service.reload();
  expect(service.status()).toBe("verified");
  return service;
}

/** Desativa a conta direto no emulador, como no console do Firebase. */
async function disable(uid: string): Promise<void> {
  const res = await fetch(`${AUTH_URL}/identitytoolkit.googleapis.com/v1/projects/${EMULATOR_PROJECT_ID}/accounts:update?key=demo-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ localId: uid, disableUser: true }),
  });
  expect(res.ok).toBe(true);
}

afterEach(async () => {
  await client?.close();
  client = null;
  vi.restoreAllMocks();
});

describe("refresh()", () => {
  it("sessão válida continua, sem motivo de saída", async () => {
    const service = await loggedIn("renova");
    expect(await service.refresh()).toBe("verified");
    expect(service.lastSignOutReason()).toBeNull();
  });

  it("conta desativada: sai, avisa os ouvintes e marca a sessão como expirada", async () => {
    const service = await loggedIn("desativa");
    const listener = vi.fn();
    service.onChange(listener);
    await disable(client!.uid);

    expect(await service.refresh()).toBe("anon");
    expect(service.lastSignOutReason()).toBe("expired");
    expect(listener).toHaveBeenCalled();
  });

  it("sem rede: continua logado", async () => {
    const service = await loggedIn("offline");
    vi.spyOn(client!.auth.currentUser!, "getIdToken").mockRejectedValue({ code: "auth/network-request-failed" });
    expect(await service.refresh()).toBe("verified");
    expect(service.lastSignOutReason()).toBeNull();
  });

  it("depois de falhar por rede, a próxima volta ao app tenta de novo", async () => {
    const service = await loggedIn("retenta");
    const spy = vi.spyOn(client!.auth.currentUser!, "getIdToken").mockRejectedValueOnce({ code: "auth/network-request-failed" });
    await service.refresh();
    await service.refresh();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(service.status()).toBe("verified");
  });

  it("confere no máximo 1× a cada 5 min", async () => {
    const service = await loggedIn("intervalo");
    const spy = vi.spyOn(client!.auth.currentUser!, "getIdToken");
    await service.refresh();
    now += REFRESH_INTERVAL_MS - 1;
    await service.refresh();
    expect(spy).toHaveBeenCalledTimes(1);
    now += 1;
    await service.refresh();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("entrar de novo limpa o aviso de sessão expirada", async () => {
    const service = await loggedIn("volta");
    const email = client!.auth.currentUser!.email!;
    vi.spyOn(client!.auth.currentUser!, "getIdToken").mockRejectedValue({ code: "auth/user-token-expired" });
    await service.refresh();
    expect(service.lastSignOutReason()).toBe("expired");

    expect(await service.signIn(email, "volta-senha-1")).toEqual({ ok: true });
    expect(service.lastSignOutReason()).toBeNull();
  });

  it("Sair não marca sessão expirada", async () => {
    const service = await loggedIn("sair");
    await service.signOut();
    expect(service.lastSignOutReason()).toBeNull();
  });
});

/** Armazenamento da marca de sessão, como o localStorage do navegador. */
function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe("sessão que some sem Sair", () => {
  let other: EmulatorClient | null = null;
  afterEach(async () => {
    await other?.close();
    other = null;
  });

  it("abrir o jogo depois que o Firebase descartou a sessão salva (conta desativada) marca expirada", async () => {
    const marker = memoryStorage();
    client = await verifiedClient("abre");
    const first = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => "", marker });
    await first.init();

    // Aba nova: o Firebase já não restaurou ninguém (descartou a sessão inválida).
    other = emulatorClient();
    const again = new FirebaseAuthService(other.auth, other.firestore, { continueUrl: () => "", marker });
    await again.init();
    expect(again.status()).toBe("anon");
    expect(again.lastSignOutReason()).toBe("expired");
  });

  it("depois de Sair, abrir de novo não mostra o aviso", async () => {
    const marker = memoryStorage();
    client = await verifiedClient("saiu2");
    const first = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => "", marker });
    await first.init();
    await first.signOut();

    other = emulatorClient();
    const again = new FirebaseAuthService(other.auth, other.firestore, { continueUrl: () => "", marker });
    await again.init();
    expect(again.lastSignOutReason()).toBeNull();
  });

  it("primeira visita, sem sessão antes: sem aviso", async () => {
    other = emulatorClient();
    const service = new FirebaseAuthService(other.auth, other.firestore, { continueUrl: () => "", marker: memoryStorage() });
    await service.init();
    expect(service.lastSignOutReason()).toBeNull();
  });
});

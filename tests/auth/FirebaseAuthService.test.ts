import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyActionCode } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { FirebaseAuthService } from "../../src/auth/FirebaseAuthService";
import { clearAuthAccounts, emulatorClient, oobCodes, type EmulatorClient } from "../helpers/emulator-app";

const CONTINUE_URL = "http://localhost:4200/#/auth/callback";
const PASSWORD = "senha-forte-1";

let client: EmulatorClient;
let service: FirebaseAuthService;

async function newService(): Promise<FirebaseAuthService> {
  client = emulatorClient();
  const s = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => CONTINUE_URL });
  await s.init();
  return s;
}

/** Simula o clique no link do e-mail de verificação. */
async function confirmEmail(email: string): Promise<void> {
  const codes = (await oobCodes(email)).filter((c) => c.requestType === "VERIFY_EMAIL");
  expect(codes.length).toBeGreaterThan(0);
  await applyActionCode(client.auth, codes.at(-1)!.oobCode);
}

beforeEach(async () => {
  await clearAuthAccounts();
  service = await newService();
});

afterEach(async () => {
  await client.close();
});

describe("FirebaseAuthService", () => {
  it("começa sem sessão", () => {
    expect(service.provider).toBe("firebase");
    expect(service.status()).toBe("anon");
    expect(service.user()).toBeNull();
  });

  it("cadastro abre sessão não confirmada, com nome, e envia o e-mail de verificação", async () => {
    const r = await service.signUp("Chico", "chico@cats.test", PASSWORD);
    expect(r).toEqual({ ok: true });
    expect(service.status()).toBe("unverified");
    expect(service.user()).toMatchObject({ email: "chico@cats.test", displayName: "Chico" });
    expect(service.pendingEmail()).toBe("chico@cats.test");

    const codes = await oobCodes("chico@cats.test");
    expect(codes.some((c) => c.requestType === "VERIFY_EMAIL")).toBe(true);
    expect(decodeURIComponent(codes[0].oobLink)).toContain(CONTINUE_URL);
  });

  it("cadastro cria o perfil no Firestore", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    const snap = await getDoc(doc(client.firestore, "users", service.user()!.id));
    expect(snap.data()).toMatchObject({ displayName: "Chico", lastCharacter: null });
    expect(snap.get("createdAt")).toBeTruthy();
  });

  it("e-mail já cadastrado", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    await service.signOut();
    const r = await service.signUp("Outro", "chico@cats.test", PASSWORD);
    expect(r).toMatchObject({ ok: false, code: "user_already_exists" });
  });

  it("senha fraca e e-mail inválido", async () => {
    expect(await service.signUp("Chico", "chico@cats.test", "123")).toMatchObject({ ok: false, code: "weak_password" });
    expect(await service.signUp("Chico", "nao-e-email", PASSWORD)).toMatchObject({ ok: false, code: "email_invalid" });
  });

  it("login com senha errada", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    await service.signOut();
    const r = await service.signIn("chico@cats.test", "errada-123");
    expect(r).toMatchObject({ ok: false, code: "invalid_credentials" });
    expect(service.status()).toBe("anon");
  });

  it("login sem confirmar o e-mail mantém a sessão e avisa que falta confirmar", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    await service.signOut();
    const r = await service.signIn("chico@cats.test", PASSWORD);
    expect(r).toMatchObject({ ok: false, code: "email_not_confirmed" });
    expect(service.status()).toBe("unverified");
  });

  it("depois de confirmar, reload() libera a sessão e avisa os ouvintes", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    const listener = vi.fn();
    service.onChange(listener);

    await confirmEmail("chico@cats.test");
    expect(await service.reload()).toBe("verified");
    expect(service.status()).toBe("verified");
    expect(listener).toHaveBeenCalled();
  });

  it("login com e-mail confirmado", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    await confirmEmail("chico@cats.test");
    await service.signOut();

    expect(await service.signIn("chico@cats.test", PASSWORD)).toEqual({ ok: true });
    expect(service.status()).toBe("verified");
  });

  it("reenviar gera um novo e-mail de verificação", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    const before = (await oobCodes("chico@cats.test")).length;
    expect(await service.resendConfirmation("chico@cats.test")).toEqual({ ok: true });
    expect((await oobCodes("chico@cats.test")).length).toBe(before + 1);
  });

  it("sair encerra a sessão e avisa os ouvintes", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    const listener = vi.fn();
    service.onChange(listener);
    await service.signOut();
    expect(service.status()).toBe("anon");
    expect(service.pendingEmail()).toBeNull();
    expect(listener).toHaveBeenCalled();
  });

  it("init() restaura a sessão que já existe", async () => {
    await service.signUp("Chico", "chico@cats.test", PASSWORD);
    const again = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => CONTINUE_URL });
    await again.init();
    expect(again.user()?.email).toBe("chico@cats.test");
  });
});

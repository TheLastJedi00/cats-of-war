import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyActionCode } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { FirebaseAuthService } from "../../src/auth/FirebaseAuthService";
import { emulatorClient, oobCodes, type EmulatorClient } from "../helpers/emulator-app";
import { uniqueEmail } from "../helpers/test-project";

const CONTINUE_URL = "http://localhost:4200/#/auth/callback";
const PASSWORD = "senha-forte-1";

let seq = 0;
function uniqueUsername(prefix = "Chico"): string {
  seq += 1;
  const tag = `${Date.now().toString(36).slice(-4)}${seq}`;
  return `${prefix}_${tag}`.slice(0, 16);
}

let client: EmulatorClient;
let service: FirebaseAuthService;
/** E-mail e username novos a cada teste (o emulador é compartilhado). */
let EMAIL: string;
let USERNAME: string;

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
  EMAIL = uniqueEmail("chico");
  USERNAME = uniqueUsername("Chico");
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

  it("cadastro abre sessão não confirmada, com username, e envia o e-mail de verificação", async () => {
    const r = await service.signUp(USERNAME, EMAIL, PASSWORD);
    expect(r).toEqual({ ok: true });
    expect(service.status()).toBe("unverified");
    expect(service.user()).toMatchObject({ email: EMAIL, username: USERNAME });
    expect(service.pendingEmail()).toBe(EMAIL);

    const codes = await oobCodes(EMAIL);
    expect(codes.some((c) => c.requestType === "VERIFY_EMAIL")).toBe(true);
    expect(decodeURIComponent(codes[0].oobLink)).toContain(CONTINUE_URL);
  });

  it("cadastro cria o perfil e a reserva de username atomicamente no Firestore", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    const uid = service.user()!.id;
    const userSnap = await getDoc(doc(client.firestore, "users", uid));
    expect(userSnap.data()).toMatchObject({ username: USERNAME, lastCharacter: null });
    expect(userSnap.get("createdAt")).toBeTruthy();

    const reservationSnap = await getDoc(doc(client.firestore, "usernames", USERNAME));
    expect(reservationSnap.data()).toMatchObject({ uid });
    expect(reservationSnap.get("createdAt")).toBeTruthy();
  });

  it("rejeita username inválido sem criar conta", async () => {
    const r = await service.signUp("Gato Um", EMAIL, PASSWORD);
    expect(r).toMatchObject({ ok: false, code: "username_invalid" });
    expect(service.status()).toBe("anon");
  });

  it("rejeita username já em uso sem deixar conta órfã no Auth", async () => {
    expect(await service.signUp(USERNAME, EMAIL, PASSWORD)).toEqual({ ok: true });
    await service.signOut();

    const otherEmail = uniqueEmail("outro");
    const dup = await service.signUp(USERNAME, otherEmail, PASSWORD);
    expect(dup).toMatchObject({ ok: false, code: "username_taken" });
    expect(service.status()).toBe("anon");

    // Se a conta órfã não foi deixada no Auth, o mesmo e-mail consegue cadastrar com outro username.
    const retry = await service.signUp(uniqueUsername("Livre"), otherEmail, PASSWORD);
    expect(retry).toEqual({ ok: true });
  });

  it("case-sensitive: permite usernames que diferem só por maiúsculas/minúsculas", async () => {
    const lower = USERNAME.toLowerCase();
    const upper = USERNAME.toUpperCase();
    expect(lower).not.toBe(upper);

    expect(await service.signUp(lower, EMAIL, PASSWORD)).toEqual({ ok: true });
    await service.signOut();

    const otherEmail = uniqueEmail("upper");
    expect(await service.signUp(upper, otherEmail, PASSWORD)).toEqual({ ok: true });
    expect(service.user()?.username).toBe(upper);
  });

  it("reserva de username é idempotente para o mesmo usuário", async () => {
    expect(await service.signUp(USERNAME, EMAIL, PASSWORD)).toEqual({ ok: true });
    const uid = service.user()!.id;

    // Repetir a reserva do mesmo username pelo mesmo uid conclui sem erro nem duplicação.
    await expect(service.reserveUsername(uid, USERNAME)).resolves.toBeUndefined();
    const snap = await getDoc(doc(client.firestore, "usernames", USERNAME));
    expect(snap.data()?.uid).toBe(uid);
  });

  it("e-mail já cadastrado", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    await service.signOut();
    const r = await service.signUp(uniqueUsername("Outro"), EMAIL, PASSWORD);
    expect(r).toMatchObject({ ok: false, code: "user_already_exists" });
  });

  it("senha fraca e e-mail inválido", async () => {
    expect(await service.signUp(USERNAME, EMAIL, "123")).toMatchObject({ ok: false, code: "weak_password" });
    expect(await service.signUp(uniqueUsername("Inv"), "nao-e-email", PASSWORD)).toMatchObject({
      ok: false,
      code: "email_invalid",
    });
  });

  it("login com senha errada", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    await service.signOut();
    const r = await service.signIn(EMAIL, "errada-123");
    expect(r).toMatchObject({ ok: false, code: "invalid_credentials" });
    expect(service.status()).toBe("anon");
  });

  it("login sem confirmar o e-mail mantém a sessão e avisa que falta confirmar", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    await service.signOut();
    const r = await service.signIn(EMAIL, PASSWORD);
    expect(r).toMatchObject({ ok: false, code: "email_not_confirmed" });
    expect(service.status()).toBe("unverified");
  });

  it("depois de confirmar, reload() libera a sessão e avisa os ouvintes", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    const listener = vi.fn();
    service.onChange(listener);

    await confirmEmail(EMAIL);
    expect(await service.reload()).toBe("verified");
    expect(service.status()).toBe("verified");
    expect(listener).toHaveBeenCalled();
  });

  it("login com e-mail confirmado", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    await confirmEmail(EMAIL);
    await service.signOut();

    expect(await service.signIn(EMAIL, PASSWORD)).toEqual({ ok: true });
    expect(service.status()).toBe("verified");
  });

  it("reenviar gera um novo e-mail de verificação", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    const before = (await oobCodes(EMAIL)).length;
    expect(await service.resendConfirmation(EMAIL)).toEqual({ ok: true });
    expect((await oobCodes(EMAIL)).length).toBe(before + 1);
  });

  it("sair encerra a sessão e avisa os ouvintes", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    const listener = vi.fn();
    service.onChange(listener);
    await service.signOut();
    expect(service.status()).toBe("anon");
    expect(service.pendingEmail()).toBeNull();
    expect(listener).toHaveBeenCalled();
  });

  it("init() restaura a sessão que já existe", async () => {
    await service.signUp(USERNAME, EMAIL, PASSWORD);
    const again = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => CONTINUE_URL });
    await again.init();
    expect(again.user()?.email).toBe(EMAIL);
    expect(again.user()?.username).toBe(USERNAME);
  });
});

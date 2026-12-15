import { afterEach, describe, expect, it, vi } from "vitest";
import { applyActionCode, signInWithEmailAndPassword } from "firebase/auth";
import { FirebaseAuthService } from "../../src/auth/FirebaseAuthService";
import { emulatorClient, oobCodes, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { fakeGoogle, uniqueGoogle, type GoogleIdentity } from "../helpers/fake-google";
import { uniqueEmail } from "../helpers/test-project";

const NEW_PASSWORD = "nova-senha-123";
let clients: EmulatorClient[] = [];

async function serviceOn(client: EmulatorClient, google: GoogleIdentity): Promise<FirebaseAuthService> {
  if (!clients.includes(client)) clients.push(client);
  const service = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => "", google: fakeGoogle(google) });
  await service.init();
  return service;
}

/** Conta de e-mail/senha confirmada; a senha é `${name}-senha-1`. */
async function emailAccount(name: string) {
  const client = await verifiedClient(name);
  const service = await serviceOn(client, uniqueGoogle(name));
  return { client, service, email: client.auth.currentUser!.email!, password: `${name}-senha-1` };
}

/** Conta criada só com o Google. */
async function googleAccount(name: string) {
  const identity = uniqueGoogle(name);
  const client = emulatorClient();
  const service = await serviceOn(client, identity);
  expect(await service.signInWithGoogle()).toEqual({ ok: true });
  return { client, service, identity };
}

/** Tenta entrar com e-mail e senha num cliente novo. */
async function canSignIn(email: string, password: string): Promise<boolean> {
  const client = emulatorClient();
  clients.push(client);
  return signInWithEmailAndPassword(client.auth, email, password).then(
    () => true,
    () => false,
  );
}

/** Link de troca de e-mail: o emulador guarda no e-mail antigo, com o novo em `newEmail`. */
async function changeEmailCode(newEmail: string) {
  const codes = (await oobCodes()) as (Awaited<ReturnType<typeof oobCodes>>[number] & { newEmail?: string })[];
  return codes.find((c) => c.requestType === "VERIFY_AND_CHANGE_EMAIL" && c.newEmail === newEmail);
}

afterEach(async () => {
  await Promise.all(clients.map((c) => c.close()));
  clients = [];
});

describe("Opções → Conta (spec 026)", () => {
  it("providers() mostra as formas de entrar da conta", async () => {
    expect((await emailAccount("prov")).service.providers()).toEqual({ password: true, google: false });
    expect((await googleAccount("provg")).service.providers()).toEqual({ password: false, google: true });
  });

  it("alterar senha com a senha atual certa", async () => {
    const { service, email, password } = await emailAccount("trocasenha");
    const listener = vi.fn();
    service.onChange(listener);

    expect(await service.changePassword(password, NEW_PASSWORD)).toEqual({ ok: true });
    expect(listener).toHaveBeenCalled();
    expect(await canSignIn(email, NEW_PASSWORD)).toBe(true);
    expect(await canSignIn(email, password)).toBe(false);
  });

  it("alterar senha com a senha atual errada", async () => {
    const { service, email, password } = await emailAccount("errasenha");
    expect(await service.changePassword("errada-123", NEW_PASSWORD)).toMatchObject({
      ok: false,
      code: "wrong_password",
      message: "Senha atual incorreta.",
    });
    expect(await canSignIn(email, password)).toBe(true);
  });

  it("senha nova fraca", async () => {
    const { service, password } = await emailAccount("fraca");
    expect(await service.changePassword(password, "123")).toMatchObject({ ok: false, code: "weak_password" });
  });

  it("conta só com Google cria senha e passa a entrar por e-mail", async () => {
    const { service, identity } = await googleAccount("criasenha");
    const listener = vi.fn();
    service.onChange(listener);

    expect(await service.createPassword(NEW_PASSWORD)).toEqual({ ok: true });
    expect(service.providers()).toEqual({ password: true, google: true });
    expect(listener).toHaveBeenCalled();
    expect(await canSignIn(identity.email, NEW_PASSWORD)).toBe(true);
  });

  it("alterar e-mail manda o link para o novo e só troca depois de confirmar", async () => {
    const { service, email, password } = await emailAccount("trocamail");
    const next = uniqueEmail("novo-mail");

    expect(await service.changeEmail(next, password)).toEqual({ ok: true });
    expect(service.user()?.email).toBe(email);
    const code = await changeEmailCode(next);
    expect(code).toBeTruthy();

    await applyActionCode(emulatorClient().auth, code!.oobCode);
    expect(await canSignIn(next, password)).toBe(true);
    expect(await canSignIn(email, password)).toBe(false);
  });

  it("alterar e-mail com a senha errada", async () => {
    const { service } = await emailAccount("mailerrado");
    expect(await service.changeEmail(uniqueEmail("x"), "errada-123")).toMatchObject({ ok: false, code: "wrong_password" });
  });

  it("alterar e-mail inválido não chama o servidor", async () => {
    const { service, password } = await emailAccount("mailinv");
    expect(await service.changeEmail("nao-e-email", password)).toMatchObject({ ok: false, code: "email_invalid" });
  });

  it("conta só com Google altera o e-mail confirmando pelo Google", async () => {
    const { service } = await googleAccount("mailgoogle");
    const next = uniqueEmail("novo-google");
    expect(await service.changeEmail(next)).toEqual({ ok: true });
    expect(await changeEmailCode(next)).toBeTruthy();
  });

  it("sincronizar com o Google mantém o mesmo uid", async () => {
    const { service, client } = await emailAccount("liga");
    const identity = uniqueGoogle("liga-g");
    const linked = await serviceOn(client, identity);
    const listener = vi.fn();
    linked.onChange(listener);

    expect(await linked.linkGoogle()).toEqual({ ok: true });
    expect(linked.providers()).toEqual({ password: true, google: true });
    expect(listener).toHaveBeenCalled();
    const uid = service.user()!.id;

    const other = await serviceOn(emulatorClient(), identity);
    expect(await other.signInWithGoogle()).toEqual({ ok: true });
    expect(other.user()?.id).toBe(uid);
  });

  it("Google já ligado a outro jogador", async () => {
    const { identity } = await googleAccount("dono-google");
    const { client } = await emailAccount("outro");
    const service = await serviceOn(client, identity);
    expect(await service.linkGoogle()).toMatchObject({ ok: false, code: "credential_already_in_use" });
    expect(service.providers().google).toBe(false);
  });

  it("sincronizar de novo não é erro", async () => {
    const { service } = await googleAccount("denovo");
    expect(await service.linkGoogle()).toEqual({ ok: true });
  });
});

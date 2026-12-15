import { afterEach, describe, expect, it, vi } from "vitest";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { FirebaseAuthService, type GoogleAuthFlows } from "../../src/auth/FirebaseAuthService";
import { emulatorClient, verifiedClient, type EmulatorClient } from "../helpers/emulator-app";
import { fakeGoogle, uniqueGoogle, type GoogleIdentity } from "../helpers/fake-google";

let clients: EmulatorClient[] = [];
let seq = 0;

function uniqueUsername(prefix: string): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36).slice(-5)}${seq}`.slice(0, 16);
}

async function serviceWith(google: GoogleAuthFlows, client = emulatorClient()): Promise<{ service: FirebaseAuthService; client: EmulatorClient }> {
  clients.push(client);
  const service = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => "", google });
  await service.init();
  return { service, client };
}

/** Primeiro acesso com Google, já com o username escolhido. */
async function googlePlayer(identity: GoogleIdentity, username: string): Promise<void> {
  const { service } = await serviceWith(fakeGoogle(identity));
  expect(await service.signInWithGoogle()).toEqual({ ok: true });
  expect(await service.completeProfile(username)).toEqual({ ok: true });
  await service.signOut();
}

afterEach(async () => {
  await Promise.all(clients.map((c) => c.close()));
  clients = [];
});

describe("login com Google (spec 026)", () => {
  it("primeiro acesso abre sessão sem username", async () => {
    const id = uniqueGoogle("novo", "Gato Novo");
    const { service } = await serviceWith(fakeGoogle(id));
    const listener = vi.fn();
    service.onChange(listener);

    expect(await service.signInWithGoogle()).toEqual({ ok: true });
    expect(service.status()).toBe("needs_username");
    expect(service.user()).toMatchObject({ email: id.email, username: "", displayName: "Gato Novo" });
    expect(service.pendingEmail()).toBeNull();
    expect(listener).toHaveBeenCalled();
  });

  it("completeProfile reserva o username, cria o perfil e libera o jogo", async () => {
    const { service, client } = await serviceWith(fakeGoogle(uniqueGoogle("perfil", "Gato Perfil")));
    await service.signInWithGoogle();
    const listener = vi.fn();
    service.onChange(listener);
    const username = uniqueUsername("Perfil");

    expect(await service.completeProfile(username)).toEqual({ ok: true });
    expect(service.status()).toBe("verified");
    expect(service.user()?.username).toBe(username);
    expect(client.auth.currentUser?.displayName).toBe(username);
    expect(listener).toHaveBeenCalled();

    const uid = service.user()!.id;
    expect((await getDoc(doc(client.firestore, "users", uid))).data()).toMatchObject({ username, lastCharacter: null });
    expect((await getDoc(doc(client.firestore, "usernames", username))).data()).toMatchObject({ uid });
  });

  it("username já em uso: erro e continua sem username", async () => {
    const taken = uniqueUsername("Ocupado");
    await googlePlayer(uniqueGoogle("dono"), taken);

    const { service } = await serviceWith(fakeGoogle(uniqueGoogle("atrasado")));
    await service.signInWithGoogle();
    expect(await service.completeProfile(taken)).toMatchObject({ ok: false, code: "username_taken" });
    expect(service.status()).toBe("needs_username");
  });

  it("username inválido não chega no Firestore", async () => {
    const { service } = await serviceWith(fakeGoogle(uniqueGoogle("invalido")));
    await service.signInWithGoogle();
    expect(await service.completeProfile("Gato Um")).toMatchObject({ ok: false, code: "username_invalid" });
    expect(service.status()).toBe("needs_username");
  });

  it("login recorrente vai direto, com o username do perfil", async () => {
    const id = uniqueGoogle("volta", "Nome Do Google");
    const username = uniqueUsername("Volta");
    await googlePlayer(id, username);

    const { service } = await serviceWith(fakeGoogle(id));
    expect(await service.signInWithGoogle()).toEqual({ ok: true });
    expect(service.status()).toBe("verified");
    expect(service.user()?.username).toBe(username);
  });

  it("sessão restaurada sem username volta para a escolha (spec 017)", async () => {
    const google = fakeGoogle(uniqueGoogle("fechou"));
    const { service, client } = await serviceWith(google);
    await service.signInWithGoogle();

    const again = new FirebaseAuthService(client.auth, client.firestore, { continueUrl: () => "", google });
    await again.init();
    expect(again.status()).toBe("needs_username");
  });

  it("conta de e-mail confirmada sem perfil também escolhe o username", async () => {
    const client = await verifiedClient("semperfil");
    const { service } = await serviceWith(fakeGoogle(uniqueGoogle("x")), client);
    expect(service.status()).toBe("needs_username");
    expect(await service.completeProfile(uniqueUsername("SemPerfil"))).toEqual({ ok: true });
    expect(service.status()).toBe("verified");
  });

  it("conta de e-mail com perfil continua verified", async () => {
    const client = await verifiedClient("comperfil");
    const { service } = await serviceWith(fakeGoogle(uniqueGoogle("x")), client);
    await service.reserveUsername(client.uid, uniqueUsername("ComPerfil"));
    const email = client.auth.currentUser!.email!;
    await service.signOut();

    await signInWithEmailAndPassword(client.auth, email, "comperfil-senha-1");
    await vi.waitFor(() => expect(service.status()).toBe("verified"));
  });

  it("popup fechado vira popup_closed sem abrir sessão", async () => {
    const closed: GoogleAuthFlows = {
      ...fakeGoogle(uniqueGoogle("fecha")),
      signIn: () => Promise.reject({ code: "auth/popup-closed-by-user" }),
    };
    const { service } = await serviceWith(closed);
    expect(await service.signInWithGoogle()).toMatchObject({ ok: false, code: "popup_closed" });
    expect(service.status()).toBe("anon");
  });

  it("sair esquece o perfil da sessão", async () => {
    const id = uniqueGoogle("sai");
    await googlePlayer(id, uniqueUsername("Sai"));
    const { service } = await serviceWith(fakeGoogle(id));
    await service.signInWithGoogle();
    await service.signOut();
    expect(service.status()).toBe("anon");
    expect(service.user()).toBeNull();
  });
});

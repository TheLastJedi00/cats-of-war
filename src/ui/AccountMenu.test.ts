import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthProviders, AuthResult } from "../auth/AuthService";
import { authError } from "../auth/errors";

const played: string[] = [];
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (played.push(id), null),
}));
const { AccountMenu } = await import("./AccountMenu");

const OK: AuthResult = { ok: true };

function fakeAuth(p: AuthProviders) {
  const listeners = new Set<() => void>();
  const providers = { ...p };
  const emit = () => listeners.forEach((cb) => cb());
  return {
    providersState: providers,
    emit,
    user: () => ({ id: "u1", email: "gato@cats.test", username: "Gato" }),
    providers: () => ({ ...providers }),
    onChange: (cb: () => void) => (listeners.add(cb), () => listeners.delete(cb)),
    changePassword: vi.fn(async (): Promise<AuthResult> => OK),
    createPassword: vi.fn(async (): Promise<AuthResult> => {
      providers.password = true;
      emit();
      return OK;
    }),
    changeEmail: vi.fn(async (): Promise<AuthResult> => OK),
    linkGoogle: vi.fn(async (): Promise<AuthResult> => {
      providers.google = true;
      emit();
      return OK;
    }),
  };
}

function setup(p: AuthProviders = { password: true, google: false }) {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const auth = fakeAuth(p);
  const onClose = vi.fn();
  const menu = AccountMenu({ auth, onClose });
  return { auth, menu, onClose, opener };
}

const panels = () => [...document.querySelectorAll<HTMLElement>(".overlay__panel")];
const top = () => panels().at(-1)!;
const account = () => panels().find((p) => p.getAttribute("aria-label") === "Conta");
const items = () => [...account()!.querySelectorAll<HTMLButtonElement>(".play-pick__item")];
const titles = () => items().map((b) => b.querySelector("b")!.textContent);
const byTitle = (t: string) => items().find((b) => b.querySelector("b")!.textContent === t)!;
const field = (label: string) =>
  [...top().querySelectorAll<HTMLElement>(".field")].find((f) => f.querySelector("label")?.textContent === label)!.querySelector("input")!;
const type = (label: string, value: string) => (field(label).value = value);
const submit = () => top().querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  played.length = 0;
  document.body.innerHTML = "";
});

describe("AccountMenu (spec 026)", () => {
  it("conta com senha: e-mail atual, Alterar senha, Alterar e-mail e Sincronizar com o Google", () => {
    setup();
    expect(account()!.querySelector("h2")!.textContent).toBe("Conta");
    expect(account()!.textContent).toContain("gato@cats.test");
    expect(titles()).toEqual(["Alterar senha", "Alterar e-mail", "Sincronizar com o Google"]);
    expect(byTitle("Sincronizar com o Google").disabled).toBe(false);
  });

  it("conta só com Google: Criar senha e Google sincronizado desabilitado", () => {
    setup({ password: false, google: true });
    expect(titles()).toEqual(["Criar senha", "Alterar e-mail", "Google: sincronizado"]);
    expect(byTitle("Google: sincronizado").disabled).toBe(true);
  });

  it("Alterar senha valida, chama o serviço e volta com a mensagem", async () => {
    const { auth } = setup();
    byTitle("Alterar senha").click();
    expect(top().getAttribute("aria-label")).toBe("Alterar senha");

    type("Senha atual", "antiga-123");
    type("Nova senha", "nova-senha-1");
    type("Repita a nova senha", "outra-coisa");
    submit();
    await tick();
    expect(auth.changePassword).not.toHaveBeenCalled();
    expect(top().textContent).toContain("As senhas não são iguais.");

    type("Repita a nova senha", "nova-senha-1");
    submit();
    await tick();
    expect(auth.changePassword).toHaveBeenCalledWith("antiga-123", "nova-senha-1");
    expect(top()).toBe(account());
    expect(account()!.textContent).toContain("Senha alterada.");
  });

  it("senha atual errada fica no campo", async () => {
    const { auth } = setup();
    auth.changePassword.mockResolvedValueOnce(authError({ code: "wrong_password" }));
    byTitle("Alterar senha").click();
    type("Senha atual", "errada");
    type("Nova senha", "nova-senha-1");
    type("Repita a nova senha", "nova-senha-1");
    submit();
    await tick();
    expect(top().getAttribute("aria-label")).toBe("Alterar senha");
    expect(document.activeElement).toBe(field("Senha atual"));
    expect(top().textContent).toContain("Senha atual incorreta.");
  });

  it("Criar senha vira Alterar senha depois de concluir", async () => {
    const { auth } = setup({ password: false, google: true });
    byTitle("Criar senha").click();
    expect(top().textContent).toContain("janela do Google");
    type("Nova senha", "nova-senha-1");
    type("Repita a nova senha", "nova-senha-1");
    submit();
    await tick();
    expect(auth.createPassword).toHaveBeenCalledWith("nova-senha-1");
    expect(titles()[0]).toBe("Alterar senha");
    expect(account()!.textContent).toContain("Senha criada.");
  });

  it("Alterar e-mail pede a senha atual e avisa do link", async () => {
    const { auth } = setup();
    byTitle("Alterar e-mail").click();
    type("Novo e-mail", "gato@cats.test");
    type("Senha atual", "senha-1234");
    submit();
    await tick();
    expect(top().textContent).toContain("Esse já é o seu e-mail.");

    type("Novo e-mail", "novo@cats.test");
    submit();
    await tick();
    expect(auth.changeEmail).toHaveBeenCalledWith("novo@cats.test", "senha-1234");
    expect(account()!.textContent).toContain("Enviamos um link para novo@cats.test.");
  });

  it("Alterar e-mail sem senha confirma pelo Google", async () => {
    const { auth } = setup({ password: false, google: true });
    byTitle("Alterar e-mail").click();
    expect(top().querySelectorAll("input")).toHaveLength(1);
    type("Novo e-mail", "novo@cats.test");
    submit();
    await tick();
    expect(auth.changeEmail).toHaveBeenCalledWith("novo@cats.test", undefined);
  });

  it("e-mail já em uso fica no campo", async () => {
    const { auth } = setup();
    auth.changeEmail.mockResolvedValueOnce(authError({ code: "auth/email-already-in-use" }));
    byTitle("Alterar e-mail").click();
    type("Novo e-mail", "outro@cats.test");
    type("Senha atual", "senha-1234");
    submit();
    await tick();
    expect(document.activeElement).toBe(field("Novo e-mail"));
  });

  it("Sincronizar com o Google vira sincronizado", async () => {
    const { auth } = setup();
    byTitle("Sincronizar com o Google").click();
    await tick();
    expect(auth.linkGoogle).toHaveBeenCalledTimes(1);
    expect(titles()[2]).toBe("Google: sincronizado");
    expect(account()!.textContent).toContain("Google sincronizado.");
  });

  it("fechar a janela do Google não mostra erro; outro erro aparece", async () => {
    const { auth } = setup();
    auth.linkGoogle.mockResolvedValueOnce(authError({ code: "auth/popup-closed-by-user" }));
    byTitle("Sincronizar com o Google").click();
    await tick();
    expect(account()!.querySelector(".alert")).toBeNull();
    expect(byTitle("Sincronizar com o Google").disabled).toBe(false);

    auth.linkGoogle.mockResolvedValueOnce(authError({ code: "auth/credential-already-in-use" }));
    byTitle("Sincronizar com o Google").click();
    await tick();
    expect(account()!.textContent).toContain("Essa conta Google já está ligada a outro jogador.");
  });

  it("Esc fecha só o formulário de cima; depois fecha a Conta e devolve o foco", () => {
    const { onClose, opener } = setup();
    byTitle("Alterar senha").click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(top()).toBe(account());
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(account()).toBeUndefined();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(opener);
    expect(played).toEqual(["ui_back", "ui_back"]);
  });

  it("close() por fora fecha formulários abertos e para de ouvir a conta", () => {
    const { menu, auth } = setup();
    byTitle("Alterar senha").click();
    menu.close();
    expect(panels()).toHaveLength(0);
    expect(() => auth.emit()).not.toThrow();
  });
});

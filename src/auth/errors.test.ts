import { describe, expect, it } from "vitest";
import { authError } from "./errors";

describe("authError", () => {
  it("traduz os códigos do Firebase", () => {
    for (const code of ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"]) {
      expect(authError({ code })).toMatchObject({ code: "invalid_credentials", message: "E-mail ou senha incorretos." });
    }
    expect(authError({ code: "auth/email-already-in-use" }).code).toBe("user_already_exists");
    expect(authError({ code: "auth/invalid-email" }).code).toBe("email_invalid");
    expect(authError({ code: "auth/weak-password" }).code).toBe("weak_password");
    expect(authError({ code: "auth/too-many-requests" }).code).toBe("rate_limited");
    expect(authError({ code: "auth/network-request-failed" }).code).toBe("network");
    expect(authError({ code: "email_not_confirmed" }).code).toBe("email_not_confirmed");
    expect(authError({ code: "username_taken" })).toMatchObject({
      code: "username_taken",
      message: "Esse username já está em uso.",
    });
    expect(authError({ code: "username_invalid" }).code).toBe("username_invalid");
  });

  it("traduz os erros do Google e da conta (spec 026)", () => {
    expect(authError({ code: "auth/popup-closed-by-user" })).toMatchObject({
      code: "popup_closed",
      message: "Login com Google cancelado.",
    });
    expect(authError({ code: "auth/cancelled-popup-request" }).code).toBe("popup_closed");
    expect(authError({ code: "auth/popup-blocked" }).message).toMatch(/bloqueou a janela do Google/);
    expect(authError({ code: "auth/account-exists-with-different-credential" })).toMatchObject({
      code: "account_exists_different_credential",
      message: "Já existe uma conta com esse e-mail usando outro método. Entre com e-mail e senha.",
    });
    expect(authError({ code: "auth/credential-already-in-use" })).toMatchObject({
      code: "credential_already_in_use",
      message: "Essa conta Google já está ligada a outro jogador.",
    });
    expect(authError({ code: "auth/requires-recent-login" }).code).toBe("requires_recent_login");
    expect(authError({ code: "wrong_password" })).toMatchObject({ code: "wrong_password", message: "Senha atual incorreta." });
  });

  it("reconhece erro de rede", () => {
    expect(authError({ message: "Failed to fetch" }).code).toBe("network");
  });

  it("cai em unknown com mensagem em português", () => {
    const e = authError({ message: "boom" });
    expect(e.code).toBe("unknown");
    expect(e.message).toMatch(/Tente de novo/);
  });
});

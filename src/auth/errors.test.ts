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

  it("reconhece erro de rede", () => {
    expect(authError({ message: "Failed to fetch" }).code).toBe("network");
  });

  it("cai em unknown com mensagem em português", () => {
    const e = authError({ message: "boom" });
    expect(e.code).toBe("unknown");
    expect(e.message).toMatch(/Tente de novo/);
  });
});

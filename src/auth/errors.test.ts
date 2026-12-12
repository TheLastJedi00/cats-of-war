import { describe, expect, it } from "vitest";
import { authError } from "./errors";

describe("authError", () => {
  it("traduz os códigos do Supabase", () => {
    expect(authError({ code: "invalid_credentials" })).toMatchObject({ code: "invalid_credentials", message: "E-mail ou senha incorretos." });
    expect(authError({ code: "email_not_confirmed" }).code).toBe("email_not_confirmed");
    expect(authError({ code: "user_already_exists" }).code).toBe("user_already_exists");
    expect(authError({ code: "email_exists" }).code).toBe("user_already_exists");
    expect(authError({ code: "weak_password" }).code).toBe("weak_password");
    expect(authError({ code: "over_email_send_rate_limit" }).code).toBe("email_rate_limited");
    expect(authError({ code: "over_request_rate_limit" }).code).toBe("rate_limited");
  });

  it("traduz e-mail inválido ou não autorizado pelo servidor de e-mail", () => {
    expect(authError({ code: "email_address_invalid" }).code).toBe("email_invalid");
    expect(authError({ code: "email_address_not_authorized" }).code).toBe("email_not_authorized");
    expect(authError({ code: "email_address_not_authorized" }).message).toMatch(/SMTP/);
  });

  it("separa o limite de e-mails (por hora) do limite de tentativas", () => {
    expect(authError({ code: "over_email_send_rate_limit" }).message).toMatch(/hora/);
    expect(authError({ code: "over_request_rate_limit" }).message).toMatch(/minuto/);
    expect(authError({ status: 429, message: "email rate limit exceeded" }).code).toBe("email_rate_limited");
  });

  it("reconhece erro de rede", () => {
    expect(authError({ name: "AuthRetryableFetchError", message: "Failed to fetch" }).code).toBe("network");
  });

  it("cai em unknown com mensagem em português", () => {
    const e = authError({ message: "boom" });
    expect(e.code).toBe("unknown");
    expect(e.message).toMatch(/Tente de novo/);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { OfflineAuthService } from "./OfflineAuthService";

describe("OfflineAuthService (modo dev sem Supabase)", () => {
  let auth: OfflineAuthService;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    auth = new OfflineAuthService();
    await auth.init();
  });

  it("começa sem sessão", () => {
    expect(auth.status()).toBe("anon");
    expect(auth.user()).toBeNull();
  });

  it("cadastro deixa o e-mail pendente de confirmação", async () => {
    const r = await auth.signUp("Leno", "gato@exemplo.com", "miau1234");
    expect(r.ok).toBe(true);
    expect(auth.status()).toBe("unverified");
    expect(auth.pendingEmail()).toBe("gato@exemplo.com");
  });

  it("não deixa entrar antes de confirmar", async () => {
    await auth.signUp("Leno", "gato@exemplo.com", "miau1234");
    await auth.signOut();
    const r = await auth.signIn("gato@exemplo.com", "miau1234");
    expect(r).toMatchObject({ ok: false, code: "email_not_confirmed" });
    expect(auth.status()).toBe("unverified");
  });

  it("depois de confirmar, entra e guarda o nome", async () => {
    await auth.signUp("Leno", "gato@exemplo.com", "miau1234");
    auth.confirm("gato@exemplo.com");
    const r = await auth.signIn("gato@exemplo.com", "miau1234");
    expect(r.ok).toBe(true);
    expect(auth.status()).toBe("verified");
    expect(auth.user()?.displayName).toBe("Leno");
  });

  it("recusa senha errada e e-mail repetido", async () => {
    await auth.signUp("Leno", "gato@exemplo.com", "miau1234");
    auth.confirm("gato@exemplo.com");
    expect(await auth.signIn("gato@exemplo.com", "errada00")).toMatchObject({ code: "invalid_credentials" });
    expect(await auth.signUp("Outro", "gato@exemplo.com", "miau1234")).toMatchObject({ code: "user_already_exists" });
  });

  it("restaura a sessão num novo carregamento e sai", async () => {
    await auth.signUp("Leno", "gato@exemplo.com", "miau1234");
    auth.confirm("gato@exemplo.com");
    await auth.signIn("gato@exemplo.com", "miau1234");
    const again = new OfflineAuthService();
    await again.init();
    expect(again.status()).toBe("verified");
    await again.signOut();
    expect(again.status()).toBe("anon");
  });

  it("avisa quem está ouvindo as mudanças", async () => {
    let calls = 0;
    const off = auth.onChange(() => calls++);
    await auth.signUp("Leno", "gato@exemplo.com", "miau1234");
    off();
    await auth.signOut();
    expect(calls).toBe(1);
  });
});

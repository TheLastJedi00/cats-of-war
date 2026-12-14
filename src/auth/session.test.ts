import { describe, expect, it } from "vitest";
import { REFRESH_INTERVAL_MS, isSessionError } from "./session";

describe("isSessionError", () => {
  it("sessão que acabou de verdade: token vencido/revogado, conta desativada ou apagada", () => {
    for (const code of ["auth/user-token-expired", "auth/user-disabled", "auth/user-not-found", "auth/invalid-user-token"]) {
      expect(isSessionError({ code })).toBe(true);
    }
  });

  it("falta de rede e erros desconhecidos não derrubam a sessão", () => {
    expect(isSessionError({ code: "auth/network-request-failed" })).toBe(false);
    expect(isSessionError({ code: "auth/too-many-requests" })).toBe(false);
    expect(isSessionError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isSessionError(null)).toBe(false);
  });

  it("confere a sessão no máximo a cada 5 min", () => {
    expect(REFRESH_INTERVAL_MS).toBe(5 * 60_000);
  });
});

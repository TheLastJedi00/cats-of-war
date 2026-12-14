import { describe, expect, it } from "vitest";
import { authGuard, homeFor } from "./guard";

describe("homeFor", () => {
  it("cada estado tem a sua tela inicial", () => {
    expect(homeFor("verified")).toBe("/menu");
    expect(homeFor("unverified")).toBe("/verify");
    expect(homeFor("anon")).toBe("/login");
  });
});

describe("authGuard", () => {
  it("sem sessão: libera login, verify e callback; o resto vai para o login", () => {
    expect(authGuard("/login", "anon")).toBeNull();
    expect(authGuard("/auth/callback", "anon")).toBeNull();
    expect(authGuard("/menu", "anon")).toBe("/login");
    expect(authGuard("/lobby", "anon")).toBe("/login");
  });

  it("sem sessão e sem e-mail pendente, verify volta para o login", () => {
    expect(authGuard("/verify", "anon")).toBe("/login");
  });

  it("e-mail não confirmado: só verify e callback", () => {
    expect(authGuard("/verify", "unverified")).toBeNull();
    expect(authGuard("/auth/callback", "unverified")).toBeNull();
    expect(authGuard("/menu", "unverified")).toBe("/verify");
    expect(authGuard("/login", "unverified")).toBeNull();
  });

  it("sessão do Firebase sem e-mail confirmado não entra no jogo", () => {
    for (const path of ["/menu", "/play", "/lobby", "/match"]) {
      expect(authGuard(path, "unverified")).toBe("/verify");
    }
  });

  it("partida pronta exige sessão confirmada", () => {
    expect(authGuard("/match", "anon")).toBe("/login");
    expect(authGuard("/match", "verified")).toBeNull();
  });

  it("sessão confirmada: login e verify levam ao menu", () => {
    expect(authGuard("/login", "verified")).toBe("/menu");
    expect(authGuard("/verify", "verified")).toBe("/menu");
    expect(authGuard("/menu", "verified")).toBeNull();
    expect(authGuard("/play", "verified")).toBeNull();
    expect(authGuard("/lobby", "verified")).toBeNull();
    expect(authGuard("/auth/callback", "verified")).toBeNull();
  });

  it("rotas públicas de dev ficam liberadas em qualquer estado", () => {
    expect(authGuard("/ui", "anon")).toBeNull();
  });
});

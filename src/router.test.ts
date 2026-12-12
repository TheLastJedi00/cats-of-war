import { describe, expect, it } from "vitest";
import { buildHash, parseHash } from "./router";

describe("parseHash", () => {
  it("lê o path e os parâmetros", () => {
    const r = parseHash("#/play?mode=multi");
    expect(r.path).toBe("/play");
    expect(r.params.get("mode")).toBe("multi");
  });

  it("normaliza hash vazio e barras extras", () => {
    expect(parseHash("").path).toBe("/");
    expect(parseHash("#").path).toBe("/");
    expect(parseHash("#//menu/").path).toBe("/menu");
  });

  it("aceita parâmetros do callback do Supabase", () => {
    const r = parseHash("#/auth/callback?code=abc");
    expect(r.path).toBe("/auth/callback");
    expect(r.params.get("code")).toBe("abc");
  });
});

describe("buildHash", () => {
  it("monta o hash com e sem parâmetros", () => {
    expect(buildHash("/menu")).toBe("#/menu");
    expect(buildHash("/lobby", { mode: "solo" })).toBe("#/lobby?mode=solo");
  });

  it("faz o caminho de ida e volta", () => {
    const r = parseHash(buildHash("/play", { mode: "multi" }));
    expect(r.path).toBe("/play");
    expect(r.params.get("mode")).toBe("multi");
  });
});

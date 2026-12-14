import { describe, expect, it } from "vitest";
import { buildHash, parseHash, Router } from "./router";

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

  it("lê parâmetros da query do hash", () => {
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

describe("Router", () => {
  function mount(fallback: string | (() => string), guard: (p: string) => string | null = () => null) {
    const root = document.createElement("div");
    const seen: string[] = [];
    const screen = (name: string) => () => void seen.push(name);
    const router = new Router(root, { "/menu": screen("menu"), "/login": screen("login"), "/dex": screen("dex") }, fallback, guard);
    return { router, seen };
  }

  it("endereço inicial vai direto à tela do fallback, sem passar por outra", async () => {
    location.hash = "";
    const { router } = mount(() => "/menu");
    await router.render();
    expect(location.hash).toBe("#/menu");
  });

  it("rota desconhecida usa o fallback do momento", async () => {
    location.hash = "#/nada";
    let home = "/login";
    const { router } = mount(() => home);
    await router.render();
    expect(location.hash).toBe("#/login");

    home = "/menu";
    location.hash = "#/outra";
    await router.render();
    expect(location.hash).toBe("#/menu");
  });

  it("rota conhecida liberada pela guarda abre direto", async () => {
    location.hash = "#/dex";
    const { router, seen } = mount(() => "/menu");
    await router.render();
    expect(seen).toEqual(["dex"]);
    expect(location.hash).toBe("#/dex");
  });

  it("aceita fallback fixo", async () => {
    location.hash = "#/nada";
    const { router } = mount("/login");
    await router.render();
    expect(location.hash).toBe("#/login");
  });
});

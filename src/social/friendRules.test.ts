import { describe, expect, it } from "vitest";
import { FRIENDS_LIMIT, REQUESTS_LIMIT, decideSend, friendMessage, sortFriends, type SendContext } from "./friendRules";

// Spec 022: casos de "Enviar pedido" na tela Amigos.
const ctx = (extra: Partial<SendContext> = {}): SendContext => ({
  nickname: "gato2",
  me: { uid: "u1", username: "gato1" },
  target: "u2",
  friends: [],
  outgoing: [],
  incoming: [],
  ...extra,
});

describe("decideSend", () => {
  it("nickname inválido (validação do username)", () => {
    expect(decideSend(ctx({ nickname: "ab" }))).toEqual({ error: "invalid", detail: "O nickname precisa ter de 3 a 16 caracteres." });
    expect(decideSend(ctx({ nickname: "gato 2" }))).toMatchObject({ error: "invalid" });
  });

  it("ninguém com esse nickname", () => {
    expect(decideSend(ctx({ target: null }))).toEqual({ error: "not_found" });
  });

  it("o próprio nickname", () => {
    expect(decideSend(ctx({ nickname: "gato1", target: "u1" }))).toEqual({ error: "self" });
  });

  it("já é amigo", () => {
    expect(decideSend(ctx({ friends: ["u2"] }))).toEqual({ error: "already_friends" });
  });

  it("pedido já enviado", () => {
    expect(decideSend(ctx({ outgoing: ["u2"] }))).toEqual({ error: "already_sent" });
  });

  it("ele já mandou pedido: aceita direto", () => {
    expect(decideSend(ctx({ incoming: ["u2"] }))).toEqual({ action: "accept" });
  });

  it("ok: envia", () => {
    expect(decideSend(ctx())).toEqual({ action: "send" });
  });

  it("limites: 50 amigos e 20 pedidos enviados pendentes", () => {
    expect(FRIENDS_LIMIT).toBe(50);
    expect(REQUESTS_LIMIT).toBe(20);
    const many = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`);
    expect(decideSend(ctx({ friends: many(50) }))).toEqual({ error: "friends_limit" });
    expect(decideSend(ctx({ outgoing: many(20) }))).toEqual({ error: "requests_limit" });
    expect(decideSend(ctx({ friends: many(49), outgoing: many(19) }))).toEqual({ action: "send" });
    // Aceitar também respeita o limite de amigos.
    expect(decideSend(ctx({ friends: many(50), incoming: ["u2"] }))).toEqual({ error: "friends_limit" });
  });
});

describe("friendMessage", () => {
  it("cada caso em PT-BR", () => {
    expect(friendMessage("not_found")).toBe("Ninguém com esse nickname.");
    expect(friendMessage("self")).toBe("Esse é você.");
    expect(friendMessage("already_friends")).toBe("Vocês já são amigos.");
    expect(friendMessage("already_sent")).toBe("Pedido já enviado.");
    expect(friendMessage("friends_limit")).toMatch(/50 amigos/);
    expect(friendMessage("requests_limit")).toMatch(/20 pedidos/);
    expect(friendMessage("network")).toMatch(/conexão/);
  });
});

describe("sortFriends", () => {
  it("online primeiro (online, sala, partida), depois offline; por nickname", () => {
    const list = [
      { uid: "a", username: "zeca", state: "offline" as const },
      { uid: "b", username: "Ana", state: "match" as const },
      { uid: "c", username: "bia", state: "online" as const },
      { uid: "d", username: "Caio", state: "offline" as const },
      { uid: "e", username: "duda", state: "room" as const },
    ];
    expect(sortFriends(list).map((f) => f.username)).toEqual(["Ana", "bia", "duda", "Caio", "zeca"]);
  });
});

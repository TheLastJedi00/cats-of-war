import { describe, expect, it } from "vitest";
import type { RoomSummary } from "./MatchService";
import type { RoomMember, RoomPlayer } from "./RoomChannel";
import { countdownLabel, leaderUid, nextRoomAction, pickingLabel } from "./roomRules";

/** Sem `seats`, as vagas são as de quem tem gato. */
const room = (extra: Partial<RoomSummary> = {}): RoomSummary => {
  const r = { id: "r1", code: "KTZQ", visibility: "public", status: "open", createdAt: 1, slots: { chico: "a", nezuko: "b", neskau: "c" }, ...extra } as RoomSummary;
  return { ...r, seats: extra.seats ?? Object.values(r.slots) as string[] };
};
const player = (uid: string, character: RoomPlayer["character"], ready = true): RoomPlayer => ({ uid, username: uid, character, ready, joinedAt: 1 });
const all = (ready = true) => [player("a", "chico", ready), player("b", "nezuko", ready), player("c", "neskau", ready)];

describe("leaderUid", () => {
  it("é o menor uid entre as vagas ocupadas", () => {
    expect(leaderUid(room({ slots: { chico: "m", nezuko: "b", neskau: "z" } }))).toBe("b");
    expect(leaderUid(room({ slots: {} }))).toBeNull();
  });
});

describe("nextRoomAction", () => {
  it("2/3 ou 3/3 prontos: o líder começa a contagem", () => {
    expect(nextRoomAction(room(), all(), "a", 0)).toBe("start");
    expect(nextRoomAction(room(), all(), "b", 0)).toBeNull();
    expect(nextRoomAction(room({ slots: { chico: "a", nezuko: "b" } }), all().slice(0, 2), "a", 0)).toBe("start");
    expect(nextRoomAction(room({ slots: { chico: "a", nezuko: "b" } }), all().slice(0, 2), "b", 0)).toBeNull();
  });

  it("não começa com apenas 1 jogador ou com alguém esperando", () => {
    const ps = all();
    ps[2].ready = false;
    expect(nextRoomAction(room(), ps, "a", 0)).toBeNull();
    expect(nextRoomAction(room({ slots: { chico: "a" } }), [player("a", "chico", true)], "a", 0)).toBeNull();
    expect(
      nextRoomAction(room({ slots: { chico: "a", nezuko: "b" } }), [player("a", "chico", true), player("b", "nezuko", false)], "a", 0),
    ).toBeNull();
  });

  it("contagem com menos de 2 ou alguém sem Pronto: o líder cancela", () => {
    const startingOne = room({ status: "starting", startsAt: 5000, slots: { chico: "a" } });
    expect(nextRoomAction(startingOne, [player("a", "chico", true)], "a", 0)).toBe("cancel");
    const ps = all();
    ps[1].ready = false;
    expect(nextRoomAction(room({ status: "starting", startsAt: 5000 }), ps, "a", 0)).toBe("cancel");
  });

  it("contagem com 2/3 prontos continua até o startsAt", () => {
    const startingTwo = room({ status: "starting", startsAt: 5000, slots: { chico: "a", nezuko: "b" } });
    expect(nextRoomAction(startingTwo, all().slice(0, 2), "a", 4999)).toBeNull();
    expect(nextRoomAction(startingTwo, all().slice(0, 2), "a", 5000)).toBe("markStarted");
  });

  it("depois do startsAt, o líder marca a partida como começada", () => {
    const starting = room({ status: "starting", startsAt: 5000 });
    expect(nextRoomAction(starting, all(), "a", 4999)).toBeNull();
    expect(nextRoomAction(starting, all(), "a", 5000)).toBe("markStarted");
    expect(nextRoomAction(starting, all(), "c", 6000)).toBeNull();
  });

  it("partida começada: todos vão para a tela de partida", () => {
    expect(nextRoomAction(room({ status: "started" }), all(), "c", 0)).toBe("goToMatch");
  });
});

describe("countdownLabel", () => {
  it("mostra 3, 2, 1 e depois 'Já!'", () => {
    expect(countdownLabel(3000, 0)).toBe("3");
    expect(countdownLabel(3000, 1)).toBe("3");
    expect(countdownLabel(3000, 1001)).toBe("2");
    expect(countdownLabel(3000, 2500)).toBe("1");
    expect(countdownLabel(3000, 3000)).toBe("Já!");
  });
});

// Spec 022: quem está na sala ainda escolhendo o gato (vaga sem gato).
describe("com alguém escolhendo o gato", () => {
  const picking = (extra: Partial<RoomSummary> = {}) => room({ slots: { chico: "a", nezuko: "b" }, seats: ["a", "b", "c"], ...extra });

  it("não começa a contagem", () => {
    expect(nextRoomAction(picking(), all().slice(0, 2), "a", 0)).toBeNull();
  });

  it("contagem já começada é cancelada", () => {
    expect(nextRoomAction(picking({ status: "starting", startsAt: 5000 }), all().slice(0, 2), "a", 0)).toBe("cancel");
  });

  it("dois escolhendo não contam como 2 jogadores", () => {
    expect(nextRoomAction(room({ slots: {}, seats: ["a", "b"] }), [], "a", 0)).toBeNull();
  });

  it("o líder é o menor uid entre quem já tem gato", () => {
    expect(leaderUid(room({ slots: { nezuko: "m" }, seats: ["b", "m"] }))).toBe("m");
  });
});

describe("pickingLabel", () => {
  const member = (uid: string, character: RoomMember["character"]): RoomMember => ({ uid, username: uid, character, ready: false, joinedAt: 1 });

  it("ninguém escolhendo: null", () => {
    expect(pickingLabel([member("a", "chico"), member("b", "nezuko")])).toBeNull();
  });

  it("um escolhendo: diz quem", () => {
    expect(pickingLabel([member("a", "chico"), member("gato3", null)])).toBe("Esperando gato3 escolher");
  });

  it("dois escolhendo: diz quantos", () => {
    expect(pickingLabel([member("a", "chico"), member("b", null), member("c", null)])).toBe("Esperando 2 jogadores escolherem");
  });
});

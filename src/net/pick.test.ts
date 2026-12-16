import { describe, expect, it } from "vitest";
import { PICK_SECONDS, autoPick, initialHighlight, pickSecondsLeft, stepHighlight } from "./pick";

// Spec 022: seleção ao vivo. `taken` = gatos travados por outros jogadores.
describe("initialHighlight", () => {
  it("o último gato usado, se estiver livre", () => {
    expect(initialHighlight("nezuko", [])).toBe("nezuko");
    expect(initialHighlight("nezuko", ["chico"])).toBe("nezuko");
  });

  it("o primeiro livre se o último estiver travado ou não houver", () => {
    expect(initialHighlight("chico", ["chico"])).toBe("nezuko");
    expect(initialHighlight("chico", ["chico", "nezuko"])).toBe("neskau");
    expect(initialHighlight(null, ["chico"])).toBe("nezuko");
  });
});

describe("stepHighlight", () => {
  it("←/→ passam pelos gatos livres, dando a volta", () => {
    expect(stepHighlight("chico", 1, [])).toBe("nezuko");
    expect(stepHighlight("neskau", 1, [])).toBe("cabral");
    expect(stepHighlight("coraline", 1, [])).toBe("chico");
    expect(stepHighlight("chico", -1, [])).toBe("coraline");
  });

  it("pula os travados", () => {
    expect(stepHighlight("chico", 1, ["nezuko"])).toBe("neskau");
    expect(stepHighlight("neskau", -1, ["nezuko"])).toBe("chico");
  });

  it("um só livre: fica nele", () => {
    expect(stepHighlight("neskau", 1, ["chico", "nezuko", "cabral", "coraline"])).toBe("neskau");
  });
});

describe("gato destacado travado por outro", () => {
  it("o destaque passa para o próximo livre", () => {
    expect(autoPick("chico", ["chico"])).toBe("nezuko");
    expect(autoPick("nezuko", ["nezuko"])).toBe("neskau");
    expect(autoPick("neskau", ["neskau"])).toBe("cabral");
    expect(autoPick("coraline", ["coraline"])).toBe("chico");
  });

  it("livre: continua nele", () => {
    expect(autoPick("nezuko", ["chico"])).toBe("nezuko");
  });

  it("nenhum livre: null", () => {
    expect(autoPick("chico", ["chico", "nezuko", "neskau", "cabral", "coraline"])).toBeNull();
  });
});

describe("relógio da seleção", () => {
  it("30 s a partir da entrada, sem passar de 0", () => {
    expect(PICK_SECONDS).toBe(30);
    expect(pickSecondsLeft(1000, 1000)).toBe(30);
    expect(pickSecondsLeft(1000, 1000 + 12_400)).toBe(18);
    expect(pickSecondsLeft(1000, 1000 + 29_001)).toBe(1);
    expect(pickSecondsLeft(1000, 1000 + 30_000)).toBe(0);
    expect(pickSecondsLeft(1000, 1000 + 90_000)).toBe(0);
  });
});

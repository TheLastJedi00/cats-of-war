import { describe, expect, it } from "vitest";
import { matchMessage } from "./matchErrors";

describe("matchMessage", () => {
  it("traduz cada erro", () => {
    expect(matchMessage("room_not_found")).toMatch(/Confira as 4 letras/);
    expect(matchMessage("room_full")).toMatch(/3 jogadores/);
    expect(matchMessage("room_started")).toMatch(/já começou/);
    expect(matchMessage("network")).toMatch(/internet/);
  });

  it("gato ocupado sugere os livres pelo nome", () => {
    expect(matchMessage("character_taken", ["nezuko"])).toBe("Esse gato já foi escolhido nessa sala. Escolha Nezuko.");
    expect(matchMessage("character_taken", ["chico", "neskau"])).toMatch(/Escolha Chico ou Neskau\.$/);
  });

  it("gato ocupado sem livres usa a mensagem simples", () => {
    expect(matchMessage("character_taken")).toBe("Esse gato já foi escolhido nessa sala.");
  });
});

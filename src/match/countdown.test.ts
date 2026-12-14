import { describe, expect, it } from "vitest";
import { countdownSound } from "./countdown";

describe("som da contagem (spec 016)", () => {
  it("bipa em 3, 2 e 1", () => {
    expect(countdownSound(null, "3")).toBe("countdown_bip");
    expect(countdownSound("3", "2")).toBe("countdown_bip");
    expect(countdownSound("2", "1")).toBe("countdown_bip");
  });

  it("toca o som de largada no Já!", () => {
    expect(countdownSound("1", "Já!")).toBe("countdown_ja");
  });

  it("não repete o som no mesmo número", () => {
    expect(countdownSound("3", "3")).toBeNull();
    expect(countdownSound("Já!", "Já!")).toBeNull();
    expect(countdownSound(null, null)).toBeNull();
  });

  it("toca o som de cancelar quando a contagem some antes do fim", () => {
    expect(countdownSound("3", null)).toBe("countdown_cancel");
    expect(countdownSound("1", null)).toBe("countdown_cancel");
  });

  it("não cancela depois do Já! (a partida começou)", () => {
    expect(countdownSound("Já!", null)).toBeNull();
  });

  it("quem chega no meio da contagem ouve o número em que ela está", () => {
    expect(countdownSound(null, "2")).toBe("countdown_bip");
  });
});

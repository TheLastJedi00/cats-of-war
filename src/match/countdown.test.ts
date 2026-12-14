import { describe, expect, it } from "vitest";
import { COUNTDOWN_MS, countdownSound, idleSolo, soloLabel, soloShouldStart, toggleSoloReady } from "./countdown";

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

describe("contagem do solo (spec 016)", () => {
  const t0 = 10_000;

  it("Pronto inicia a contagem de 3 s", () => {
    const s = toggleSoloReady(idleSolo(), t0);
    expect(s).toEqual({ ready: true, startsAt: t0 + COUNTDOWN_MS });
    expect(COUNTDOWN_MS).toBe(3000);
  });

  it("mostra 3, 2, 1 e Já! pelo relógio do aparelho", () => {
    const s = toggleSoloReady(idleSolo(), t0);
    expect(soloLabel(idleSolo(), t0)).toBeNull();
    expect(soloLabel(s, t0)).toBe("3");
    expect(soloLabel(s, t0 + 1500)).toBe("2");
    expect(soloLabel(s, t0 + 2500)).toBe("1");
    expect(soloLabel(s, t0 + 3000)).toBe("Já!");
  });

  it("Cancelar Pronto no meio cancela a contagem", () => {
    const s = toggleSoloReady(toggleSoloReady(idleSolo(), t0), t0 + 1200);
    expect(s).toEqual(idleSolo());
    expect(soloLabel(s, t0 + 1200)).toBeNull();
    expect(soloShouldStart(s, t0 + 5000)).toBe(false);
  });

  it("no fim da contagem pede a noite solo", () => {
    const s = toggleSoloReady(idleSolo(), t0);
    expect(soloShouldStart(s, t0 + 2999)).toBe(false);
    expect(soloShouldStart(s, t0 + 3000)).toBe(true);
  });
});

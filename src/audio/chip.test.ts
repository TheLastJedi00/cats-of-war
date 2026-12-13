import { describe, expect, it } from "vitest";
import { FRAME_S, lfsr, noteHz, pulseCoefficients, renderChannel, soundFrames, waveCoefficients, WAVE_TABLES } from "./chip";

describe("chip 8-bit (spec 011, revisão 1)", () => {
  it("converte nome de nota em Hz (A4 = 440) e deixa números e pausas como estão", () => {
    expect(FRAME_S).toBeCloseTo(1 / 60);
    expect(noteHz("A4")).toBeCloseTo(440);
    expect(noteHz("C4")).toBeCloseTo(261.63, 1);
    expect(noteHz("A#4")).toBeCloseTo(466.16, 1);
    expect(noteHz("Bb4")).toBeCloseTo(466.16, 1);
    expect(noteHz("C2")).toBeCloseTo(65.41, 1);
    expect(noteHz(1234)).toBe(1234);
    expect(noteHz(null)).toBeNull();
  });

  it("gera ruído LFSR do Game Boy: modo longo repete a cada 32767 e o curto a cada 127", () => {
    const long = lfsr(15);
    const short = lfsr(7);
    expect(long.length).toBe(32767);
    expect(short.length).toBe(127);
    for (const v of short) expect(Math.abs(v)).toBe(1);
    // O curto é uma sequência só: não se repete antes de 127 amostras.
    const s = Array.from(short, (v) => (v > 0 ? "+" : "-")).join("");
    const doubled = s + s;
    expect(doubled.indexOf(s, 1)).toBe(s.length);
    // Tem os dois valores.
    expect(short.some((v) => v > 0) && short.some((v) => v < 0)).toBe(true);
  });

  it("monta a onda de pulso com o duty pedido (50% sem harmônicos pares; 12,5% e 87,5% com o mesmo brilho)", () => {
    const half = pulseCoefficients(0.5, 16);
    expect(Math.hypot(half.real[2], half.imag[2])).toBeCloseTo(0, 6);
    expect(Math.hypot(half.real[1], half.imag[1])).toBeGreaterThan(0.5);
    const thin = pulseCoefficients(0.125, 16);
    const wide = pulseCoefficients(0.875, 16);
    for (let n = 1; n < 16; n++) expect(Math.hypot(thin.real[n], thin.imag[n])).toBeCloseTo(Math.hypot(wide.real[n], wide.imag[n]), 6);
    expect(Math.hypot(thin.real[2], thin.imag[2])).toBeGreaterThan(0.1);
  });

  it("monta a onda do canal de onda a partir de 32 amostras de 4 bits", () => {
    for (const t of Object.values(WAVE_TABLES)) {
      expect(t).toHaveLength(32);
      for (const v of t) expect(v >= 0 && v <= 15 && Number.isInteger(v)).toBe(true);
    }
    const c = waveCoefficients(WAVE_TABLES.tri, 8);
    expect(c.real.length).toBe(8);
    expect(Math.hypot(c.real[1], c.imag[1])).toBeGreaterThan(0);
  });

  it("renderiza um quadro por 1/60 s, com pausa, nota fixa e volume 0–15", () => {
    const f = renderChannel({ steps: [["A4", 15, 3], [null, 0, 2], ["A5", 8, 1]] });
    expect(f).toHaveLength(6);
    expect(f[0]).toEqual({ freq: 440, vol: 15, duty: 0.5 });
    expect(f[3].vol).toBe(0);
    expect(f[5].freq).toBeCloseTo(880);
    expect(f[5].vol).toBe(8);
  });

  it("desliza o pitch em degraus até a nota final e baixa o volume em níveis inteiros", () => {
    const f = renderChannel({ steps: [["A3", 15, 5, "A5", 0]] });
    expect(f[0].freq).toBeCloseTo(220);
    expect(f[4].freq).toBeCloseTo(880);
    for (let i = 1; i < 5; i++) expect(f[i].freq!).toBeGreaterThan(f[i - 1].freq!);
    expect(f.map((x) => x.vol)).toEqual([15, 11, 8, 4, 0]);
  });

  it("aplica arpejo por quadro, vibrato, atraso do canal e duty por passo", () => {
    const arp = renderChannel({ steps: [["A4", 10, 4]], arp: [0, 12] });
    expect(arp.map((x) => Math.round(x.freq!))).toEqual([440, 880, 440, 880]);

    const vib = renderChannel({ steps: [["A4", 10, 30]], vibrato: { depth: 1, rate: 6 } });
    const freqs = vib.map((x) => x.freq!);
    expect(Math.max(...freqs)).toBeGreaterThan(450);
    expect(Math.min(...freqs)).toBeLessThan(430);

    const late = renderChannel({ delay: 3, steps: [["A4", 10, 2]] });
    expect(late).toHaveLength(5);
    expect(late.slice(0, 3).every((x) => x.vol === 0)).toBe(true);

    const duty = renderChannel({ steps: [["A4", 10, 1], ["A4", 10, 1]], duty: [0.125, 0.75] });
    expect(duty.map((x) => x.duty)).toEqual([0.125, 0.75]);
  });

  it("transpõe em semitons e mede o som pelo canal mais longo", () => {
    const f = renderChannel({ steps: [["A4", 10, 1]] }, 12);
    expect(f[0].freq).toBeCloseTo(880);
    expect(soundFrames({ pulse1: { steps: [["A4", 1, 10]] }, noise: { delay: 5, steps: [[8000, 1, 20]] } })).toBe(25);
  });
});

import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, generateCode, normalizeCode } from "./codes";

describe("códigos de sala", () => {
  it("gera 4 letras do alfabeto, sem I e O", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateCode();
      expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    }
    expect(CODE_ALPHABET).not.toMatch(/[IO]/);
  });

  it("usa o gerador aleatório recebido", () => {
    expect(generateCode(() => 0)).toBe("AAAA");
    expect(generateCode(() => 0.9999)).toBe("ZZZZ");
  });

  it("normaliza o que o jogador digitou", () => {
    expect(normalizeCode("ktzq")).toBe("KTZQ");
    expect(normalizeCode(" k t z q ")).toBe("KTZQ");
  });

  it("recusa tamanho errado, números e letras ambíguas", () => {
    for (const bad of ["KTZ", "KTZQA", "KT1Q", "KTOQ", "KTIQ", ""]) expect(normalizeCode(bad)).toBeNull();
  });
});

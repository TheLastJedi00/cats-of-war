import { describe, expect, it } from "vitest";
import { suggestUsername, validateEmail, validatePassword, validateUsername } from "./validation";

describe("validação dos campos de login", () => {
  it("e-mail", () => {
    expect(validateEmail("")).toMatch(/Digite/);
    expect(validateEmail("gato@")).toMatch(/completo/);
    expect(validateEmail("gato@exemplo.com")).toBeNull();
  });

  it("senha nova exige 8 caracteres; no login só não pode ser vazia", () => {
    expect(validatePassword("1234567", true)).toMatch(/8/);
    expect(validatePassword("12345678", true)).toBeNull();
    expect(validatePassword("123", false)).toBeNull();
    expect(validatePassword("", false)).toMatch(/Digite/);
  });

  it("username de 3 a 16 caracteres, só letras ASCII, números e _ (sem espaços nem acentos)", () => {
    expect(validateUsername("Jo")).toMatch(/3 a 16/);
    expect(validateUsername("a".repeat(17))).toMatch(/3 a 16/);
    expect(validateUsername("Gato_123")).toBeNull();
    expect(validateUsername("Chico")).toBeNull();
    expect(validateUsername("chico")).toBeNull();
    expect(validateUsername("Gato Um")).toMatch(/espaços/);
    expect(validateUsername("Gatão_123")).toMatch(/letras/);
    expect(validateUsername("gato-1")).toMatch(/letras/);
    expect(validateUsername("gato<script>")).toMatch(/letras/);
  });
});

describe("suggestUsername (spec 026)", () => {
  it("usa o nome da conta Google, sem acentos e com _ no lugar de espaços", () => {
    expect(suggestUsername("João Gatão", "joao@gmail.com")).toBe("Joao_Gatao");
    expect(suggestUsername("  Ana   Maria  ", null)).toBe("Ana_Maria");
    expect(suggestUsername("Zé-do.Gato!", null)).toBe("Ze_do_Gato");
  });

  it("sem nome, usa o começo do e-mail", () => {
    expect(suggestUsername(null, "gato.preto+jogo@gmail.com")).toBe("gato_preto_jogo");
    expect(suggestUsername("", "chico@exemplo.com")).toBe("chico");
  });

  it("colapsa _ repetidos, tira _ das pontas e corta em 16", () => {
    expect(suggestUsername("__Gato___Um__", null)).toBe("Gato_Um");
    expect(suggestUsername("Nome Muito Longo Demais", null)).toBe("Nome_Muito_Longo");
  });

  it("nunca termina em _ depois de cortar", () => {
    expect(suggestUsername("Abcdefghijklmno pq", null)).toBe("Abcdefghijklmno");
  });

  it("menos de 3 caracteres válidos: vazio (o jogador escolhe)", () => {
    expect(suggestUsername("Jo", "j@x.com")).toBe("");
    expect(suggestUsername("李小龙", null)).toBe("");
    expect(suggestUsername(null, null)).toBe("");
  });

  it("nome curto demais cai para o e-mail", () => {
    expect(suggestUsername("李", "bruce.lee@gmail.com")).toBe("bruce_lee");
  });

  it("o resultado sempre passa na validação (ou é vazio)", () => {
    for (const [n, e] of [["Ünïcödé Çat", null], ["a b c d e f g h i j", null], [null, "x_y@z.com"]] as const) {
      const v = suggestUsername(n, e);
      expect(v === "" || validateUsername(v) === null).toBe(true);
    }
  });
});

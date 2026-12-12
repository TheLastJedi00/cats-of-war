import { describe, expect, it } from "vitest";
import { validateEmail, validateName, validatePassword } from "./validation";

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

  it("nome de jogador de 3 a 16 caracteres, com acentos", () => {
    expect(validateName("Jo")).toMatch(/3 a 16/);
    expect(validateName("a".repeat(17))).toMatch(/3 a 16/);
    expect(validateName("Gatão_123")).toBeNull();
    expect(validateName("gato<script>")).toMatch(/letras/);
  });
});

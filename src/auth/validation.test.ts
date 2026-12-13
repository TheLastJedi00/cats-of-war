import { describe, expect, it } from "vitest";
import { validateEmail, validatePassword, validateUsername } from "./validation";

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

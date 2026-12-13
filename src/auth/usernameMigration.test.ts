import { describe, expect, it } from "vitest";
import { planUsernameMigration, toUsername } from "../../scripts/username-migration.mjs";

describe("toUsername", () => {
  it("substitui espaços por _", () => {
    expect(toUsername("Gato Um")).toBe("Gato_Um");
    expect(toUsername("  Gato   de   Botas  ")).toBe("Gato_de_Botas");
  });

  it("remove acentos e caracteres inválidos preservando maiúsculas/minúsculas", () => {
    expect(toUsername("Gatão Brabo!")).toBe("Gatao_Brabo");
    expect(toUsername("Chico@123")).toBe("Chico123");
  });

  it("respeita tamanho mínimo de 3 e máximo de 16 caracteres", () => {
    expect(toUsername("Jo")).toBe("Jo_");
    expect(toUsername("")).toBe("Gato");
    expect(toUsername("Nome Muito Longo Demais")).toBe("Nome_Muito_Longo");
    expect(toUsername("Nome Muito Longo Demais").length).toBe(16);
  });
});

describe("planUsernameMigration", () => {
  it("converte displayName com espaços para username e resolve colisões com sufixo numérico", () => {
    const plan = planUsernameMigration(
      [
        { uid: "u1", displayName: "Gato Um" },
        { uid: "u2", displayName: "Gato Um" },
        { uid: "u3", displayName: "gato um" },
      ],
      new Map(),
    );

    expect(plan.map((p) => [p.uid, p.username])).toEqual([
      ["u1", "Gato_Um"],
      ["u2", "Gato_Um_2"],
      // Case-sensitive: gato_um não colide com Gato_Um
      ["u3", "gato_um"],
    ]);
  });

  it("ajusta o tamanho ao adicionar sufixo numérico para não passar de 16 caracteres", () => {
    const base = "A".repeat(16);
    const plan = planUsernameMigration(
      [
        { uid: "u1", displayName: base },
        { uid: "u2", displayName: base },
      ],
      new Map(),
    );

    expect(plan[0].username).toBe(base);
    expect(plan[1].username).toBe(`${"A".repeat(14)}_2`);
    expect(plan[1].username.length).toBe(16);
  });

  it("é idempotente: usuários já migrados com reserva própria não geram novas escritas", () => {
    const existing = new Map([["Gato_Um", "u1"]]);
    const plan = planUsernameMigration(
      [
        { uid: "u1", username: "Gato_Um" },
        { uid: "u2", displayName: "Gato Dois" },
      ],
      existing,
    );

    expect(plan).toEqual([
      {
        uid: "u2",
        username: "Gato_Dois",
        needsUserUpdate: true,
        needsReservation: true,
        needsAuthUpdate: true,
      },
    ]);
  });

  it("reaproveita reserva existente do próprio uid se faltava atualizar o perfil", () => {
    const existing = new Map([["Gato_Um", "u1"]]);
    const plan = planUsernameMigration([{ uid: "u1", displayName: "Gato Um" }], existing);

    expect(plan).toEqual([
      {
        uid: "u1",
        username: "Gato_Um",
        needsUserUpdate: true,
        needsReservation: false,
        needsAuthUpdate: true,
      },
    ]);
  });
});

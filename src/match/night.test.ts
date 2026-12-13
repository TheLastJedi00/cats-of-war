import { describe, expect, it } from "vitest";
import { clockLabel, currentHorde, HOUR_S, NIGHT_S, nextHorde, phaseAt, PREP_S, warningAt, makePlan } from "./night";

const PLAN = makePlan(7);
/** Segundos desde o começo da partida para a hora `h:m` da noite. */
const at = (h: number, m = 0) => PREP_S + h * HOUR_S + m;

describe("relógio da noite", () => {
  it("10 s de Anoitecendo, 4 minutos de noite e depois amanhece", () => {
    expect(PREP_S).toBe(10);
    expect(NIGHT_S).toBe(240);
    expect(phaseAt(-1)).toBe("prep");
    expect(phaseAt(0)).toBe("prep");
    expect(phaseAt(9.9)).toBe("prep");
    expect(phaseAt(10)).toBe("night");
    expect(phaseAt(at(3, 59))).toBe("night");
    expect(phaseAt(at(4))).toBe("dawn");
    expect(phaseAt(at(5))).toBe("dawn");
  });

  it("1 minuto real é 1 hora: de 23:50 (Anoitecendo) a 04:00", () => {
    expect(clockLabel(0)).toBe("23:50");
    expect(clockLabel(5.5)).toBe("23:55");
    expect(clockLabel(at(0))).toBe("00:00");
    expect(clockLabel(at(1, 30))).toBe("01:30");
    expect(clockLabel(at(3, 59.9))).toBe("03:59");
    expect(clockLabel(at(4))).toBe("04:00");
    expect(clockLabel(at(6))).toBe("04:00");
  });

  it("horda atual e próxima", () => {
    expect(currentHorde(PLAN, 3)).toBeNull();
    expect(nextHorde(PLAN, 3)?.index).toBe(0);
    expect(currentHorde(PLAN, at(0))?.index).toBe(0);
    expect(nextHorde(PLAN, at(0))?.index).toBe(1);
    expect(currentHorde(PLAN, at(2, 30))?.index).toBe(2);
    expect(currentHorde(PLAN, at(3, 59))?.index).toBe(3);
    expect(nextHorde(PLAN, at(3))).toBeNull();
  });

  it("aviso nos 5 s antes de cada horda, com a contagem", () => {
    expect(warningAt(PLAN, at(0) - 6)).toBeNull();
    expect(warningAt(PLAN, at(0) - 5)).toMatchObject({ horde: { index: 0 }, secs: 5 });
    expect(warningAt(PLAN, at(0) - 0.4)).toMatchObject({ horde: { index: 0 }, secs: 1 });
    expect(warningAt(PLAN, at(0))).toBeNull();
    expect(warningAt(PLAN, at(2) - 3.2)).toMatchObject({ horde: { index: 2 }, secs: 4 });
    expect(warningAt(PLAN, at(3, 30))).toBeNull();
  });
});

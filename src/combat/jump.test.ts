import { describe, expect, it } from "vitest";
import { jumpStats } from "../data/moves";
import { CROUCH_S, Jump, jumpFrameAt, jumpZ, LAND_S } from "./jump";

const chico = jumpStats("chico");
const air = chico.airMs / 1000;

describe("altura z em arco", () => {
  it("começa e termina no chão e chega à altura no meio", () => {
    expect(jumpZ(0, 10)).toBe(0);
    expect(jumpZ(0.5, 10)).toBeCloseTo(10);
    expect(jumpZ(1, 10)).toBe(0);
  });
});

describe("quadro da animação", () => {
  it("impulso, subindo e descendo pelo progresso no ar", () => {
    expect(jumpFrameAt(0.1)).toBe(1);
    expect(jumpFrameAt(0.4)).toBe(2);
    expect(jumpFrameAt(0.8)).toBe(3);
  });
});

describe("Jump", () => {
  it("passa por agacha → ar → pouso → fim, com os quadros 0, 1-3 e 4", () => {
    const j = new Jump(chico, { x: 1, y: 0 });
    expect(j.step(0.03)).toMatchObject({ phase: "crouch", frame: 0, z: 0 });
    const mid = j.step(CROUCH_S - 0.03 + air / 2);
    expect(mid.phase).toBe("air");
    expect(mid.z).toBeCloseTo(chico.height);
    expect(mid.frame).toBe(2);
    const land = j.step(air / 2 + 0.01);
    expect(land).toMatchObject({ phase: "land", frame: 4, z: 0, justLanded: true });
    expect(j.step(0.01).justLanded).toBe(false);
    expect(j.step(LAND_S).phase).toBe("done");
    expect(j.done).toBe(true);
  });

  it("percorre a distância do gato na direção do salto", () => {
    const j = new Jump(chico, { x: 0, y: 1 });
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < 100; i++) {
      const s = j.step(1 / 60);
      dx += s.dx;
      dy += s.dy;
    }
    expect(dx).toBeCloseTo(0);
    expect(dy).toBeCloseTo(chico.distance);
  });

  it("parado, pula no lugar", () => {
    const j = new Jump(chico, { x: 0, y: 0 });
    const s = j.step(CROUCH_S + air / 2);
    expect(s.dx).toBe(0);
    expect(s.dy).toBe(0);
  });

  it("está no ar só depois do agacha e antes do pouso", () => {
    const j = new Jump(chico, { x: 1, y: 0 });
    j.step(0.02);
    expect(j.airborne).toBe(false);
    j.step(CROUCH_S);
    expect(j.airborne).toBe(true);
  });

  it("guarda o último golpe apertado no ar para sair no pouso", () => {
    const j = new Jump(chico, { x: 1, y: 0 });
    j.queue("golpe1");
    j.queue("padrao");
    expect(j.queued).toBe("padrao");
  });
});

import { describe, expect, it } from "vitest";
import { IDLE_EVERY_MS, MOVING_EVERY_MS, PositionSender } from "./positionSender";

const moving = { x: 10, y: 20, vx: 150, vy: 0, z: 0, anim: "run_right" as const };
const still = { x: 10, y: 20, vx: 0, vy: 0, z: 0, anim: "stand" as const };

describe("PositionSender", () => {
  it("envia a primeira posição na hora", () => {
    const s = new PositionSender();
    expect(s.next(still, 0)).toMatchObject({ ...still, seq: 1 });
  });

  it(`andando: no máximo uma a cada ${MOVING_EVERY_MS} ms (8/s)`, () => {
    const s = new PositionSender();
    let sent = 0;
    for (let t = 0; t <= 1000; t += 16) if (s.next({ ...moving, x: t }, t)) sent++;
    expect(sent).toBeGreaterThanOrEqual(8);
    expect(sent).toBeLessThanOrEqual(9);
  });

  it("ao parar, envia na hora (sem esperar o intervalo)", () => {
    const s = new PositionSender();
    s.next(moving, 0);
    expect(s.next(still, 20)).not.toBeNull();
  });

  it(`parado: só uma a cada ${IDLE_EVERY_MS} ms`, () => {
    const s = new PositionSender();
    s.next(still, 0);
    expect(s.next(still, 500)).toBeNull();
    expect(s.next(still, IDLE_EVERY_MS - 1)).toBeNull();
    expect(s.next(still, IDLE_EVERY_MS)).not.toBeNull();
  });

  it("mudança de animação parada (sentou) vai na hora", () => {
    const s = new PositionSender();
    s.next(still, 0);
    expect(s.next({ ...still, anim: "sit" }, 300)).toMatchObject({ anim: "sit" });
  });

  it("seq cresce a cada envio", () => {
    const s = new PositionSender();
    const a = s.next(moving, 0)!;
    const b = s.next(moving, MOVING_EVERY_MS)!;
    expect(b.seq).toBe(a.seq + 1);
  });

  it("começa do seq informado (para continuar depois de voltar à sala)", () => {
    expect(new PositionSender(41).next(still, 0)!.seq).toBe(42);
  });

  it("envia a altura z do salto junto com a posição", () => {
    const s = new PositionSender();
    expect(s.next({ ...still, z: 12, anim: "jump_right" }, 0)).toMatchObject({ z: 12, anim: "jump_right" });
  });

  it("salto parado no lugar conta como movimento: 8 envios por segundo", () => {
    const s = new PositionSender();
    let sent = 0;
    for (let t = 0; t <= 480; t += 16) if (s.next({ ...still, z: 8, anim: "jump_right" }, t)) sent++;
    expect(sent).toBeGreaterThanOrEqual(4);
  });

  it("ao pousar, envia na hora", () => {
    const s = new PositionSender();
    s.next({ ...still, z: 8, anim: "jump_right" }, 0);
    expect(s.next(still, 20)).toMatchObject({ z: 0 });
  });

  it("subiu ou desceu de um móvel parado: envia na hora, com a altura (spec 008)", () => {
    const s = new PositionSender();
    s.next({ ...still, level: 0 }, 0);
    expect(s.next({ ...still, level: 1 }, 300)).toMatchObject({ level: 1 });
  });

  it("entrou ou saiu do esconderijo parado: envia na hora (spec 008)", () => {
    const s = new PositionSender();
    s.next({ ...still, hidden: false }, 0);
    expect(s.next({ ...still, hidden: true }, 300)).toMatchObject({ hidden: true });
  });

  it("o HP mudou (golpe, desmaio, volta): envia na hora, com o HP (spec 009)", () => {
    const s = new PositionSender();
    s.next({ ...still, hp: 600 }, 0);
    expect(s.next({ ...still, hp: 600 }, 300)).toBeNull();
    expect(s.next({ ...still, hp: 0 }, 320)).toMatchObject({ hp: 0 });
  });
});

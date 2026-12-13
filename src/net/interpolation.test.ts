import { describe, expect, it } from "vitest";
import { EXTRAPOLATE_MAX_MS, INTERP_DELAY_MS, RemoteTrack } from "./interpolation";
import type { PosUpdate } from "./RoomChannel";

const p = (seq: number, x: number, extra: Partial<PosUpdate> = {}): PosUpdate => ({ x, y: 50, vx: 0, vy: 0, anim: "run_right", seq, ...extra });

describe("RemoteTrack", () => {
  it("sem dados não tem posição", () => {
    expect(new RemoteTrack().sample(1000)).toBeNull();
  });

  it("com um ponto só, fica nele", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100), 1000);
    expect(t.sample(1000)).toMatchObject({ x: 100, y: 50, anim: "run_right" });
  });

  it(`mostra a posição ${INTERP_DELAY_MS} ms atrás, interpolando entre os pontos`, () => {
    const t = new RemoteTrack();
    t.push(p(1, 100), 1000);
    t.push(p(2, 120), 1125);
    expect(t.sample(1000 + INTERP_DELAY_MS)!.x).toBeCloseTo(100, 5);
    // metade do caminho entre 1000 e 1125
    expect(t.sample(1062.5 + INTERP_DELAY_MS)!.x).toBeCloseTo(110, 5);
    expect(t.sample(1125 + INTERP_DELAY_MS)!.x).toBeCloseTo(120, 5);
  });

  it("descarta mensagens fora de ordem", () => {
    const t = new RemoteTrack();
    t.push(p(5, 200), 1000);
    expect(t.push(p(4, 0), 1010)).toBe(false);
    expect(t.push(p(5, 0), 1010)).toBe(false);
    expect(t.sample(5000)!.x).toBe(200);
  });

  it("sem atualização, segue pela velocidade por um tempo curto e para", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100, { vx: 100 }), 1000);
    t.push(p(2, 112.5, { vx: 100 }), 1125);
    const late = 1125 + INTERP_DELAY_MS;
    // 100 ms além do último ponto: +10 px
    expect(t.sample(late + 100)!.x).toBeCloseTo(122.5, 5);
    // limite: EXTRAPOLATE_MAX_MS
    expect(t.sample(late + 5000)!.x).toBeCloseTo(112.5 + (100 * EXTRAPOLATE_MAX_MS) / 1000, 5);
  });

  it("parado (vx = vy = 0) não extrapola", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100, { anim: "stand" }), 1000);
    expect(t.sample(9000)).toMatchObject({ x: 100, anim: "stand" });
  });

  it("usa a animação do ponto mais recente já exibido", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100, { anim: "run_right" }), 1000);
    t.push(p(2, 100, { anim: "stand" }), 1125);
    expect(t.sample(1050 + INTERP_DELAY_MS)!.anim).toBe("run_right");
    expect(t.sample(1125 + INTERP_DELAY_MS)!.anim).toBe("stand");
  });

  it("um salto grande (teleporte) não é interpolado", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100), 1000);
    t.push(p(2, 900), 1125);
    expect(t.sample(1062 + INTERP_DELAY_MS)!.x).toBe(900);
  });

  it("guarda só os pontos recentes", () => {
    const t = new RemoteTrack();
    for (let i = 1; i <= 100; i++) t.push(p(i, i), i * 125);
    expect(t.size).toBeLessThanOrEqual(20);
  });

  it("interpola a altura z do salto", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100, { z: 0, anim: "jump_right" }), 1000);
    t.push(p(2, 100, { z: 16, anim: "jump_right" }), 1100);
    expect(t.sample(1050 + INTERP_DELAY_MS)!.z).toBeCloseTo(8, 5);
  });

  it("sem z (versão antiga), fica no chão", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100), 1000);
    expect(t.sample(1000)!.z).toBe(0);
  });

  it("depois do último ponto, não continua subindo: mantém o z recebido", () => {
    const t = new RemoteTrack();
    t.push(p(1, 100, { z: 10, vx: 100 }), 1000);
    expect(t.sample(1000 + INTERP_DELAY_MS + 100)!.z).toBe(10);
  });
});


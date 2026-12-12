import { afterEach, describe, expect, it, vi } from "vitest";
import { formatClock, searchDuration, startFakeSearch } from "./matchmaking";

describe("busca de partida simulada", () => {
  afterEach(() => vi.useRealTimers());

  it("dura entre 3 e 6 segundos", () => {
    expect(searchDuration(() => 0)).toBe(3000);
    expect(searchDuration(() => 0.999)).toBeLessThanOrEqual(6000);
    expect(searchDuration(() => 0.5)).toBe(4500);
  });

  it("formata o cronômetro", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(7400)).toBe("00:07");
    expect(formatClock(65000)).toBe("01:05");
  });

  it("avisa a cada segundo e encontra a partida no fim", () => {
    vi.useFakeTimers();
    const ticks: number[] = [];
    const found = vi.fn();
    startFakeSearch({ duration: 3000, onTick: (ms) => ticks.push(ms), onFound: found });
    vi.advanceTimersByTime(2999);
    expect(found).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(found).toHaveBeenCalledOnce();
    expect(ticks).toEqual([0, 1000, 2000]);
  });

  it("cancelar impede de encontrar", () => {
    vi.useFakeTimers();
    const found = vi.fn();
    const search = startFakeSearch({ duration: 3000, onTick: () => {}, onFound: found });
    vi.advanceTimersByTime(1500);
    search.cancel();
    vi.advanceTimersByTime(5000);
    expect(found).not.toHaveBeenCalled();
  });
});

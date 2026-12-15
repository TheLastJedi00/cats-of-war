import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocalPlayerStatsService } from "./LocalPlayerStatsService";
import { emptyStats, matchDelta } from "./PlayerStatsService";

beforeEach(() => {
  localStorage.clear();
});

describe("LocalPlayerStatsService", () => {
  it("começa zerado sem nada salvo", () => {
    expect(new LocalPlayerStatsService().current()).toEqual(emptyStats());
  });

  it("parte dos pontos locais da spec 024", () => {
    localStorage.setItem("cow_rank_points_solo", "220");
    localStorage.setItem("cow_rank_points_multi", "640");
    expect(new LocalPlayerStatsService().current()).toMatchObject({ soloPoints: 220, multiPoints: 640, kills: 0 });
  });

  it("soma a partida, salva e mantém cow_rank_points_* em sincronia", async () => {
    localStorage.setItem("cow_rank_points_multi", "640");
    const svc = new LocalPlayerStatsService();
    const after = await svc.recordMatch(matchDelta({ solo: false, rankGain: 215, killed: 38, faints: 1, isAlpha: true, awardsWon: ["caos"] }));
    expect(after).toMatchObject({ multiPoints: 855, kills: 38, faints: 1 });
    expect(after.medals).toMatchObject({ alpha: 1, caos: 1 });
    expect(localStorage.getItem("cow_rank_points_multi")).toBe("855");
    expect(localStorage.getItem("cow_rank_points_solo")).toBe("0");
    // Outra instância (recarregar a página) lê o mesmo resumo.
    expect(new LocalPlayerStatsService().current()).toEqual(after);
  });

  it("watch entrega o atual e cada partida nova", async () => {
    const svc = new LocalPlayerStatsService();
    const cb = vi.fn();
    const off = svc.watch("qualquer", cb);
    expect(cb).toHaveBeenLastCalledWith(emptyStats());
    await svc.recordMatch(matchDelta({ solo: true, rankGain: 170, killed: 52 }));
    expect(cb).toHaveBeenLastCalledWith(expect.objectContaining({ soloPoints: 170, kills: 52 }));
    off();
    await svc.recordMatch(matchDelta({ solo: true, rankGain: 10 }));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("ignora resumo corrompido no storage", () => {
    localStorage.setItem("cow_stats_local", "{quebrado");
    expect(new LocalPlayerStatsService().current()).toEqual(emptyStats());
  });
});

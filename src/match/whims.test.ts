import { describe, expect, it } from "vitest";
import {
  planWhims,
  WHIM_DURATION_S,
  WHIM_MULTI_TIE_PTS,
  WHIM_MULTI_WIN_PTS,
  WHIM_SOLO_WIN_PTS,
  WHIM_TIMES_S,
  WHIM_HORDES,
  WHIM_WARN_S,
  WhimTracker,
} from "./whims";
import { hordes, makePlan, NIGHT_S, PREP_S, WARN_S, warningAt } from "./night";

describe("Caprichos de Gato (spec 024)", () => {
  it("sorteia 2 Caprichos distintos e nunca inclui Guizo Quente no modo Solo", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const solo = planWhims(seed, true);
      expect(solo).toHaveLength(2);
      expect(solo[0]).not.toBe(solo[1]);
      expect(solo).not.toContain("guizo_quente");

      const multi = planWhims(seed, false);
      expect(multi).toHaveLength(2);
      expect(multi[0]).not.toBe(multi[1]);
    }
  });

  it("passa por aviso (5 s), ativo (20 s) e encerra premiando vencedor ou empate no Multi", () => {
    // Encontra um seed cujo 1º capricho não seja guizo_quente
    let seed = 1;
    while (planWhims(seed, false)[0] === "guizo_quente") seed++;
    const tracker = new WhimTracker(seed, false);
    const t0 = WHIM_TIMES_S[0];

    // Antes do aviso
    expect(tracker.step(t0 - WHIM_WARN_S - 1).changed).toBe(false);
    expect(tracker.current).toBeNull();

    // Aviso
    expect(tracker.step(t0 - WHIM_WARN_S).changed).toBe(true);
    expect(tracker.current?.phase).toBe("warn");

    // Ativo
    expect(tracker.step(t0).changed).toBe(true);
    expect(tracker.current?.phase).toBe("active");
    const kind = tracker.current!.kind;

    tracker.record(kind, "chico", 2);
    tracker.record(kind, "nezuko", 1);

    const end = tracker.step(t0 + WHIM_DURATION_S);
    expect(end.finished?.winners).toEqual(["chico"]);
    expect(end.finished?.pointsAwarded).toBe(WHIM_MULTI_WIN_PTS);
    expect(tracker.current).toBeNull();
  });

  it("premia com +40 cada no empate e desempata Gato Arisco por menos dano sofrido", () => {
    // Testa empate em hora_do_chinelo ou anjo_da_guarda
    let seed = 1;
    while (planWhims(seed, false)[0] !== "hora_do_chinelo") seed++;
    const t1 = new WhimTracker(seed, false);
    t1.step(WHIM_TIMES_S[0]);
    expect(t1.freeSlippersActive).toBe(true);
    t1.record("hora_do_chinelo", "chico", 2);
    t1.record("hora_do_chinelo", "neskau", 2);
    const res1 = t1.step(WHIM_TIMES_S[0] + WHIM_DURATION_S);
    expect(res1.finished?.winners).toEqual(["chico", "neskau"]);
    expect(res1.finished?.pointsAwarded).toBe(WHIM_MULTI_TIE_PTS);

    // Testa desempate de Gato Arisco por dano sofrido
    let seedArisco = 1;
    while (planWhims(seedArisco, false)[0] !== "gato_arisco") seedArisco++;
    const t2 = new WhimTracker(seedArisco, false);
    t2.step(WHIM_TIMES_S[0]);
    t2.record("gato_arisco", "chico", 2);
    t2.record("gato_arisco", "nezuko", 2);
    t2.recordDamageTaken("chico", 18);
    t2.recordDamageTaken("nezuko", 0);
    const res2 = t2.step(WHIM_TIMES_S[0] + WHIM_DURATION_S);
    expect(res2.finished?.winners).toEqual(["nezuko"]);
    expect(res2.finished?.pointsAwarded).toBe(WHIM_MULTI_WIN_PTS);
  });

  it("Guizo Quente dá a vitória a quem estiver segurando o Guizo no fim dos 20 s", () => {
    let seed = 1;
    while (planWhims(seed, false)[0] !== "guizo_quente") seed++;
    const t = new WhimTracker(seed, false);
    t.step(WHIM_TIMES_S[0]);
    const res = t.step(WHIM_TIMES_S[0] + WHIM_DURATION_S, "nezuko");
    expect(res.finished?.winners).toEqual(["nezuko"]);
    expect(res.finished?.pointsAwarded).toBe(WHIM_MULTI_WIN_PTS);
  });

  it("no modo Solo avalia contra a meta fixa e concede +25 ao completar", () => {
    const t = new WhimTracker(5, true);
    t.step(WHIM_TIMES_S[0]);
    const w = t.current!;
    t.record(w.kind, "chico", w.target);
    const res = t.step(WHIM_TIMES_S[0] + WHIM_DURATION_S);
    expect(res.finished?.completed).toBe(true);
    expect(res.finished?.pointsAwarded).toBe(WHIM_SOLO_WIN_PTS);
  });

  describe("junto com as hordas (fix 024.3)", () => {
    const plan = makePlan(7);
    const hs = hordes(plan);

    it("cada Capricho começa no mesmo segundo de uma horda, nunca na 1ª", () => {
      expect(WHIM_TIMES_S).toHaveLength(2);
      WHIM_TIMES_S.forEach((t, i) => expect(t).toBe(hs[WHIM_HORDES[i]].at));
      expect(WHIM_HORDES).not.toContain(0);
    });

    it("o aviso do Capricho começa junto com o aviso da horda", () => {
      expect(WHIM_WARN_S).toBe(WARN_S);
      for (const t of WHIM_TIMES_S) {
        expect(warningAt(plan, t - WHIM_WARN_S)?.horde.at).toBe(t);
        const tr = new WhimTracker(1, true);
        // avança até o Capricho anterior acabar, se houver
        for (let x = 0; x < t - WHIM_WARN_S; x += 1) tr.step(x);
        expect(tr.current?.startsAt === t ? tr.current.phase : null).toBe(null);
        tr.step(t - WHIM_WARN_S);
        expect(tr.current?.startsAt).toBe(t);
        expect(tr.current?.phase).toBe("warn");
      }
    });

    it("o último Capricho termina antes do amanhecer", () => {
      expect(WHIM_TIMES_S[WHIM_TIMES_S.length - 1] + WHIM_DURATION_S).toBeLessThan(PREP_S + NIGHT_S);
    });
  });
});


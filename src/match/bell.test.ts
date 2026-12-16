import { describe, expect, it } from "vitest";
import {
  BELL_FINISH_S,
  BELL_IMMUNITY_S,
  BELL_SPAWN_POS,
  BELL_SPAWN_S,
  GoldenBell,
  type BellCatView,
} from "./bell";

const cat = (uid: string, catId: "chico" | "nezuko" | "neskau", x: number, y: number, level: 0 | 1 | 2 = 2, fainted = false): BellCatView => ({
  uid,
  cat: catId,
  x,
  y,
  level,
  fainted,
});

describe("Guizo Dourado (spec 024)", () => {
  it("surge sobre a mesa aos 00:15 (PREP_S + 15 s) e é pego ao encostar na mesma altura", () => {
    const bell = new GoldenBell();
    const c1 = cat("u1", "chico", BELL_SPAWN_POS.x, BELL_SPAWN_POS.y, 0); // embaixo da mesa

    bell.step(BELL_SPAWN_S - 1, 1, [c1]);
    expect(bell.active).toBe(false);

    const r1 = bell.step(BELL_SPAWN_S, 0.5, [c1]);
    expect(bell.active).toBe(true);
    expect(bell.holder).toBeNull(); // altura diferente não pega
    expect(r1.events.some((e) => e.kind === "spawn")).toBe(true);

    const c1OnTable = cat("u1", "chico", BELL_SPAWN_POS.x + 10, BELL_SPAWN_POS.y, 2);
    const r2 = bell.step(BELL_SPAWN_S + 1, 1, [c1OnTable]);
    expect(bell.holder).toBe("u1");
    expect(bell.holderCat).toBe("chico");
    expect(bell.immuneUntil).toBe(BELL_SPAWN_S + 1 + BELL_IMMUNITY_S);
    expect(r2.events.some((e) => e.kind === "pickup")).toBe(true);
  });

  it("respeita 4 s de imunidade após pegar e permite roubo por tapa de gato depois", () => {
    const bell = new GoldenBell();
    const c1 = cat("u1", "chico", BELL_SPAWN_POS.x, BELL_SPAWN_POS.y, 2);
    const c2 = cat("u2", "neskau", BELL_SPAWN_POS.x + 20, BELL_SPAWN_POS.y, 2);

    bell.step(BELL_SPAWN_S, 0.1, [c1, c2]);
    expect(bell.holder).toBe("u1");

    // Dentro dos 4 s: não rouba
    expect(bell.trySteal(BELL_SPAWN_S + 2, c2, [c1, c2])).toBeNull();
    expect(bell.holder).toBe("u1");

    // Após os 4 s: rouba e renova imunidade
    const ev = bell.trySteal(BELL_SPAWN_S + 4.1, c2, [c1, c2]);
    expect(ev?.kind).toBe("steal");
    expect(ev?.by).toBe("u2");
    expect(ev?.from).toBe("u1");
    expect(bell.holder).toBe("u2");
    expect(bell.immuneUntil).toBeCloseTo(BELL_SPAWN_S + 4.1 + BELL_IMMUNITY_S);
  });

  it("cai no desmaio e na chinelada, e dá bônus de fechamento às 04:00", () => {
    const bell = new GoldenBell();
    const c1 = cat("u1", "nezuko", BELL_SPAWN_POS.x, BELL_SPAWN_POS.y, 2);
    bell.step(BELL_SPAWN_S, 0.1, [c1]);
    expect(bell.holder).toBe("u1");

    // Chinelada derruba
    const dropSlip = bell.dropBySlipper(BELL_SPAWN_S + 1, "u1");
    expect(dropSlip?.kind).toBe("drop_slipper");
    expect(bell.holder).toBeNull();

    // Pega de novo e desmaia
    bell.step(BELL_SPAWN_S + 2, 0.5, [c1]);
    expect(bell.holder).toBe("u1");
    const rFaint = bell.step(BELL_SPAWN_S + 3, 1, [cat("u1", "nezuko", 500, 400, 0, true)]);
    expect(bell.holder).toBeNull();
    expect(rFaint.events.some((e) => e.kind === "drop_faint")).toBe(true);

    // Recupera e segura até 04:00
    const c1Back = cat("u1", "nezuko", 500, 400, 0, false);
    bell.step(BELL_FINISH_S - 1, 0.5, [c1Back]);
    const rEnd = bell.step(BELL_FINISH_S, 1, [c1Back]);
    expect(bell.finished).toBe(true);
    expect(rEnd.finishBonusCat).toBe("nezuko");
    expect(rEnd.creditedCat).toBe("nezuko");
  });

  it("serializa e restaura via GoldenBell.from sem perda", () => {
    const bell = new GoldenBell();
    bell.step(BELL_SPAWN_S, 0.1, [cat("u1", "chico", BELL_SPAWN_POS.x, BELL_SPAWN_POS.y, 2)]);
    const restored = GoldenBell.from(JSON.parse(JSON.stringify(bell.toJSON())));
    expect(restored.toJSON()).toEqual(bell.toJSON());
  });

  it("fix 024.2: conta o tempo segurado igual ao tempo real em qualquer taxa de quadros", () => {
    for (const fps of [30, 60, 144]) {
      const bell = new GoldenBell();
      const c1 = cat("u1", "chico", BELL_SPAWN_POS.x, BELL_SPAWN_POS.y, 2);
      const dt = 1 / fps;
      let t = BELL_SPAWN_S;
      let credited = 0;
      for (let i = 0; i < fps * 10; i++) {
        credited += bell.step(t, dt, [c1]).creditedSec;
        t += dt;
      }
      expect(bell.heldSec.u1).toBeCloseTo(10, 1);
      expect(credited).toBeCloseTo(10, 1);
      const sent = bell.toJSON().heldSec.u1;
      expect(sent).toBe(Math.round(sent * 100) / 100);
    }
  });
});

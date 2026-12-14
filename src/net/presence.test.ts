import { describe, expect, it } from "vitest";
import { presenceFor } from "./presence";

describe("presenceFor (spec 022)", () => {
  const p = (q = "") => new URLSearchParams(q);

  it("seleção e praça multi = na sala", () => {
    expect(presenceFor("/pick", p("room=r1"))).toBe("room");
    expect(presenceFor("/lobby", p("mode=multi&room=r1&cat=chico"))).toBe("room");
  });

  it("partida multi = em partida; noite solo e treino = online", () => {
    expect(presenceFor("/match", p("room=r1&cat=chico"))).toBe("match");
    expect(presenceFor("/match", p("solo=1"))).toBe("online");
    expect(presenceFor("/training", p())).toBe("online");
  });

  it("menus e praça solo = online", () => {
    for (const path of ["/menu", "/friends", "/play", "/dex"]) expect(presenceFor(path, p())).toBe("online");
    expect(presenceFor("/lobby", p("mode=solo"))).toBe("online");
  });
});

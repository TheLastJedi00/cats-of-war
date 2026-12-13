import { describe, expect, it } from "vitest";
import { Radar, radarPoints } from "./Radar";

describe("radarPoints", () => {
  it("põe o primeiro eixo no topo e gira no sentido horário", () => {
    const [p0, p1] = radarPoints([100, 100, 100, 100, 100, 100], 50, 0, 0);
    expect(p0[0]).toBeCloseTo(0);
    expect(p0[1]).toBeCloseTo(-50);
    expect(p1[0]).toBeGreaterThan(0);
  });

  it("escala o valor de 1 a 100 no raio", () => {
    const [p] = radarPoints([50, 0, 0, 0, 0, 0], 80, 10, 10);
    expect(p[1]).toBeCloseTo(10 - 40);
  });

  it("limita valores fora da escala", () => {
    const [a, b] = radarPoints([150, -5, 0, 0, 0, 0], 10, 0, 0);
    expect(a[1]).toBeCloseTo(-10);
    expect(Math.hypot(b[0], b[1])).toBeCloseTo(0);
  });
});

describe("Radar", () => {
  const axes = ["A", "B", "C", "D", "E", "F"];
  it("desenha a série principal cheia e as de comparação tracejadas", () => {
    const svg = Radar({
      axes,
      series: [
        { values: [10, 20, 30, 40, 50, 60], color: "#f00", main: true, label: "Um" },
        { values: [60, 50, 40, 30, 20, 10], color: "#0f0", label: "Dois" },
      ],
    });
    const polys = svg.querySelectorAll("polygon.radar__series");
    expect(polys).toHaveLength(2);
    expect(svg.querySelector(".radar__series--main")?.getAttribute("fill")).toBe("#f00");
    expect(svg.querySelector(".radar__series:not(.radar__series--main)")?.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(svg.querySelectorAll(".radar__label")).toHaveLength(6);
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toContain("Um");
  });
});

import { describe, expect, it } from "vitest";
import { formatClock } from "./clock";

describe("formatClock", () => {
  it("formata o cronômetro", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(7400)).toBe("00:07");
    expect(formatClock(65000)).toBe("01:05");
  });
});

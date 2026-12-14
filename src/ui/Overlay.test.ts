import { afterEach, describe, expect, it, vi } from "vitest";

const played: string[] = [];
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (played.push(id), null),
}));
const { Overlay } = await import("./Overlay");

const press = (key: string) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

afterEach(() => {
  played.length = 0;
  document.body.innerHTML = "";
});

describe("Overlay com som (spec 019)", () => {
  it("Esc que fecha o modal toca voltar", () => {
    const onDismiss = vi.fn();
    const o = Overlay("x", [], onDismiss);
    press("Escape");
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(played).toEqual(["ui_back"]);
    o.close();
  });

  it("modal sem onDismiss não fecha nem toca no Esc", () => {
    const o = Overlay("x", []);
    press("Escape");
    expect(played).toEqual([]);
    o.close();
  });
});

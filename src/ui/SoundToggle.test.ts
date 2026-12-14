import { afterEach, describe, expect, it, vi } from "vitest";

const log: string[] = [];
const voice = { stop: vi.fn() };

vi.mock("../audio/sfx", () => {
  let muted = false;
  const listeners = new Set<(m: boolean) => void>();
  return {
    isMuted: () => muted,
    setMuted: (m: boolean, spare?: unknown) => {
      log.push(`mudo:${m}${spare ? "+poupa" : ""}`);
      muted = m;
      listeners.forEach((cb) => cb(m));
    },
    onMuteChange: (cb: (m: boolean) => void) => (listeners.add(cb), () => listeners.delete(cb)),
    unlockAudio: () => undefined,
  };
});
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (log.push(id), voice),
  playToggleSound: (on: boolean) => (log.push(on ? "ui_toggle_on" : "ui_toggle_off"), voice),
}));

const { SoundToggle, soundLabel, toggleSound } = await import("./SoundToggle");
const { uiSoundFor } = await import("./uiSound");

afterEach(() => {
  log.length = 0;
  document.body.innerHTML = "";
});

describe("SoundToggle com som (spec 019)", () => {
  it("desligar toca o som antes do mudo e poupa ele; ligar toca depois de tirar o mudo", () => {
    const t = SoundToggle();
    document.body.append(t.el);
    t.el.click();
    expect(log).toEqual(["ui_toggle_off", "mudo:true+poupa"]);
    log.length = 0;
    t.el.click();
    expect(log).toEqual(["mudo:false", "ui_toggle_on"]);
    t.destroy();
  });

  it("o ouvinte global não toca junto (data-sfx=off)", () => {
    const t = SoundToggle();
    expect(t.el.dataset.sfx).toBe("off");
    expect(uiSoundFor(t.el)).toBeNull();
    t.destroy();
  });
});

describe("Som no menu principal e no login (spec 020)", () => {
  it("o rótulo segue o mudo", () => {
    expect(soundLabel(false)).toBe("Som: On");
    expect(soundLabel(true)).toBe("Som: Off");
  });

  it("toggleSound troca o mudo na mesma ordem do botão, um som por vez", () => {
    toggleSound();
    expect(log).toEqual(["ui_toggle_off", "mudo:true+poupa"]);
    log.length = 0;
    toggleSound();
    expect(log).toEqual(["mudo:false", "ui_toggle_on"]);
  });
});

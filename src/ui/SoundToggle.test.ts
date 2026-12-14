import { afterEach, describe, expect, it, vi } from "vitest";

const log: string[] = [];
const voice = { stop: vi.fn() };

let sfxMuted = false;
let musicMuted = false;
const sfxListeners = new Set<(m: boolean) => void>();
const musicListeners = new Set<(m: boolean) => void>();

vi.mock("../audio/sfx", () => ({
  isMuted: () => sfxMuted,
  setMuted: (m: boolean, spare?: unknown) => {
    log.push(`efeitos:${m}${spare ? "+poupa" : ""}`);
    sfxMuted = m;
    sfxListeners.forEach((cb) => cb(m));
  },
  onMuteChange: (cb: (m: boolean) => void) => (sfxListeners.add(cb), () => sfxListeners.delete(cb)),
  unlockAudio: () => undefined,
}));
vi.mock("../audio/musicMute", () => ({
  isMusicMuted: () => musicMuted,
  setMusicMuted: (m: boolean) => {
    log.push(`musica:${m}`);
    musicMuted = m;
    musicListeners.forEach((cb) => cb(m));
  },
  onMusicMuteChange: (cb: (m: boolean) => void) => (musicListeners.add(cb), () => musicListeners.delete(cb)),
}));
vi.mock("./uiSound", async (orig) => ({
  ...(await orig<typeof import("./uiSound")>()),
  playUiSound: (id: string) => (log.push(id), voice),
  playToggleSound: (on: boolean) => (log.push(on ? "ui_toggle_on" : "ui_toggle_off"), voice),
}));

const { MusicToggle, SfxToggle, musicLabel, sfxLabel, toggleMusic, toggleSfx } = await import("./SoundToggle");
const { uiSoundFor } = await import("./uiSound");

afterEach(() => {
  log.length = 0;
  sfxMuted = false;
  musicMuted = false;
  document.body.innerHTML = "";
});

describe("Efeitos sonoros (specs 019 e 021)", () => {
  it("rótulo", () => {
    expect(sfxLabel(false)).toBe("Efeitos sonoros: On");
    expect(sfxLabel(true)).toBe("Efeitos sonoros: Off");
    expect(sfxLabel(false, true)).toBe("Efeitos: On");
    expect(sfxLabel(true, true)).toBe("Efeitos: Off");
  });

  it("desligar toca o som antes do mudo e poupa ele; ligar toca depois de tirar o mudo", () => {
    toggleSfx();
    expect(log).toEqual(["ui_toggle_off", "efeitos:true+poupa"]);
    log.length = 0;
    toggleSfx();
    expect(log).toEqual(["efeitos:false", "ui_toggle_on"]);
  });

  it("não mexe na música", () => {
    toggleSfx();
    expect(musicMuted).toBe(false);
    expect(log.some((l) => l.startsWith("musica"))).toBe(false);
  });

  it("o botão segue o estado, mude onde mudar, e não toca o som global", () => {
    const t = SfxToggle();
    document.body.append(t.el);
    expect(t.el.textContent).toBe("Efeitos sonoros: On");
    expect(t.el.getAttribute("aria-pressed")).toBe("true");
    expect(t.el.dataset.sfx).toBe("off");
    expect(uiSoundFor(t.el)).toBeNull();
    toggleSfx();
    expect(t.el.textContent).toBe("Efeitos sonoros: Off");
    expect(t.el.getAttribute("aria-pressed")).toBe("false");
    t.destroy();
  });
});

describe("Música (spec 021)", () => {
  it("rótulo", () => {
    expect(musicLabel(false)).toBe("Música: On");
    expect(musicLabel(true)).toBe("Música: Off");
  });

  it("troca só a música e toca ligar/desligar", () => {
    toggleMusic();
    expect(log).toEqual(["musica:true", "ui_toggle_off"]);
    log.length = 0;
    toggleMusic();
    expect(log).toEqual(["musica:false", "ui_toggle_on"]);
    expect(sfxMuted).toBe(false);
  });

  it("com os efeitos desligados, troca em silêncio", () => {
    sfxMuted = true;
    toggleMusic();
    expect(log).toEqual(["musica:true"]);
  });

  it("o botão segue o estado e não toca o som global", () => {
    const t = MusicToggle();
    document.body.append(t.el);
    expect(t.el.textContent).toBe("Música: On");
    expect(uiSoundFor(t.el)).toBeNull();
    t.el.click();
    expect(t.el.textContent).toBe("Música: Off");
    expect(t.el.getAttribute("aria-pressed")).toBe("false");
    t.destroy();
    toggleMusic();
    expect(t.el.textContent).toBe("Música: Off");
  });
});

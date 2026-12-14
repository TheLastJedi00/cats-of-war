import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BattleMusic, LoopMusic, musicWanted, type AudioElementLike } from "./music";
import { setMusicMuted } from "./musicMute";
import { setMuted as setSfxMuted } from "./sfx";

/** Elemento de áudio falso: guarda volume, play/pause e quantas vezes tocou. */
function fakeAudio(opts: { refuse?: number } = {}) {
  let refuse = opts.refuse ?? 0;
  const el = {
    src: "",
    loop: false,
    preload: "",
    volume: 1,
    currentTime: 0,
    paused: true,
    plays: 0,
    released: false,
    play: vi.fn(() => {
      if (refuse > 0) {
        refuse--;
        return Promise.reject(new DOMException("autoplay", "NotAllowedError"));
      }
      el.paused = false;
      el.plays++;
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      el.paused = true;
    }),
    removeAttribute: vi.fn((name: string) => {
      if (name === "src") el.src = "";
    }),
    load: vi.fn(() => {
      el.released = el.src === "";
    }),
  };
  return el;
}

function setup(opts: { refuse?: number; muted?: boolean } = {}) {
  const el = fakeAudio(opts);
  let muted = opts.muted ?? false;
  const muteListeners = new Set<(m: boolean) => void>();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const gestures = new EventTarget();
  const music = new BattleMusic({
    src: "/battle.m4a",
    volume: 0.4,
    fadeInMs: 500,
    fadeOutMs: 2000,
    createAudio: () => el as AudioElementLike,
    isMuted: () => muted,
    onMuteChange: (cb) => {
      muteListeners.add(cb);
      return () => muteListeners.delete(cb);
    },
    doc,
    gestureTarget: gestures,
  });
  const setMuted = (m: boolean) => {
    muted = m;
    for (const cb of muteListeners) cb(m);
  };
  const setHidden = (hidden: boolean) => {
    doc.hidden = hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  return { el, music, setMuted, setHidden, gestures, muteListeners };
}

/** Deixa as promessas do play() resolverem. */
const flush = () => vi.advanceTimersByTimeAsync(0);

describe("musicWanted", () => {
  it("toca só na noite, enquanto a partida não acabou", () => {
    expect(musicWanted("prep", false)).toBe(false);
    expect(musicWanted("night", false)).toBe(true);
    expect(musicWanted("night", true)).toBe(false);
    expect(musicWanted("dawn", false)).toBe(false);
  });
});

describe("BattleMusic", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("já prepara o arquivo em loop ao abrir a partida, sem tocar", () => {
    const { el } = setup();
    expect(el.src).toBe("/battle.m4a");
    expect(el.loop).toBe(true);
    expect(el.preload).toBe("auto");
    expect(el.play).not.toHaveBeenCalled();
  });

  it("fica em silêncio no Anoitecendo e começa na noite com fade in", async () => {
    const { el, music } = setup();
    music.update("prep", false);
    expect(el.play).not.toHaveBeenCalled();

    music.update("night", false);
    await flush();
    expect(el.paused).toBe(false);
    expect(el.volume).toBe(0);
    await vi.advanceTimersByTimeAsync(250);
    expect(el.volume).toBeGreaterThan(0);
    expect(el.volume).toBeLessThan(0.4);
    await vi.advanceTimersByTimeAsync(300);
    expect(el.volume).toBeCloseTo(0.4);
  });

  it("chamar update todo quadro não reinicia a faixa", async () => {
    const { el, music } = setup();
    for (let i = 0; i < 30; i++) music.update("night", false);
    await flush();
    expect(el.play).toHaveBeenCalledTimes(1);
  });

  it("no amanhecer some com fade out e pausa", async () => {
    const { el, music } = setup();
    music.update("night", false);
    await vi.advanceTimersByTimeAsync(600);
    music.update("dawn", false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeLessThan(0.4);
    await vi.advanceTimersByTimeAsync(1100);
    expect(el.paused).toBe(true);
    expect(el.volume).toBe(0);
  });

  it("para também quando a partida acaba antes do amanhecer", async () => {
    const { el, music } = setup();
    music.update("night", false);
    await vi.advanceTimersByTimeAsync(600);
    music.update("night", true);
    await vi.advanceTimersByTimeAsync(2100);
    expect(el.paused).toBe(true);
  });

  it("mudo não toca, e reativar no meio da batalha volta a tocar", async () => {
    const { el, music, setMuted } = setup({ muted: true });
    music.update("night", false);
    await flush();
    expect(el.play).not.toHaveBeenCalled();

    setMuted(false);
    await vi.advanceTimersByTimeAsync(600);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeCloseTo(0.4);
  });

  it("silenciar no meio da batalha pausa na hora", async () => {
    const { el, music, setMuted } = setup();
    music.update("night", false);
    await vi.advanceTimersByTimeAsync(600);
    setMuted(true);
    expect(el.paused).toBe(true);
  });

  it("reativar o som depois do amanhecer não toca", async () => {
    const { el, music, setMuted } = setup({ muted: true });
    music.update("dawn", false);
    setMuted(false);
    await flush();
    expect(el.play).not.toHaveBeenCalled();
  });

  it("pausa em segundo plano e continua de onde parou ao voltar", async () => {
    const { el, music, setHidden } = setup();
    music.update("night", false);
    await vi.advanceTimersByTimeAsync(600);
    el.currentTime = 42;

    setHidden(true);
    expect(el.paused).toBe(true);
    setHidden(false);
    await flush();
    expect(el.paused).toBe(false);
    expect(el.currentTime).toBe(42);
  });

  it("se o navegador recusar o play, tenta de novo no próximo toque", async () => {
    const { el, music, gestures } = setup({ refuse: 1 });
    music.update("night", false);
    await flush();
    expect(el.paused).toBe(true);

    gestures.dispatchEvent(new Event("pointerdown"));
    await flush();
    expect(el.paused).toBe(false);
    expect(el.play).toHaveBeenCalledTimes(2);

    // O listener sai depois de usado.
    gestures.dispatchEvent(new Event("keydown"));
    await flush();
    expect(el.play).toHaveBeenCalledTimes(2);
  });

  it("destroy para, solta o arquivo e deixa de ouvir o mudo", async () => {
    const { el, music, muteListeners, setMuted } = setup();
    music.update("night", false);
    await flush();
    music.destroy();
    expect(el.paused).toBe(true);
    expect(el.released).toBe(true);
    expect(muteListeners.size).toBe(0);

    setMuted(false);
    music.update("night", false);
    await flush();
    expect(el.play).toHaveBeenCalledTimes(1);
  });

  it("sem suporte a áudio, não faz nada", () => {
    const music = new BattleMusic({ src: "/x.m4a", createAudio: () => null, isMuted: () => false, onMuteChange: () => () => {}, doc: null, gestureTarget: null });
    expect(() => {
      music.update("night", false);
      music.destroy();
    }).not.toThrow();
  });
});

describe("LoopMusic", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function loop(opts: { restartOnPlay?: boolean; muted?: boolean } = {}) {
    const el = fakeAudio();
    let muted = opts.muted ?? false;
    const muteListeners = new Set<(m: boolean) => void>();
    const music = new LoopMusic({
      src: "/menu.m4a",
      volume: 0.25,
      fadeInMs: 600,
      fadeOutMs: 1000,
      restartOnPlay: opts.restartOnPlay,
      createAudio: () => el as AudioElementLike,
      isMuted: () => muted,
      onMuteChange: (cb) => {
        muteListeners.add(cb);
        return () => muteListeners.delete(cb);
      },
      doc: null,
      gestureTarget: null,
    });
    const setMuted = (m: boolean) => {
      muted = m;
      for (const cb of muteListeners) cb(m);
    };
    return { el, music, setMuted };
  }

  it("setWanted(true) entra com fade in até o volume da faixa", async () => {
    const { el, music } = loop();
    music.setWanted(true);
    await flush();
    expect(el.paused).toBe(false);
    expect(el.volume).toBe(0);
    await vi.advanceTimersByTimeAsync(650);
    expect(el.volume).toBeCloseTo(0.25);
  });

  it("setWanted repetido não chama play de novo", async () => {
    const { el, music } = loop();
    music.setWanted(true);
    music.setWanted(true);
    await flush();
    music.setWanted(true);
    expect(el.play).toHaveBeenCalledTimes(1);
  });

  it("setWanted(false) sai com fade out e pausa", async () => {
    const { el, music } = loop();
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    music.setWanted(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeLessThan(0.25);
    await vi.advanceTimersByTimeAsync(600);
    expect(el.paused).toBe(true);
  });

  it("sem restartOnPlay, voltar a querer continua de onde parou", async () => {
    const { el, music } = loop();
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    el.currentTime = 30;
    music.setWanted(false);
    await vi.advanceTimersByTimeAsync(1100);
    music.setWanted(true);
    await flush();
    expect(el.currentTime).toBe(30);
  });

  it("com restartOnPlay, voltar a querer recomeça do início com fade in", async () => {
    const { el, music } = loop({ restartOnPlay: true });
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    el.currentTime = 30;
    music.setWanted(false);
    await vi.advanceTimersByTimeAsync(1100);
    music.setWanted(true);
    await flush();
    expect(el.currentTime).toBe(0);
    expect(el.paused).toBe(false);
    expect(el.volume).toBe(0);
    await vi.advanceTimersByTimeAsync(650);
    expect(el.volume).toBeCloseTo(0.25);
  });

  it("com restartOnPlay, voltar no meio do fade out também recomeça", async () => {
    const { el, music } = loop({ restartOnPlay: true });
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    el.currentTime = 30;
    music.setWanted(false);
    await vi.advanceTimersByTimeAsync(300);
    music.setWanted(true);
    await flush();
    expect(el.currentTime).toBe(0);
    expect(el.volume).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeCloseTo(0.25);
  });

  it("com restartOnPlay, mudo e volta do mudo continuam de onde parou", async () => {
    const { el, music, setMuted } = loop({ restartOnPlay: true });
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    el.currentTime = 30;
    setMuted(true);
    expect(el.paused).toBe(true);
    setMuted(false);
    await flush();
    expect(el.paused).toBe(false);
    expect(el.currentTime).toBe(30);
  });
});

describe("LoopMusic com o mudo padrão (spec 021)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setSfxMuted(false);
    setMusicMuted(false);
  });
  afterEach(() => {
    setSfxMuted(false);
    setMusicMuted(false);
    vi.useRealTimers();
  });

  function defaults() {
    const el = fakeAudio();
    const music = new LoopMusic({ src: "/menu.m4a", volume: 0.25, createAudio: () => el as AudioElementLike, doc: null, gestureTarget: null });
    return { el, music };
  }

  it("desligar a Música pausa, e ligar de novo volta", async () => {
    const { el, music } = defaults();
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    expect(el.paused).toBe(false);
    setMusicMuted(true);
    expect(el.paused).toBe(true);
    setMusicMuted(false);
    await flush();
    expect(el.paused).toBe(false);
    music.destroy();
  });

  it("desligar os Efeitos não mexe na música", async () => {
    const { el, music } = defaults();
    music.setWanted(true);
    await vi.advanceTimersByTimeAsync(650);
    setSfxMuted(true);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeCloseTo(0.25);
    music.destroy();
  });

  it("com a Música desligada, não começa a tocar", async () => {
    setMusicMuted(true);
    const { el, music } = defaults();
    music.setWanted(true);
    await flush();
    expect(el.play).not.toHaveBeenCalled();
    music.destroy();
  });
});

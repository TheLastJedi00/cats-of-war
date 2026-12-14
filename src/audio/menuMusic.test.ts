import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindMenuMusic, menuMusicWanted } from "./menuMusic";
import type { AudioElementLike } from "./music";

/** Elemento de áudio falso, como em music.test.ts. */
function fakeAudio(refuse = 0) {
  const el = {
    src: "",
    loop: false,
    preload: "",
    volume: 1,
    currentTime: 0,
    paused: true,
    play: vi.fn(() => {
      if (refuse > 0) {
        refuse--;
        return Promise.reject(new DOMException("autoplay", "NotAllowedError"));
      }
      el.paused = false;
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      el.paused = true;
    }),
    removeAttribute: vi.fn(),
    load: vi.fn(),
  };
  return el;
}

function setup(opts: { path?: string; refuse?: number; muted?: boolean } = {}) {
  const el = fakeAudio(opts.refuse);
  let path = opts.path ?? "/login";
  let muted = opts.muted ?? false;
  const muteListeners = new Set<(m: boolean) => void>();
  const routeTarget = new EventTarget();
  const gestures = new EventTarget();
  const unbind = bindMenuMusic({
    src: "/menu.m4a",
    createAudio: () => el as AudioElementLike,
    isMuted: () => muted,
    onMuteChange: (cb) => {
      muteListeners.add(cb);
      return () => muteListeners.delete(cb);
    },
    doc: null,
    gestureTarget: gestures,
    routeTarget,
    currentPath: () => path,
  });
  const go = (next: string) => {
    path = next;
    routeTarget.dispatchEvent(new Event("hashchange"));
  };
  const setMuted = (m: boolean) => {
    muted = m;
    for (const cb of muteListeners) cb(m);
  };
  return { el, go, setMuted, gestures, unbind, muteListeners };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("menuMusicWanted", () => {
  it("toca no login, nos menus e no lobby", () => {
    for (const p of ["/login", "/verify", "/auth/callback", "/menu", "/play", "/lobby", "/dex", "/dex/gatos", "/dex/mobs"]) {
      expect(menuMusicWanted(p), p).toBe(true);
    }
  });

  it("não toca na partida, no treino, nas telas de desenvolvimento nem em rota desconhecida", () => {
    for (const p of ["/match", "/training", "/ui", "/og", "/sons", "/", "/qualquer"]) {
      expect(menuMusicWanted(p), p).toBe(false);
    }
  });
});

describe("bindMenuMusic", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("abre no login e toca a faixa em loop a 25%", async () => {
    const { el } = setup();
    await flush();
    expect(el.src).toBe("/menu.m4a");
    expect(el.loop).toBe(true);
    expect(el.paused).toBe(false);
    await vi.advanceTimersByTimeAsync(650);
    expect(el.volume).toBeCloseTo(0.25);
  });

  it("trocar entre menus não recomeça a faixa", async () => {
    const { el, go } = setup();
    await vi.advanceTimersByTimeAsync(650);
    el.currentTime = 20;
    for (const p of ["/menu", "/dex", "/dex/gatos", "/play", "/lobby"]) go(p);
    await flush();
    expect(el.play).toHaveBeenCalledTimes(1);
    expect(el.currentTime).toBe(20);
    expect(el.volume).toBeCloseTo(0.25);
  });

  it("ir para a partida faz fade out de 1 s e pausa", async () => {
    const { el, go } = setup({ path: "/lobby" });
    await vi.advanceTimersByTimeAsync(650);
    go("/match");
    await vi.advanceTimersByTimeAsync(500);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeLessThan(0.25);
    await vi.advanceTimersByTimeAsync(600);
    expect(el.paused).toBe(true);
  });

  it("o treino também fica em silêncio", async () => {
    const { el, go } = setup({ path: "/menu" });
    await vi.advanceTimersByTimeAsync(650);
    go("/training");
    await vi.advanceTimersByTimeAsync(1100);
    expect(el.paused).toBe(true);
  });

  it("abrir direto na partida não toca", async () => {
    const { el } = setup({ path: "/match" });
    await flush();
    expect(el.play).not.toHaveBeenCalled();
  });

  it("voltar da partida para o menu recomeça do início com fade in", async () => {
    const { el, go } = setup({ path: "/lobby" });
    await vi.advanceTimersByTimeAsync(650);
    el.currentTime = 50;
    go("/match");
    await vi.advanceTimersByTimeAsync(1100);
    go("/menu");
    await flush();
    expect(el.paused).toBe(false);
    expect(el.currentTime).toBe(0);
    expect(el.volume).toBe(0);
    await vi.advanceTimersByTimeAsync(650);
    expect(el.volume).toBeCloseTo(0.25);
  });

  it("mudo não toca, e reativar no menu volta a tocar", async () => {
    const { el, setMuted } = setup({ path: "/menu", muted: true });
    await flush();
    expect(el.play).not.toHaveBeenCalled();
    setMuted(false);
    await flush();
    expect(el.paused).toBe(false);
  });

  it("no login sem gesto o navegador recusa, e toca no primeiro toque", async () => {
    const { el, gestures } = setup({ refuse: 1 });
    await flush();
    expect(el.paused).toBe(true);
    gestures.dispatchEvent(new Event("pointerdown"));
    await flush();
    expect(el.paused).toBe(false);
  });

  it("desligar para a música e deixa de ouvir as rotas e o mudo", async () => {
    const { el, go, unbind, muteListeners } = setup({ path: "/menu" });
    await flush();
    unbind();
    expect(el.paused).toBe(true);
    expect(muteListeners.size).toBe(0);
    go("/lobby");
    await flush();
    expect(el.play).toHaveBeenCalledTimes(1);
  });
});

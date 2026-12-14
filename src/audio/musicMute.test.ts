import { describe, expect, it, vi } from "vitest";
import { MUSIC_MUTE_STORAGE_KEY, MusicMute } from "./musicMute";
import { MUTE_STORAGE_KEY } from "./sfx";

function memoryStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("MusicMute (spec 021)", () => {
  it("começa ligada sem nada salvo", () => {
    expect(new MusicMute({ storage: memoryStorage() }).muted).toBe(false);
  });

  it("lê a própria chave", () => {
    expect(new MusicMute({ storage: memoryStorage({ [MUSIC_MUTE_STORAGE_KEY]: "1" }) }).muted).toBe(true);
    expect(new MusicMute({ storage: memoryStorage({ [MUSIC_MUTE_STORAGE_KEY]: "0", [MUTE_STORAGE_KEY]: "1" }) }).muted).toBe(false);
  });

  it("migra: sem a chave da música, copia o Som de hoje", () => {
    expect(new MusicMute({ storage: memoryStorage({ [MUTE_STORAGE_KEY]: "1" }) }).muted).toBe(true);
    expect(new MusicMute({ storage: memoryStorage({ [MUTE_STORAGE_KEY]: "0" }) }).muted).toBe(false);
  });

  it("salva na chave da música, sem mexer na dos efeitos", () => {
    const storage = memoryStorage({ [MUTE_STORAGE_KEY]: "0" });
    const m = new MusicMute({ storage });
    m.setMuted(true);
    expect(m.muted).toBe(true);
    expect(storage.data.get(MUSIC_MUTE_STORAGE_KEY)).toBe("1");
    expect(storage.data.get(MUTE_STORAGE_KEY)).toBe("0");
    m.setMuted(false);
    expect(storage.data.get(MUSIC_MUTE_STORAGE_KEY)).toBe("0");
  });

  it("avisa os ouvintes só quando muda, e para de avisar ao sair", () => {
    const m = new MusicMute({ storage: memoryStorage() });
    const cb = vi.fn();
    const off = m.onChange(cb);
    m.setMuted(true);
    m.setMuted(true);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith(true);
    off();
    m.setMuted(false);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("sem storage (ou storage que falha) funciona em memória", () => {
    const m = new MusicMute({ storage: null });
    m.setMuted(true);
    expect(m.muted).toBe(true);
    const broken = {
      getItem: () => {
        throw new Error("x");
      },
      setItem: () => {
        throw new Error("x");
      },
    };
    const b = new MusicMute({ storage: broken });
    expect(b.muted).toBe(false);
    b.setMuted(true);
    expect(b.muted).toBe(true);
  });
});

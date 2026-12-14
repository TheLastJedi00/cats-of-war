/** Relógio que para durante a pausa (spec 018): a noite solo não avança com o menu ☰ aberto. */
export interface PausableClock {
  now(): number;
  pause(): void;
  resume(): void;
  readonly paused: boolean;
}

export function pausableClock(base: () => number = Date.now): PausableClock {
  let offset = 0;
  let pausedAt: number | null = null;
  return {
    now: () => (pausedAt ?? base()) - offset,
    pause() {
      if (pausedAt === null) pausedAt = base();
    },
    resume() {
      if (pausedAt === null) return;
      offset += base() - pausedAt;
      pausedAt = null;
    },
    get paused() {
      return pausedAt !== null;
    },
  };
}

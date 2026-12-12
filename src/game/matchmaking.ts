/**
 * Busca de partida SIMULADA (spec 002). Multiplayer de verdade fica para outra spec:
 * quando vier, troca-se esta implementação mantendo a mesma forma (onTick/onFound/cancel).
 */

export const MIN_SEARCH_MS = 3000;
export const MAX_SEARCH_MS = 6000;

export function searchDuration(random: () => number = Math.random): number {
  return Math.round(MIN_SEARCH_MS + random() * (MAX_SEARCH_MS - MIN_SEARCH_MS));
}

export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export interface FakeSearchOptions {
  duration?: number;
  onTick: (elapsedMs: number) => void;
  onFound: () => void;
}

export function startFakeSearch(o: FakeSearchOptions): { cancel(): void } {
  const duration = o.duration ?? searchDuration();
  let elapsed = 0;
  o.onTick(0);
  const tick = setInterval(() => {
    elapsed += 1000;
    if (elapsed < duration) o.onTick(elapsed);
  }, 1000);
  const done = setTimeout(() => {
    clearInterval(tick);
    o.onFound();
  }, duration);
  return {
    cancel() {
      clearInterval(tick);
      clearTimeout(done);
    },
  };
}

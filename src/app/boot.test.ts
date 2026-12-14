import { afterEach, describe, expect, it, vi } from "vitest";
import { BOOT_TIMEOUT_MS, bootScreen, waitAtMost } from "./boot";

afterEach(() => vi.useRealTimers());

describe("waitAtMost", () => {
  it("segue assim que a sessão termina de carregar", async () => {
    await expect(waitAtMost(Promise.resolve(), 1000)).resolves.toBe("ready");
  });

  it("restauração lenta: segue depois do limite com o que tiver", async () => {
    vi.useFakeTimers();
    const pending = waitAtMost(new Promise<void>(() => {}), BOOT_TIMEOUT_MS);
    vi.advanceTimersByTime(BOOT_TIMEOUT_MS);
    await expect(pending).resolves.toBe("timeout");
  });

  it("erro ao restaurar não prende o jogo no carregamento", async () => {
    await expect(waitAtMost(Promise.reject(new Error("x")), 1000)).resolves.toBe("ready");
  });

  it("o limite é de 8 s", () => {
    expect(BOOT_TIMEOUT_MS).toBe(8000);
  });
});

describe("bootScreen", () => {
  it("mostra o carregamento no lugar da tela vazia", () => {
    const root = document.createElement("div");
    bootScreen(root);
    expect(root.querySelector(".loader")).not.toBeNull();
    expect(root.textContent).toContain("Abrindo a casa");
  });
});

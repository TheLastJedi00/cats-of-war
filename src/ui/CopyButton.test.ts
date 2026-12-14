import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COPIED_MS, CopyButton } from "./CopyButton";

const label = (b: HTMLElement) => b.querySelector(".btn__label")!.textContent;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("CopyButton (spec 022)", () => {
  it("copia o texto e mostra Copiado por 1,6 s", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const b = CopyButton({ text: () => "gato1", ariaLabel: "Copiar nickname" });
    expect(label(b)).toBe("Copiar");
    expect(b.getAttribute("aria-label")).toBe("Copiar nickname");
    b.click();
    await vi.waitFor(() => expect(label(b)).toBe("Copiado"));
    expect(writeText).toHaveBeenCalledWith("gato1");
    expect(COPIED_MS).toBe(1600);
    vi.advanceTimersByTime(COPIED_MS);
    expect(label(b)).toBe("Copiar");
  });

  it("sem área de transferência: pede para selecionar", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("negado")) } });
    const b = CopyButton({ text: () => "KTZQ", fallback: "Selecione o código" });
    b.click();
    await vi.waitFor(() => expect(label(b)).toBe("Selecione o código"));
    vi.advanceTimersByTime(COPIED_MS);
    expect(label(b)).toBe("Copiar");
  });
});

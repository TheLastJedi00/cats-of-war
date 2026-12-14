import { afterEach, describe, expect, it, vi } from "vitest";
import { LogoutButton } from "./LogoutButton";

const dialog = () => document.querySelector<HTMLElement>(".logout-confirm");
const btnIn = (root: ParentNode, text: string) => [...root.querySelectorAll("button")].find((b) => b.textContent === text)!;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("LogoutButton (spec 018)", () => {
  it("é um botão vermelho Sair da conta, com ícone", () => {
    const el = LogoutButton({ onConfirm: vi.fn() });
    expect(el.textContent).toBe("Sair da conta");
    expect(el.classList.contains("btn--danger")).toBe(true);
    expect(el.querySelector(".icon--logout")).not.toBeNull();
  });

  it("pede confirmação antes de sair", () => {
    const onConfirm = vi.fn();
    const el = LogoutButton({ onConfirm });
    document.body.append(el);
    el.click();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
    expect(dialog()!.textContent).toContain("Sair da conta?");
  });

  it("o foco começa no Cancelar, para um Enter sem querer não sair", async () => {
    const el = LogoutButton({ onConfirm: vi.fn() });
    document.body.append(el);
    el.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.activeElement?.textContent).toBe("Cancelar");
  });

  it("confirmar sai", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const el = LogoutButton({ onConfirm });
    document.body.append(el);
    el.click();
    const confirm = btnIn(dialog()!, "Sair da conta");
    expect(confirm.classList.contains("btn--danger")).toBe(true);
    confirm.click();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cancelar (ou Esc) fecha e não sai", () => {
    const onConfirm = vi.fn();
    const el = LogoutButton({ onConfirm });
    document.body.append(el);
    el.click();
    btnIn(dialog()!, "Cancelar").click();
    expect(dialog()).toBeNull();
    el.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(dialog()).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from "vitest";
import { requestPersistentStorage } from "./storage";

describe("requestPersistentStorage", () => {
  it("pede armazenamento persistente quando ainda não tem", async () => {
    const persist = vi.fn().mockResolvedValue(true);
    expect(await requestPersistentStorage({ persisted: async () => false, persist })).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });

  it("não pede de novo se já é persistente", async () => {
    const persist = vi.fn();
    expect(await requestPersistentStorage({ persisted: async () => true, persist })).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it("navegador sem a API ou que recusa: segue sem erro", async () => {
    expect(await requestPersistentStorage(undefined)).toBe(false);
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => false })).toBe(false);
    expect(await requestPersistentStorage({ persisted: () => Promise.reject(new Error("x")), persist: vi.fn() })).toBe(false);
  });
});

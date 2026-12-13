import { describe, expect, it } from "vitest";
import { EMULATOR_PROJECT_ID, resolveFirebaseConfig } from "./firebase.config";

const real = {
  VITE_FIREBASE_API_KEY: "key",
  VITE_FIREBASE_PROJECT_ID: "cats-of-war",
  VITE_FIREBASE_DATABASE_URL: "https://cats-of-war-default-rtdb.firebaseio.com",
  VITE_FIREBASE_APP_ID: "app",
};

describe("resolveFirebaseConfig", () => {
  it("usa o projeto real com as variáveis preenchidas", () => {
    const cfg = resolveFirebaseConfig({ ...real, DEV: true });
    expect(cfg?.useEmulators).toBe(false);
    expect(cfg?.options.projectId).toBe("cats-of-war");
    expect(cfg?.options.authDomain).toBe("cats-of-war.firebaseapp.com");
  });

  it("devolve null sem as variáveis obrigatórias", () => {
    expect(resolveFirebaseConfig({ DEV: true })).toBeNull();
    expect(resolveFirebaseConfig({ ...real, VITE_FIREBASE_DATABASE_URL: "" })).toBeNull();
  });

  it("nos emuladores usa um projeto demo, sem tocar no real", () => {
    const cfg = resolveFirebaseConfig({ ...real, DEV: true, VITE_USE_EMULATORS: "true" });
    expect(cfg?.useEmulators).toBe(true);
    expect(cfg?.options.projectId).toBe(EMULATOR_PROJECT_ID);
    expect(cfg?.options.databaseURL).toContain("127.0.0.1:9000");
    expect(cfg?.options.databaseURL).toContain(`ns=${EMULATOR_PROJECT_ID}-default-rtdb`);
  });

  it("emuladores funcionam mesmo sem a configuração real", () => {
    expect(resolveFirebaseConfig({ DEV: true, VITE_USE_EMULATORS: "true" })).not.toBeNull();
  });

  it("ignora emuladores e sessão por aba fora de dev", () => {
    const cfg = resolveFirebaseConfig({ ...real, DEV: false, VITE_USE_EMULATORS: "true", VITE_AUTH_PER_TAB: "true" });
    expect(cfg?.useEmulators).toBe(false);
    expect(cfg?.perTab).toBe(false);
    expect(cfg?.options.projectId).toBe("cats-of-war");
  });

  it("liga a sessão por aba em dev", () => {
    expect(resolveFirebaseConfig({ ...real, DEV: true, VITE_AUTH_PER_TAB: "true" })?.perTab).toBe(true);
    expect(resolveFirebaseConfig({ ...real, DEV: true })?.perTab).toBe(false);
  });
});

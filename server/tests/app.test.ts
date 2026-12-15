import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyIdToken = vi.fn();
const isFirebaseConfigured = vi.fn(() => true);

vi.mock("../src/firebase.js", () => ({
  getAdminAuth: () => ({ verifyIdToken }),
  isFirebaseConfigured: () => isFirebaseConfigured(),
}));

import app from "../src/app.js";

describe("cats-of-war-api", () => {
  beforeEach(() => {
    verifyIdToken.mockReset();
    isFirebaseConfigured.mockReturnValue(true);
  });

  it("GET /health retorna 200 com status da API", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      service: "cats-of-war-api",
      firebaseConfigured: true,
    });
    expect(typeof res.body.time).toBe("string");
  });

  it("GET /api/health retorna 200 com status da API", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe("cats-of-war-api");
  });

  it("GET /api/me sem token retorna 401 missing_token", async () => {
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "missing_token" });
  });

  it("GET /api/me com token valido retorna dados do usuario", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "gato-uid-1",
      email: "gato1@cats.test",
      email_verified: true,
    });

    const res = await request(app)
      .get("/api/me")
      .set("Authorization", "Bearer token-valido");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      user: { uid: "gato-uid-1", email: "gato1@cats.test" },
    });
  });

  it("libera CORS para localhost:4200 e cats-of-war.web.app e bloqueia origem desconhecida", async () => {
    const okDev = await request(app).get("/api/health").set("Origin", "http://localhost:4200");
    expect(okDev.headers["access-control-allow-origin"]).toBe("http://localhost:4200");

    const okProd = await request(app).get("/api/health").set("Origin", "https://cats-of-war.web.app");
    expect(okProd.headers["access-control-allow-origin"]).toBe("https://cats-of-war.web.app");

    const blocked = await request(app).get("/api/health").set("Origin", "https://evil.example.com");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("retorna 404 not_found para rota inexistente", async () => {
    const res = await request(app).get("/api/nao-existe");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "not_found" });
  });
});

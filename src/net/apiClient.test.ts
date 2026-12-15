import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient, normalizeBaseUrl } from "./apiClient";

function mockResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("apiClient", () => {
  it("normaliza a URL base removendo barras finais", () => {
    expect(normalizeBaseUrl("https://cats-of-war-api.vercel.app///")).toBe(
      "https://cats-of-war-api.vercel.app"
    );
    expect(normalizeBaseUrl("  http://localhost:3000/  ")).toBe("http://localhost:3000");
    expect(normalizeBaseUrl(undefined)).toBe("");
  });

  it("falha com api_not_configured quando VITE_API_URL esta vazia", async () => {
    const client = createApiClient({
      baseUrl: "",
      getToken: async () => null,
      fetchImpl: vi.fn(),
    });

    await expect(client.checkApiHealth()).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      code: "api_not_configured",
    });
  });

  it("faz GET /api/health na URL configurada", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      mockResponse(200, {
        ok: true,
        service: "cats-of-war-api",
        firebaseConfigured: true,
        time: "2026-12-15T00:00:00.000Z",
      })
    );
    const client = createApiClient({
      baseUrl: "https://cats-of-war-api.vercel.app/",
      getToken: async () => null,
      fetchImpl,
    });

    const data = await client.checkApiHealth();

    expect(fetchImpl).toHaveBeenCalledWith("https://cats-of-war-api.vercel.app/api/health", {
      method: "GET",
      headers: {},
      body: undefined,
      signal: undefined,
    });
    expect(data.ok).toBe(true);
    expect(data.firebaseConfigured).toBe(true);
  });

  it("envia Authorization Bearer quando auth: true", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      mockResponse(200, { ok: true, user: { uid: "u1", email: "gato1@cats.test" } })
    );
    const client = createApiClient({
      baseUrl: "http://localhost:3000",
      getToken: async () => "id-token-123",
      fetchImpl,
    });

    const res = await client.apiFetch<{ ok: boolean }>("/api/me", { auth: true });

    expect(res.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith("http://localhost:3000/api/me", {
      method: "GET",
      headers: { Authorization: "Bearer id-token-123" },
      body: undefined,
      signal: undefined,
    });
  });

  it("falha com not_authenticated quando auth: true e nao ha token", async () => {
    const fetchImpl = vi.fn();
    const client = createApiClient({
      baseUrl: "http://localhost:3000",
      getToken: async () => null,
      fetchImpl,
    });

    await expect(client.apiFetch("/api/me", { auth: true })).rejects.toMatchObject({
      status: 401,
      code: "not_authenticated",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("propaga ApiError com codigo retornado pelo servidor em respostas 4xx/5xx", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      mockResponse(403, { error: "email_not_verified" })
    );
    const client = createApiClient({
      baseUrl: "http://localhost:3000",
      getToken: async () => "tok",
      fetchImpl,
    });

    await expect(client.apiFetch("/api/me", { auth: true })).rejects.toBeInstanceOf(ApiError);
    fetchImpl.mockResolvedValueOnce(mockResponse(403, { error: "email_not_verified" }));
    await expect(client.apiFetch("/api/me", { auth: true })).rejects.toMatchObject({
      status: 403,
      code: "email_not_verified",
    });
  });
});

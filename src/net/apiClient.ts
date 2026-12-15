import { firebase } from "../firebase";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiFetchOptions {
  method?: "GET" | "POST";
  body?: unknown;
  /** Quando true, envia Authorization: Bearer <Firebase ID Token>. */
  auth?: boolean;
  signal?: AbortSignal;
}

export interface ApiClientConfig {
  baseUrl: string | undefined;
  getToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export interface ApiHealthResponse {
  ok: boolean;
  service: string;
  firebaseConfigured: boolean;
  time: string;
}

export function normalizeBaseUrl(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/\/+$/, "");
}

export function createApiClient(config: ApiClientConfig) {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const fetchFn = config.fetchImpl ?? fetch;

  async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
    if (!baseUrl) {
      throw new ApiError(0, "api_not_configured", "VITE_API_URL nao configurada.");
    }

    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const headers: Record<string, string> = {};

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    if (options.auth) {
      const token = await config.getToken();
      if (!token) {
        throw new ApiError(401, "not_authenticated", "Usuario nao autenticado.");
      }
      headers["Authorization"] = `Bearer ${token}`;
    }

    const res = await fetchFn(`${baseUrl}${normalizedPath}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const code = typeof data?.error === "string" ? data.error : `http_${res.status}`;
      throw new ApiError(res.status, code);
    }

    return data as T;
  }

  function checkApiHealth(signal?: AbortSignal): Promise<ApiHealthResponse> {
    return apiFetch<ApiHealthResponse>("/api/health", { signal });
  }

  return { baseUrl, apiFetch, checkApiHealth };
}

const defaultClient = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL,
  async getToken() {
    const user = firebase?.auth.currentUser;
    if (!user) return null;
    return user.getIdToken();
  },
});

export const apiBaseUrl = defaultClient.baseUrl;
export const apiFetch = defaultClient.apiFetch;
export const checkApiHealth = defaultClient.checkApiHealth;

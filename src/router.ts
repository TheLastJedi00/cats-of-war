/** Hash router mínimo: `#/rota?chave=valor`. */

export interface Route {
  path: string;
  params: URLSearchParams;
}

/** Uma tela recebe o container e os parâmetros e devolve uma função de limpeza (opcional). */
export type Screen = (root: HTMLElement, route: Route) => void | (() => void) | Promise<void | (() => void)>;

/** Decide para onde ir antes de montar a tela. Devolve outro path para redirecionar, ou null. */
export type Guard = (path: string) => string | null;

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#/, "");
  const [rawPath, query = ""] = clean.split("?");
  const path = "/" + (rawPath ?? "").replace(/^\/+|\/+$/g, "");
  return { path, params: new URLSearchParams(query) };
}

export function buildHash(path: string, params?: Record<string, string>): string {
  const q = params ? new URLSearchParams(params).toString() : "";
  return "#" + path + (q ? "?" + q : "");
}

export function navigate(path: string, params?: Record<string, string>): void {
  const next = buildHash(path, params);
  if (location.hash === next) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = next;
}

export class Router {
  private cleanup: (() => void) | null = null;
  private renderId = 0;

  constructor(
    private root: HTMLElement,
    private routes: Record<string, Screen>,
    /** Destino de `/` e de rotas desconhecidas; função quando depende do estado (ex.: login). */
    private fallback: string | (() => string),
    private guard: Guard = () => null,
  ) {}

  start(): void {
    window.addEventListener("hashchange", () => void this.render());
    void this.render();
  }

  private home(): string {
    return typeof this.fallback === "function" ? this.fallback() : this.fallback;
  }

  async render(): Promise<void> {
    const route = parseHash(location.hash);
    const known = route.path in this.routes;
    const redirect = known ? this.guard(route.path) : this.home();
    if (redirect && redirect !== route.path) {
      location.replace(buildHash(redirect));
      return;
    }

    const id = ++this.renderId;
    this.cleanup?.();
    this.cleanup = null;
    this.root.replaceChildren();
    this.root.dataset.route = route.path.slice(1) || "root";

    const result = await this.routes[route.path](this.root, route);
    if (id !== this.renderId) {
      if (typeof result === "function") result();
      return;
    }
    if (typeof result === "function") this.cleanup = result;
  }
}

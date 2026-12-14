/**
 * Instalar o jogo como app pelo navegador (spec 012). Chrome, Edge e Android avisam com
 * `beforeinstallprompt`, que é guardado para o item "Instalar app" do menu abrir o pedido
 * nativo. No iPhone/iPad não existe pedido: o menu mostra o passo a passo do Safari.
 */

export type InstallState = "hidden" | "prompt" | "ios-guide";

export interface InstallEnv {
  /** Já está rodando como app instalado (tela cheia / standalone). */
  standalone: boolean;
  /** Dentro do APK (Capacitor). */
  capacitor: boolean;
  /** O navegador entregou o pedido nativo. */
  hasPrompt: boolean;
  ios: boolean;
  /** Acabou de instalar nesta sessão. */
  installed: boolean;
}

export function installState(e: InstallEnv): InstallState {
  if (e.standalone || e.capacitor || e.installed) return "hidden";
  if (e.hasPrompt) return "prompt";
  return e.ios ? "ios-guide" : "hidden";
}

/** iPhone, iPad ou iPad com iPadOS (que diz ser Mac, mas tem toque). */
export function isIos(ua: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Env = Pick<InstallEnv, "standalone" | "capacitor" | "ios">;

export interface StandaloneInput {
  /** `display-mode: standalone`. */
  standaloneMode: boolean;
  /** `display-mode: fullscreen`: vale para o app instalado (o manifesto pede tela cheia) e para a tela cheia do navegador. */
  fullscreenMode: boolean;
  /** `navigator.standalone` do Safari (app na Tela de Início). */
  iosStandalone: boolean;
  /** A página pediu tela cheia (`document.fullscreenElement`). */
  pageFullscreen: boolean;
}

/**
 * Roda como app instalado? A tela cheia ligada pelo botão Tela cheia também liga
 * `display-mode: fullscreen`, então ela só conta quando não foi a página que pediu
 * (spec 015: o botão sumia do menu depois de ligar a tela cheia no treino).
 */
export function isStandalone(e: StandaloneInput): boolean {
  return e.standaloneMode || e.iosStandalone || (e.fullscreenMode && !e.pageFullscreen);
}

/** Ambiente do navegador atual. */
export function browserEnv(): Env {
  const mm = (q: string) => typeof matchMedia === "function" && matchMedia(q).matches;
  const nav = navigator as Navigator & { standalone?: boolean };
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return {
    standalone: isStandalone({
      standaloneMode: mm("(display-mode: standalone)"),
      fullscreenMode: mm("(display-mode: fullscreen)"),
      iosStandalone: nav.standalone === true,
      pageFullscreen: typeof document !== "undefined" && document.fullscreenElement != null,
    }),
    capacitor: cap?.isNativePlatform?.() === true,
    ios: isIos(nav.userAgent, nav.maxTouchPoints ?? 0),
  };
}

export class InstallPrompt {
  private deferred: BeforeInstallPromptEvent | null = null;
  private installed = false;
  private readonly listeners = new Set<(s: InstallState) => void>();

  constructor(
    target: EventTarget,
    private readonly env: () => Env = browserEnv,
  ) {
    target.addEventListener("beforeinstallprompt", (e) => {
      // Segura o mini-banner do Chrome: quem pede é o item do menu.
      e.preventDefault();
      this.deferred = e as BeforeInstallPromptEvent;
      this.emit();
    });
    target.addEventListener("appinstalled", () => {
      this.installed = true;
      this.deferred = null;
      this.emit();
    });
  }

  get state(): InstallState {
    return installState({ ...this.env(), hasPrompt: this.deferred !== null, installed: this.installed });
  }

  onChange(cb: (s: InstallState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Abre o pedido nativo. O evento só vale uma vez. */
  async prompt(): Promise<"accepted" | "dismissed" | null> {
    const ev = this.deferred;
    if (!ev) return null;
    this.deferred = null;
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    this.emit();
    return outcome;
  }

  private emit(): void {
    const s = this.state;
    for (const cb of this.listeners) cb(s);
  }
}

/** Instância do app, criada no main.ts antes de qualquer tela (o evento chega cedo). */
export let install: InstallPrompt | null = null;
export function bindInstall(): InstallPrompt {
  install ??= new InstallPrompt(window);
  return install;
}

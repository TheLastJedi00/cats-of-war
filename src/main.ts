import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/screens.css";
import "./styles/dex.css";
import { BOOT_TIMEOUT_MS, bootScreen, waitAtMost } from "./app/boot";
import { bindInstall } from "./app/install";
import { requestPersistentStorage } from "./app/storage";
import { bindMenuMusic } from "./audio/menuMusic";
import { bindAudioUnlock } from "./audio/sfx";
import { auth } from "./auth";
import { authGuard, homeFor } from "./auth/guard";
import { parseHash, Router, type Screen } from "./router";
import { callbackScreen } from "./screens/callback";
import { dexScreen } from "./screens/dex";
import { dexCatsScreen } from "./screens/dexCats";
import { dexMobsScreen } from "./screens/dexMobs";
import { lobbyScreen } from "./screens/lobby";
import { matchScreen } from "./screens/match";
import { loginScreen } from "./screens/login";
import { menuScreen } from "./screens/menu";
import { pickScreen } from "./screens/pick";
import { playScreen } from "./screens/play";
import { trainingScreen } from "./screens/training";
import { usernameScreen } from "./screens/username";
import { verifyScreen } from "./screens/verify";
import { friendsScreen } from "./screens/friends";
import { acceptInvite } from "./screens/acceptInvite";
import { bindPresence, friends } from "./social";
import { mountInviteToast } from "./ui/InviteToast";
import { bindKeyboardFocus } from "./ui/keyboardFocus";
import { bindUiSounds } from "./ui/uiSound";
import { mountFullscreenFab } from "./ui/FullscreenFab";
import { mountFullscreenInvite } from "./ui/FullscreenInvite";
import { mountRotateOverlay } from "./ui/RotateOverlay";
import { mountSkyline } from "./ui/skyline";

mountSkyline();
bindAudioUnlock();
// Música do menu do login até a praça; some na partida e no treino (spec 020).
bindMenuMusic();
// Todo botão de menu toca um som, e as setas tocam o cursor (spec 019).
bindUiSounds();
// O beforeinstallprompt chega cedo: guarda antes de qualquer tela (spec 012).
bindInstall();
// O jogo é deitado: no celular em pé, um aviso cobre todas as telas (spec 012).
mountRotateOverlay();
// Depois do aviso de girar, o convite para tela cheia (spec 015).
mountFullscreenInvite();
// Fora da tela cheia, um botão em destaque em todas as telas (spec 016).
mountFullscreenFab();
// Celular deitado: o campo em foco sobe acima do teclado virtual (spec 014).
bindKeyboardFocus();

const routes: Record<string, Screen> = {
  "/login": loginScreen,
  "/verify": verifyScreen,
  "/username": usernameScreen,
  "/auth/callback": callbackScreen,
  "/menu": menuScreen,
  "/play": playScreen,
  "/pick": pickScreen,
  "/lobby": lobbyScreen,
  "/training": trainingScreen,
  "/match": matchScreen,
  "/dex": dexScreen,
  "/dex/gatos": dexCatsScreen,
  "/dex/mobs": dexMobsScreen,
  "/friends": friendsScreen,
};

if (import.meta.env.DEV) {
  routes["/ui"] = async (root, route) => {
    await import("./styles/styleguide.css");
    const { styleguideScreen } = await import("./screens/styleguide");
    return styleguideScreen(root, route);
  };
  routes["/og"] = async (root, route) => {
    const { ogScreen } = await import("./screens/og");
    return ogScreen(root, route);
  };
  routes["/sons"] = async (root, route) => {
    const { soundsScreen } = await import("./screens/sounds");
    return soundsScreen(root, route);
  };
}

async function start(): Promise<void> {
  const app = document.querySelector<HTMLElement>("#app")!;
  // Restaurar a sessão é local, mas pode demorar: carregamento no lugar da tela vazia,
  // e depois de 8 s segue com o que tiver (a guarda corrige quando a sessão chegar).
  if (auth) {
    bootScreen(app);
    await waitAtMost(auth.init(), BOOT_TIMEOUT_MS);
  }
  const status = () => auth?.status() ?? "anon";
  const guard = (path: string) => authGuard(path, status());
  const router = new Router(app, routes, () => homeFor(status()), guard);

  // Se a sessão mudar por fora (expirou, saiu em outra aba), reaplica as guardas.
  // Com sessão (incluindo quem ainda escolhe o username, spec 026): a sessão não pode sumir.
  const signedIn = () => status() === "verified" || status() === "needs_username";
  auth?.onChange(() => {
    if (signedIn()) void requestPersistentStorage();
    if (guard(parseHash(location.hash).path)) void router.render();
  });
  // Logado: pede para o navegador não apagar a sessão (no login, pelo onChange acima).
  if (signedIn()) void requestPersistentStorage();
  router.start();
  // Spec 022: amigos veem quem está online, numa sala ou em partida.
  if (auth) bindPresence(auth);
  // Spec 022: aviso de convite para a sala em qualquer tela logada (menos a partida).
  if (auth && friends) bindInviteToast(auth, friends);

  // Confere a sessão ao abrir e sempre que o jogador volta ao app (no máximo a cada 5 min):
  // revogada/desativada → login com aviso; sem rede → segue logado.
  void auth?.refresh();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void auth?.refresh();
  });
}

function bindInviteToast(a: NonNullable<typeof auth>, service: NonNullable<typeof friends>): void {
  let off: (() => void) | null = null;
  let uid: string | null = null;
  const sync = () => {
    const next = a.status() === "verified" ? (a.user()?.id ?? null) : null;
    if (next === uid) return;
    off?.();
    off = null;
    uid = next;
    if (uid) off = mountInviteToast({ service, onAccept: (inv) => void acceptInvite(inv), currentPath: () => parseHash(location.hash).path });
  };
  a.onChange(sync);
  sync();
}

void start();

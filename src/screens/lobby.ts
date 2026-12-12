import { auth } from "../auth";
import { selectedCharacter } from "../game/selection";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";

export const lobbyScreen: Screen = async (root, route) => {
  const mode = route.params.get("mode") === "multi" ? "multi" : "solo";
  const char = selectedCharacter();
  const playerName = auth?.user()?.displayName ?? "Você";

  const stage = h("div", { class: "lobby__stage" });
  const loading = h("div", { class: "lobby__loading" }, Loader("Carregando o lobby"), h("p", {}, "Carregando a praça"));
  const exit = () => navigate("/menu");

  const hint = h("p", { class: "lobby__hint" }, "Use WASD ou as setas para andar. Esc volta ao menu.");
  const hud = h(
    "div",
    { class: "lobby__hud" },
    h(
      "div",
      { class: "lobby__who panel" },
      h("p", { class: "lobby__player" }, playerName),
      h("p", { class: "lobby__char" }, char.name, " ", Badge(char.class)),
      h("p", { class: "lobby__mode" }, mode === "multi" ? "Partida simulada com 2 gatos" : "Solo"),
    ),
    Button({ label: "Sair do lobby", variant: "secondary", onClick: exit }),
  );

  root.append(h("main", { class: "lobby" }, stage, loading, hud, hint));

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") exit();
  };
  document.addEventListener("keydown", onKey);
  const hintTimer = window.setTimeout(() => hint.classList.add("is-hidden"), 5000);

  // Phaser só é baixado quando o lobby abre.
  // Espera a fonte dos nomes, sem travar o lobby se ela falhar.
  await Promise.race([document.fonts.load('16px "VT323"').catch(() => []), new Promise((r) => setTimeout(r, 1500))]);
  const [{ default: Phaser }, { LobbyScene }] = await Promise.all([import("phaser"), import("../game/LobbyScene")]);

  if (!stage.isConnected) {
    document.removeEventListener("keydown", onKey);
    clearTimeout(hintTimer);
    return;
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: stage,
    pixelArt: true,
    backgroundColor: "#0b0a14",
    scale: { mode: Phaser.Scale.RESIZE, width: stage.clientWidth, height: stage.clientHeight },
    physics: { default: "arcade", arcade: { debug: false } },
    banner: false,
  });
  game.scene.add("lobby", LobbyScene, true, { characterId: char.id, playerName, mode, onReady: () => loading.remove() });

  return () => {
    document.removeEventListener("keydown", onKey);
    clearTimeout(hintTimer);
    game.destroy(true);
  };
};

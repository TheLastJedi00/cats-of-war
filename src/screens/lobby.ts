import { auth } from "../auth";
import { getCharacter } from "../data/characters";
import type { LobbyNet } from "../game/LobbyScene";
import { selectedCharacter } from "../game/selection";
import { CATS, isCat, match, matchMessage, MatchError, openRoom, type JoinedRoom, type RoomChannel, type RoomPlayer, type RoomSummary } from "../net";
import { buildHash, navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Panel } from "../ui/Panel";
import { Overlay } from "../ui/Overlay";
import { selectCharacter } from "../game/selection";
import { CatPicker, RoomPanel } from "./lobbyRoom";

export const lobbyScreen: Screen = async (root, route) => {
  const roomId = route.params.get("room");
  const multi = route.params.get("mode") === "multi" || roomId !== null;
  const playerName = auth?.user()?.displayName ?? "Você";

  const stage = h("div", { class: "lobby__stage" });
  const loadingText = h("p", {}, multi ? "Entrando na sala" : "Carregando a praça");
  const loading = h("div", { class: "lobby__loading" }, Loader("Carregando o lobby"), loadingText);
  const lobby = h("main", { class: "lobby" }, stage, loading);
  root.append(lobby);

  // ---------- Sala (multi) ----------
  let joined: JoinedRoom | null = null;
  let channel: RoomChannel | null = null;
  /** true quando a saída da tela não deve tirar o jogador da sala (ex.: indo para a partida). */
  let keepRoom = false;

  if (multi) {
    const fail = (message: string) => {
      loading.replaceWith(
        h(
          "div",
          { class: "lobby__loading" },
          Panel(
            { class: "lobby__error", title: "Não deu para entrar na sala" },
            Alert("error", message),
            Button({ label: "Escolher outra partida", block: true, onClick: () => navigate("/play", { mode: "multi" }) }),
          ),
        ),
      );
    };
    if (!match || !roomId) {
      fail(matchMessage(roomId ? "unknown" : "room_not_found"));
      return;
    }
    // O gato vem da URL (cada aba tem a sua); o escolhido no navegador é só o plano B.
    const wanted = route.params.get("cat") ?? selectedCharacter().id;
    try {
      // Na chegada ou depois de recarregar a página (que conta como queda), entra de novo na sala.
      joined = await match.rejoin(roomId, isCat(wanted) ? wanted : "chico");
      channel = openRoom(roomId);
    } catch (e) {
      fail(e instanceof MatchError ? matchMessage(e.code, e.freeCats) : matchMessage("unknown"));
      return;
    }
    if (!stage.isConnected) {
      void match.leave(joined).catch(() => {});
      return;
    }
    loadingText.textContent = "Carregando a praça";
  }

  const char = getCharacter(joined?.character ?? selectedCharacter().id);

  // ---------- HUD ----------
  const exit = () => navigate("/menu");
  const hint = h("p", { class: "lobby__hint" }, "Use WASD ou as setas para andar. Esc volta ao menu.");
  const myUid = auth?.user()?.id;
  const roomPanel = joined && myUid ? RoomPanel(joined, myUid) : null;
  const hud = h(
    "div",
    { class: "lobby__hud" },
    roomPanel?.el ??
      h(
        "div",
        { class: "lobby__who panel" },
        h("p", { class: "lobby__player" }, playerName),
        h("p", { class: "lobby__char" }, char.name, " ", Badge(char.class)),
        h("p", { class: "lobby__mode" }, "Solo"),
      ),
    Button({ label: joined ? "Sair da sala" : "Sair do lobby", variant: "secondary", onClick: exit }),
  );
  // ---------- Ações da sala ----------
  const changeCat = Button({ label: "Trocar gato", variant: "secondary", onClick: () => openPicker() });
  const actions = joined ? h("div", { class: "lobby__actions" }, changeCat) : null;
  lobby.append(hud, hint, ...(actions ? [actions] : []));

  function openPicker(): void {
    if (!joined || !match || !myUid) return;
    const service = match;
    const taken = CATS.filter((c) => room?.slots[c] && room.slots[c] !== myUid);
    const picker = CatPicker(
      {
        current: joined.character,
        taken,
        onPick: async (id) => {
          try {
            joined = await service.changeCharacter(joined!, id);
            selectCharacter(id);
            // A URL guarda o gato desta aba (volta com ele ao recarregar).
            history.replaceState(null, "", buildHash("/lobby", { mode: "multi", room: joined.roomId, cat: id }));
            return null;
          } catch (e) {
            return e instanceof MatchError ? matchMessage(e.code, e.freeCats) : matchMessage("unknown");
          }
        },
      },
      () => close(),
    );
    const overlay = Overlay("Trocar gato", picker.content, () => close());
    overlay.panel.classList.add("picker");
    function close(): void {
      picker.destroy();
      overlay.close();
    }
    overlayCleanups.push(close);
  }
  const overlayCleanups: (() => void)[] = [];

  // Estado da sala alimenta o painel.
  let room: RoomSummary | null = null;
  let players: RoomPlayer[] = [];
  channel?.onRoom((r) => {
    room = r;
    roomPanel?.update(room, players);
  });
  channel?.onPlayers((ps) => {
    players = ps;
    roomPanel?.update(room, players);
  });

  // Caiu e o servidor liberou a vaga (rede instável, aba suspensa): oferece voltar.
  let lostShown = false;
  channel?.onPlayers((players) => {
    if (lostShown || !myUid || players.some((p) => p.uid === myUid)) return;
    lostShown = true;
    lobby.append(
      h(
        "div",
        { class: "lobby__loading lobby__lost" },
        Panel(
          { class: "lobby__error", title: "Você saiu da sala" },
          h("p", {}, "A conexão caiu e sua vaga foi liberada."),
          Button({ label: "Voltar para a sala", block: true, onClick: () => location.reload() }),
          Button({ label: "Ir para o menu", variant: "ghost", block: true, onClick: exit }),
        ),
      ),
    );
  });

  const onKey = (e: KeyboardEvent) => {
    // Com um overlay aberto, o Esc é dele (fecha o overlay).
    if (e.key === "Escape" && !document.querySelector(".overlay")) exit();
  };
  document.addEventListener("keydown", onKey);
  const hintTimer = window.setTimeout(() => hint.classList.add("is-hidden"), 5000);

  const cleanup = () => {
    overlayCleanups.splice(0).forEach((fn) => fn());
    document.removeEventListener("keydown", onKey);
    clearTimeout(hintTimer);
    channel?.close();
    if (joined && !keepRoom) void match?.leave(joined).catch(() => {});
  };

  // Phaser só é baixado quando o lobby abre.
  // Espera a fonte dos nomes, sem travar o lobby se ela falhar.
  await Promise.race([document.fonts.load('16px "VT323"').catch(() => []), new Promise((r) => setTimeout(r, 1500))]);
  const [{ default: Phaser }, { LobbyScene }] = await Promise.all([import("phaser"), import("../game/LobbyScene")]);

  if (!stage.isConnected) {
    cleanup();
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
  const net: LobbyNet | undefined = channel && auth?.user() ? { channel, uid: auth.user()!.id } : undefined;
  game.scene.add("lobby", LobbyScene, true, { characterId: char.id, playerName, net, onReady: () => loading.remove() });

  return () => {
    cleanup();
    game.destroy(true);
  };
};

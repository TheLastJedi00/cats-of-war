import { auth } from "../auth";
import { playSfx } from "../audio/sounds";
import { getCharacter } from "../data/characters";
import type { LobbyNet } from "../game/LobbyScene";
import { selectedCharacter } from "../game/selection";
import { countdownSound, GO_LABEL, idleSolo, soloLabel, soloShouldStart, toggleSoloReady } from "../match/countdown";
import { CATS, countdownLabel, type CatId, isCat, match, nextRoomAction, pickingLabel, serverTime, matchMessage, MatchError, openRoom, type JoinedRoom, type RoomChannel, type RoomMember, type RoomPlayer, type RoomSummary } from "../net";
import { buildHash, navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { hintFor, isTouchScreen } from "../ui/hints";
import { Joystick } from "../ui/Joystick";
import { Loader } from "../ui/Loader";
import { Panel } from "../ui/Panel";
import { Overlay } from "../ui/Overlay";
import { GameMenu } from "../ui/GameMenu";
import { selectCharacter } from "../game/selection";
import { CatPicker, RoomPanel } from "./lobbyRoom";
import { MAX_LIGHTS } from "../game/hd/quality";

export const lobbyScreen: Screen = async (root, route) => {
  const roomId = route.params.get("room");
  const multi = route.params.get("mode") === "multi" || roomId !== null;
  const playerName = auth?.user()?.username ?? "Você";

  const stage = h("div", { class: "lobby__stage" });
  const loadingText = h("p", {}, multi ? "Entrando na sala" : "Carregando a praça");
  const loading = h("div", { class: "lobby__loading" }, Loader("Carregando o lobby"), loadingText);
  const joy = Joystick();
  const lobby = h("main", { class: "lobby" }, stage, joy.el, loading);
  root.append(lobby);

  // ---------- Sala (multi) ----------
  let joined: (JoinedRoom & { character: CatId }) | null = null;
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
            Button({ label: "Escolher outra partida", sfx: "back", block: true, onClick: () => navigate("/play", { mode: "multi" }) }),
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
      const back = await match.rejoin(roomId, isCat(wanted) ? wanted : null);
      // Spec 022: sem gato (o de antes foi travado por outro enquanto caía): volta para a seleção.
      if (!back.character) {
        if (stage.isConnected) location.replace(buildHash("/pick", { room: roomId }));
        return;
      }
      joined = { ...back, character: back.character };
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
  const hint = h("p", { class: "lobby__hint" }, hintFor("lobby", isTouchScreen()));
  const myUid = auth?.user()?.id;
  const roomPanel = joined && myUid ? RoomPanel(joined, myUid) : null;
  // Spec 018: Música, Efeitos (spec 021), Tela cheia e Sair no menu ☰ (a praça não pausa). Esc abre o menu.
  const menu = GameMenu({ exitLabel: joined ? "Sair da sala" : "Sair do lobby", onExit: exit });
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
    h("div", { class: "lobby__hud-actions" }, menu.button),
  );
  let room: RoomSummary | null = null;
  let players: RoomPlayer[] = [];
  /** Spec 022: todos na sala, inclusive quem ainda escolhe o gato. */
  let members: RoomMember[] = [];

  // ---------- Ações da sala ----------
  const changeCat = Button({ label: "Trocar gato", variant: "secondary", onClick: () => openPicker() });
  const readyBtn = Button({ label: "Pronto", onClick: () => void toggleReady() });
  const readyLabel = readyBtn.querySelector(".btn__label")!;
  // Solo (spec 016): só o Pronto; o gato é o escolhido na tela Solo.
  const solo = !multi;
  const actions = joined ? h("div", { class: "lobby__actions" }, changeCat, readyBtn) : solo ? h("div", { class: "lobby__actions" }, readyBtn) : null;
  const countdown = h("div", { class: "countdown", "aria-live": "assertive", hidden: "" },
    h("p", { class: "countdown__title" }, "A partida vai começar"),
    h("p", { class: "countdown__num" }, ""),
  );
  const countdownNum = countdown.querySelector(".countdown__num")!;
  /** Texto da contagem na tela (null = sem contagem); toca o som quando muda (spec 016). */
  let shownLabel: string | null = null;
  function showCountdown(label: string | null): void {
    const sfx = countdownSound(shownLabel, label);
    if (sfx) playSfx(sfx);
    shownLabel = label;
    countdown.hidden = label === null;
    if (label !== null) countdownNum.textContent = label;
  }
  if (joined || solo) lobby.append(countdown);

  let soloState = idleSolo();
  const amReady = () => (solo ? soloState.ready : !!players.find((p) => p.uid === myUid)?.ready);
  async function toggleReady(): Promise<void> {
    if (solo) {
      soloState = toggleSoloReady(soloState, Date.now());
      tick();
      return;
    }
    if (!joined || !match) return;
    readyBtn.disabled = true;
    try {
      await match.setReady(joined.roomId, !amReady());
    } catch {
      /* o estado volta pelo canal; nada a fazer */
    } finally {
      readyBtn.disabled = false;
    }
  }

  /** Atualiza botões e contagem; o líder escreve as mudanças de estado da sala. */
  let acting = false;
  let leaving = false;
  function syncReadyBtn(): void {
    const ready = amReady();
    // Pronto e alguém ainda escolhendo o gato: a contagem espera por ele (spec 022).
    const waiting = !solo && ready ? pickingLabel(members) : null;
    readyLabel.textContent = waiting ?? (ready ? "Cancelar Pronto" : "Pronto");
    readyBtn.title = ready ? "Cancelar Pronto" : "";
    readyBtn.classList.toggle("btn--primary", !ready);
    readyBtn.classList.toggle("btn--secondary", ready);
  }
  /** Praça solo: contagem no relógio do aparelho e, no fim, a noite solo. */
  function tickSolo(): void {
    if (leaving) return;
    syncReadyBtn();
    showCountdown(soloLabel(soloState, Date.now()));
    if (soloShouldStart(soloState, Date.now())) {
      leaving = true;
      navigate("/match", { solo: "1" });
    }
  }
  function tick(): void {
    if (solo) return tickSolo();
    if (!joined || !match || !myUid || !room || leaving) return;
    syncReadyBtn();
    const starting = room.status === "starting" && room.startsAt !== undefined;
    changeCat.disabled = starting;
    // A sala pode virar "started" antes deste aparelho ver o "Já!": conta como fim, não como cancelar.
    showCountdown(starting ? countdownLabel(room.startsAt!, serverTime()) : room.status === "started" && shownLabel !== null ? GO_LABEL : null);

    const action = nextRoomAction(room, players, myUid, serverTime());
    if (!action || acting) return;
    if (action === "goToMatch") {
      leaving = true;
      keepRoom = true; // a tela de partida continua na sala
      navigate("/match", { room: joined.roomId, cat: joined.character });
      return;
    }
    acting = true;
    const id = joined.roomId;
    const run = action === "start" ? match.startCountdown(id) : action === "cancel" ? match.cancelCountdown(id) : match.markStarted(id);
    run.catch(() => {}).finally(() => (acting = false));
  }
  const ticker = joined || solo ? window.setInterval(tick, 100) : 0;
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
            joined = { ...(await service.pickCharacter(joined!, id)), character: id };
            selectCharacter(id);
            // A URL guarda o gato desta aba (volta com ele ao recarregar).
            history.replaceState(null, "", buildHash("/lobby", { mode: "multi", room: joined!.roomId, cat: id }));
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
  channel?.onRoom((r) => {
    room = r;
    roomPanel?.update(room, players, members);
    tick();
  });
  channel?.onPlayers((ps) => {
    players = ps;
    roomPanel?.update(room, players, members);
    tick();
  });
  channel?.onMembers((ms) => {
    members = ms;
    roomPanel?.update(room, players, members);
    tick();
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
          Button({ label: "Voltar para a sala", sfx: "back", block: true, onClick: () => location.reload() }),
          Button({ label: "Ir para o menu", sfx: "back", variant: "ghost", block: true, onClick: exit }),
        ),
      ),
    );
  });

  const hintTimer = window.setTimeout(() => hint.classList.add("is-hidden"), 5000);

  const cleanup = () => {
    clearInterval(ticker);
    joy.destroy();
    overlayCleanups.splice(0).forEach((fn) => fn());
    clearTimeout(hintTimer);
    roomPanel?.destroy();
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
    // Visual HD-2D (spec 028): luzes da sala + holofotes + flashes de golpe.
    render: { maxLights: MAX_LIGHTS },
    backgroundColor: "#0b0a14",
    scale: { mode: Phaser.Scale.RESIZE, width: stage.clientWidth, height: stage.clientHeight },
    banner: false,
  });
  const net: LobbyNet | undefined = channel && auth?.user() ? { channel, uid: auth.user()!.id } : undefined;
  // Em dev, o jogo fica acessível no console para testes no navegador.
  if (import.meta.env.DEV) (window as unknown as { __cowGame?: unknown }).__cowGame = game;
  // A porta, a TV e o sol seguem o relógio do servidor: todos veem a sala igual.
  game.scene.add("lobby", LobbyScene, true, { characterId: char.id, playerName, net, clock: serverTime, onReady: () => loading.remove() });

  return () => {
    menu.destroy();
    cleanup();
    game.destroy(true);
  };
};

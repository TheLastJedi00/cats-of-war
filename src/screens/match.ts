import battleMusicUrl from "../audio/battle.m4a?url";
import { BattleMusic } from "../audio/music";
import { auth } from "../auth";
import { CLASSES, getCharacter } from "../data/characters";
import type { FighterId } from "../data/moves";
import type { MatchScene } from "../game/MatchScene";
import { selectedCharacter } from "../game/selection";
import { isCat, match, openMatch, openRoom, serverTime, type CatId, type MatchChannel, type RoomChannel, type RoomSummary } from "../net";
import { pausableClock } from "../match/pause";
import { LocalMatchChannel } from "../net/LocalMatchChannel";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CatStatus } from "../ui/CatStatus";
import { h } from "../ui/dom";
import { hintFor, isTouchScreen } from "../ui/hints";
import { Joystick } from "../ui/Joystick";
import { Loader } from "../ui/Loader";
import { MoveButtons } from "../ui/MoveButtons";
import { GameMenu } from "../ui/GameMenu";
import { MatchHudView } from "./matchHud";
import { ResultView } from "./result";
import { MAX_LIGHTS } from "../game/hd/quality";
import { rankFor } from "../match/ranks";
import { playerStats } from "../stats";

/**
 * Partida (spec 009): uma noite de 4 minutos na sala. `#/match?room=<id>&cat=<gato>` no
 * multiplayer (vem do lobby quando a contagem acaba) ou `#/match?solo=1` (noite solo).
 */
export const matchScreen: Screen = async (root, route) => {
  const solo = route.params.get("solo") === "1";
  const roomId = route.params.get("room");
  const catParam = route.params.get("cat");
  const myUid = solo ? "local" : auth?.user()?.id;
  const playerName = auth?.user()?.username ?? "Você";

  const stage = h("div", { class: "lobby__stage" });
  const loading = h("div", { class: "lobby__loading" }, Loader("Anoitecendo"), h("p", {}, "Apagando as luzes da sala"));
  const joy = Joystick();
  const main = h("main", { class: "lobby training night" }, stage, joy.el, loading);
  root.append(main);

  const fail = (text: string) => {
    loading.replaceChildren(h("p", {}, text), Button({ label: "Voltar ao menu", sfx: "back", onClick: () => navigate("/menu") }));
  };

  // ---------- Rede ----------
  let room: RoomChannel | null = null;
  let channel: MatchChannel;
  // Noite solo (spec 018): o relógio para com o menu ☰ aberto. No multiplayer é o do servidor.
  const soloClock = pausableClock();
  let startsAt = soloClock.now();
  let clock = () => soloClock.now();
  let characterId: string = selectedCharacter().id;
  let summary: RoomSummary | null = null;
  const offs: (() => void)[] = [];

  if (solo) {
    channel = new LocalMatchChannel();
  } else {
    if (!roomId || !myUid || !match) {
      fail("Partida não encontrada.");
      return;
    }
    room = openRoom(roomId);
    clock = serverTime;
    const ch = openMatch(roomId, () => (serverTime() - startsAt) / 1000);
    if (!room || !ch) {
      fail("Sem conexão com a partida.");
      return;
    }
    channel = ch;
    // O começo da noite é o fim da contagem do lobby (startsAt da sala).
    summary = await new Promise<RoomSummary | null>((resolve) => {
      const off = room!.onRoom((r) => {
        resolve(r);
        queueMicrotask(off);
      });
    });
    if (!summary || summary.status !== "started" || !summary.startsAt) {
      room.close();
      channel.close();
      fail("Essa partida não existe mais.");
      return;
    }
    startsAt = summary.startsAt;
    const mine = (Object.entries(summary.slots) as [CatId, string | undefined][]).find(([, uid]) => uid === myUid)?.[0];
    characterId = mine ?? (isCat(catParam) ? catParam : characterId);
  }
  const char = getCharacter(characterId);

  // ---------- HUD ----------
  const status = CatStatus(char.id);
  const panel = h("div", { class: "lobby__who panel training__panel" }, h("p", { class: "lobby__player" }, playerName), h("p", { class: "lobby__char" }, char.name, " ", Badge(char.class)), ...status.els);
  const night = MatchHudView();
  const logEl = h("p", { class: "training__log", "aria-live": "polite" });
  const hint = h("p", { class: "lobby__hint training__hint" }, hintFor("match", isTouchScreen()));

  let scene: MatchScene | null = null;
  let leaving = false;
  let result: ReturnType<typeof ResultView> | null = null;
  const exit = async () => {
    if (leaving) return;
    leaving = true;
    if (!solo && match && roomId && isCat(characterId)) await match.leave({ roomId, code: summary?.code ?? "", character: characterId }).catch(() => {});
    navigate("/menu");
  };
  // Spec 018: Hordas, Música, Efeitos (spec 021), Tela cheia e Sair ficam no menu ☰; o topo só tem o ícone.
  const menu = GameMenu({
    exitLabel: solo ? "Sair da noite" : "Sair da partida",
    onExit: () => void exit(),
    hordes: () => night.setHordesOpen(true),
    note: solo ? undefined : "A partida continua enquanto o menu está aberto.",
    // Só o solo pausa: não dá para parar os outros jogadores.
    onOpen: () => setPaused(true),
    onClose: () => setPaused(false),
  });
  function setPaused(on: boolean): void {
    if (!solo) return;
    if (on) soloClock.pause();
    else soloClock.resume();
    scene?.setPaused(on);
  }
  // Música de batalha (spec 013): já baixa durante o Anoitecendo e toca só na noite.
  const music = new BattleMusic({ src: battleMusicUrl });
  const hud = h("div", { class: "lobby__hud" }, panel, h("div", { class: "lobby__hud-actions" }, menu.button));
  main.append(hud, ...night.els, logEl, hint);

  const logLines: string[] = [];
  const onLog = (html: string) => {
    logLines.unshift(html);
    logLines.splice(4);
    logEl.innerHTML = logLines.map((l, i) => `<span class="${i ? "is-old" : ""}">${l}</span>`).join("");
  };
  const hintTimer = window.setTimeout(() => hint.classList.add("is-hidden"), 8000);

  const showResult = () => {
    if (!scene || result) return;
    // A tela de resultado já tem a saída: o ☰ sai de cena.
    menu.close();
    menu.button.hidden = true;
    result = ResultView(scene.result(), () => void exit());
    main.append(result.el);
  };

  // Phaser só é baixado quando a partida abre.
  await Promise.race([document.fonts.load('16px "VT323"').catch(() => []), new Promise((r) => setTimeout(r, 1500))]);
  const [{ default: Phaser }, { MatchScene }] = await Promise.all([import("phaser"), import("../game/MatchScene")]);
  let raf = 0;
  const cleanup = () => {
    menu.destroy();
    joy.destroy();
    music.destroy();
    clearTimeout(hintTimer);
    cancelAnimationFrame(raf);
    offs.splice(0).forEach((off) => off());
    result?.destroy();
    room?.close();
    channel.close();
  };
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
  if (import.meta.env.DEV) (window as unknown as { __cowGame?: unknown }).__cowGame = game;
  game.scene.add("match", MatchScene, true, {
    characterId: char.id,
    playerName,
    onLog,
    match: channel,
    room,
    uid: myUid,
    startsAt,
    clock,
    // Spec 030: a patente na fila desta partida; se este jogador for o anfitrião, decide os mobs.
    tier: rankFor(solo ? playerStats.current().soloPoints : playerStats.current().multiPoints).tier,
    onEnded: () => setTimeout(showResult, 1200),
    onReady: () => {
      loading.remove();
      scene = game.scene.getScene("match") as MatchScene;
      const buttons = MoveButtons(char.id as FighterId, scene);
      main.append(buttons.el);
      const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!scene?.sys.isActive()) return;
        buttons.update();
        status.update(scene.status(), panel);
        const hud = scene.hud();
        night.update(hud);
        music.update(hud.phase, hud.ended);
      };
      frame();
    },
  });
  main.style.setProperty("--cat-c", CLASSES[char.class].color);

  return () => {
    cleanup();
    game.destroy(true);
  };
};

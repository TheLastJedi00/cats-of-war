import { auth } from "../auth";
import { CLASSES, getCharacter } from "../data/characters";
import type { FighterId } from "../data/moves";
import { selectedCharacter } from "../game/selection";
import type { TrainingScene } from "../game/TrainingScene";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { hintFor, isTouchScreen } from "../ui/hints";
import { Joystick } from "../ui/Joystick";
import { Loader } from "../ui/Loader";
import { MoveButtons } from "../ui/MoveButtons";
import { CatStatus, Meter } from "../ui/CatStatus";
import { GameMenu } from "../ui/GameMenu";
import { MAX_LIGHTS } from "../game/hd/quality";

export const trainingScreen: Screen = async (root) => {
  const char = getCharacter(selectedCharacter().id);
  const id = char.id as FighterId;
  const playerName = auth?.user()?.username ?? "Você";

  const stage = h("div", { class: "lobby__stage" });
  const loading = h("div", { class: "lobby__loading" }, Loader("Carregando o campo de treino"), h("p", {}, "Montando os arranhadores"));
  const joy = Joystick();
  const main = h("main", { class: "lobby training" }, stage, joy.el, loading);
  root.append(main);

  // ---------- HUD ----------
  const status = CatStatus(char.id);
  const logEl = h("p", { class: "training__log", "aria-live": "polite" });

  let scene: TrainingScene | null = null;
  const exit = () => navigate("/menu");
  const hurt = Button({ label: "Tomar golpe (60)", variant: "secondary", onClick: () => scene?.takeHit(60) });
  hurt.title = "Seu gato recebe 60 de dano: enche a Energia do Chico, testa a Muralha e tira Embalo da Neskau.";
  // Baratas entram pela porta, pela janela e pela cozinha (até 3 vivas).
  const roachCount = h("p", { class: "training__source" }, "Soltar barata pela… (0/3)");
  const entries = [
    { id: "porta", label: "Porta" },
    { id: "janela", label: "Janela" },
    { id: "cozinha", label: "Cozinha" },
  ] as const;
  const roachButtons = entries.map((e) =>
    Button({
      label: e.label,
      variant: "secondary",
      onClick: () => {
        const n = scene?.spawnRoach(e.id) ?? 0;
        roachCount.textContent = `Soltar barata pela… (${n}/3)`;
        roachButtons.forEach((b) => (b.disabled = n >= 3));
      },
    }),
  );
  roachButtons.forEach((b) => (b.title = "Solta uma barata por esta entrada: ela persegue, morde, investe e escala os móveis."));
  const roach = h("div", { class: "training__roaches" }, roachCount, ...roachButtons);

  // Bagunça da rodada: medidor, faixa, o que quebrou e "Nova rodada".
  const mess = Meter("Bagunça", "mess");
  const messList = h("ul", { class: "training__mess" });
  const newRound = Button({ label: "Nova rodada", variant: "secondary", onClick: () => scene?.newRound() });
  newRound.title = "Arruma a sala: copos de volta, cadeiras em pé, jarro e TV inteiros.";
  let messKey = "-";

  // Celular deitado (spec 014): o painel vira gaveta. Fechada, mostra só HP e Energia;
  // o botão abre as ferramentas do treino por cima do jogo. No computador o botão não aparece.
  const drawer = Button({ label: "Painel", variant: "secondary", onClick: () => setDrawer(!panel.classList.contains("is-open")) });
  drawer.classList.add("training__drawer");
  drawer.setAttribute("aria-expanded", "false");
  drawer.setAttribute("aria-controls", "training-panel");
  const setDrawer = (open: boolean) => {
    panel.classList.toggle("is-open", open);
    drawer.setAttribute("aria-expanded", String(open));
    drawer.querySelector(".btn__label")!.textContent = open ? "Fechar" : "Painel";
  };

  const panel = h(
    "div",
    { class: "lobby__who panel training__panel", id: "training-panel" },
    drawer,
    h("p", { class: "lobby__player" }, playerName),
    h("p", { class: "lobby__char" }, char.name, " ", Badge(char.class)),
    ...status.els,
    hurt,
    roach,
    mess.el,
    messList,
    newRound,
  );
  // Spec 018: Música, Efeitos (spec 021), Tela cheia e Sair no menu ☰; o treino pausa com ele aberto. Esc abre o menu.
  const menu = GameMenu({
    exitLabel: "Sair do treino",
    onExit: exit,
    onOpen: () => scene?.setPaused(true),
    onClose: () => scene?.setPaused(false),
  });
  const hud = h("div", { class: "lobby__hud" }, panel, h("div", { class: "lobby__hud-actions" }, menu.button));
  const hint = h("p", { class: "lobby__hint training__hint" }, hintFor("training", isTouchScreen()));
  main.append(hud, logEl, hint);

  const logLines: string[] = [];
  const onLog = (html: string) => {
    logLines.unshift(html);
    logLines.splice(3);
    logEl.innerHTML = logLines.map((l, i) => `<span class="${i ? "is-old" : ""}">${l}</span>`).join("");
  };

  const hintTimer = window.setTimeout(() => hint.classList.add("is-hidden"), 8000);

  // Phaser só é baixado quando o treino abre.
  await Promise.race([document.fonts.load('16px "VT323"').catch(() => []), new Promise((r) => setTimeout(r, 1500))]);
  const [{ default: Phaser }, { TrainingScene }] = await Promise.all([import("phaser"), import("../game/TrainingScene")]);
  const cleanup = () => {
    menu.destroy();
    joy.destroy();
    clearTimeout(hintTimer);
    cancelAnimationFrame(raf);
  };
  let raf = 0;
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
  game.scene.add("training", TrainingScene, true, {
    characterId: char.id,
    playerName,
    onLog,
    onReady: () => {
      loading.remove();
      scene = game.scene.getScene("training") as TrainingScene;
      const buttons = MoveButtons(id, scene);
      main.append(buttons.el);
      const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!scene?.sys.isActive()) return;
        buttons.update();
        status.update(scene.status(), panel);
        const m = scene.messView();
        mess.set(m.pct / 100, `${m.pct}% ${m.label}`);
        const key = m.broken.map((b) => `${b.label}${b.count}`).join("|");
        if (key !== messKey) {
          messKey = key;
          messList.replaceChildren(...(m.broken.length ? m.broken.map((b) => h("li", {}, b.count > 1 ? `${b.label} ×${b.count}` : b.label)) : [h("li", {}, "Tudo no lugar.")]));
        }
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

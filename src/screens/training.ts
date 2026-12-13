import { auth } from "../auth";
import { CLASSES, getCharacter } from "../data/characters";
import { ENERGY_SOURCES, type FighterId } from "../data/moves";
import { EMBALO_MAX } from "../combat/formulas";
import { selectedCharacter } from "../game/selection";
import type { TrainingScene } from "../game/TrainingScene";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { MoveButtons } from "../ui/MoveButtons";

/** Medidor horizontal: preenchimento + (opcional) escudo por cima. */
function Meter(label: string, kind: string) {
  const fill = h("i", { class: "meter__fill" });
  const extra = h("i", { class: "meter__extra" });
  const value = h("span", { class: "meter__value" });
  const el = h("div", { class: `meter meter--${kind}` }, h("span", { class: "meter__label" }, label), h("div", { class: "meter__bar" }, fill, extra), value);
  return {
    el,
    set(p: number, text: string, extraP = 0) {
      fill.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`;
      extra.style.left = `${Math.max(0, Math.min(1, p)) * 100}%`;
      extra.style.width = `${Math.max(0, Math.min(1 - p, extraP)) * 100}%`;
      if (value.textContent !== text) value.textContent = text;
    },
  };
}

export const trainingScreen: Screen = async (root) => {
  const char = getCharacter(selectedCharacter().id);
  const id = char.id as FighterId;
  const playerName = auth?.user()?.displayName ?? "Você";

  const stage = h("div", { class: "lobby__stage" });
  const loading = h("div", { class: "lobby__loading" }, Loader("Carregando o campo de treino"), h("p", {}, "Montando os arranhadores"));
  const main = h("main", { class: "lobby training" }, stage, loading);
  root.append(main);

  // ---------- HUD ----------
  const hp = Meter("HP", "hp");
  const energy = Meter("Energia", "energy");
  const pips = h("span", { class: "training__pips" }, ...Array.from({ length: EMBALO_MAX }, () => h("i")));
  const camo = h("span", { class: "training__camo" });
  const passive =
    id === "neskau"
      ? h("div", { class: "training__passive" }, h("span", { class: "meter__label" }, "Embalo"), pips)
      : id === "nezuko"
        ? h("div", { class: "training__passive" }, h("span", { class: "meter__label" }, "Camuflagem"), camo)
        : null;
  const source = ENERGY_SOURCES[char.class];
  const logEl = h("p", { class: "training__log", "aria-live": "polite" });

  let scene: TrainingScene | null = null;
  const exit = () => navigate("/menu");
  const hurt = Button({ label: "Tomar golpe (60)", variant: "secondary", onClick: () => scene?.takeHit(60) });
  hurt.title = "Seu gato recebe 60 de dano: enche a Energia do Chico, testa a Muralha e tira Embalo da Neskau.";
  // Baratas entram pela porta, pela janela e pela cozinha (até 3 vivas).
  const roachCount = h("p", { class: "training__source" }, "Baratas: 0/3");
  const entries = [
    { id: "porta", label: "Pela porta" },
    { id: "janela", label: "Pela janela" },
    { id: "cozinha", label: "Pela cozinha" },
  ] as const;
  const roachButtons = entries.map((e) =>
    Button({
      label: e.label,
      variant: "secondary",
      onClick: () => {
        const n = scene?.spawnRoach(e.id) ?? 0;
        roachCount.textContent = `Baratas: ${n}/3`;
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

  const panel = h(
    "div",
    { class: "lobby__who panel training__panel" },
    h("p", { class: "lobby__player" }, playerName),
    h("p", { class: "lobby__char" }, char.name, " ", Badge(char.class)),
    hp.el,
    energy.el,
    h("p", { class: "training__source" }, `Energia: ${source.label.toLowerCase()}`),
    passive,
    hurt,
    roach,
    mess.el,
    messList,
    newRound,
  );
  const hud = h("div", { class: "lobby__hud" }, panel, Button({ label: "Sair do treino", variant: "secondary", onClick: exit }));
  const hint = h("p", { class: "lobby__hint training__hint" }, "WASD anda · J K L I golpes · Espaço salta · Esc sai");
  main.append(hud, logEl, hint);

  const logLines: string[] = [];
  const onLog = (html: string) => {
    logLines.unshift(html);
    logLines.splice(3);
    logEl.innerHTML = logLines.map((l, i) => `<span class="${i ? "is-old" : ""}">${l}</span>`).join("");
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") exit();
  };
  document.addEventListener("keydown", onKey);
  const hintTimer = window.setTimeout(() => hint.classList.add("is-hidden"), 8000);

  // Phaser só é baixado quando o treino abre.
  await Promise.race([document.fonts.load('16px "VT323"').catch(() => []), new Promise((r) => setTimeout(r, 1500))]);
  const [{ default: Phaser }, { TrainingScene }] = await Promise.all([import("phaser"), import("../game/TrainingScene")]);
  const cleanup = () => {
    document.removeEventListener("keydown", onKey);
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
    backgroundColor: "#0b0a14",
    scale: { mode: Phaser.Scale.RESIZE, width: stage.clientWidth, height: stage.clientHeight },
    physics: { default: "arcade", arcade: { debug: false } },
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
        const s = scene.status();
        hp.set(s.hp / s.maxHp, s.shield ? `${Math.ceil(s.hp)} +${s.shield}` : `${Math.ceil(s.hp)}/${s.maxHp}`, s.shield / s.maxHp);
        energy.set(s.energy / 100, s.energy >= 100 ? "Pronto" : `${Math.floor(s.energy)}`);
        energy.el.classList.toggle("is-full", s.energy >= 100);
        [...pips.children].forEach((p, i) => p.classList.toggle("is-on", i < s.embalo));
        pips.classList.toggle("is-hyper", s.hyper);
        const camoText = s.invisible ? "Invisível" : s.camo ? "Camuflada" : "Visível";
        if (camo.textContent !== camoText) camo.textContent = camoText;
        camo.classList.toggle("is-on", s.invisible || s.camo);
        panel.classList.toggle("is-muralha", s.muralha);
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

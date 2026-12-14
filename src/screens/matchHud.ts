import type { MatchHud } from "../game/MatchScene";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";

const PHASE: Record<MatchHud["phase"], string> = { prep: "Anoitecendo", night: "Noite", dawn: "Amanheceu" };
const STATUS_CLASS: Record<string, string> = { "por vir": "is-next", entrando: "is-on", encerrada: "is-done" };

/**
 * HUD da partida (spec 009): relógio da noite, pontuação e baratas no topo, aviso das
 * hordas no meio, painel das 4 hordas e o aviso de desmaio. Só DOM; os números vêm de
 * MatchScene.hud() a cada quadro.
 */
export function MatchHudView() {
  const clock = h("span", { class: "night__clock" }, "23:50");
  const phase = h("span", { class: "night__phase" }, PHASE.prep);
  const points = h("b", { class: "night__points" }, "0");
  const killed = h("span", { class: "night__killed" }, "0 / 105");
  const alive = h("span", { class: "night__alive" }, "0");
  const top = h(
    "div",
    { class: "night__top panel", "aria-live": "off" },
    h("div", { class: "night__time" }, clock, phase),
    h("div", { class: "night__stat" }, h("span", { class: "night__label" }, "Pontos"), points),
    h("div", { class: "night__stat" }, h("span", { class: "night__label" }, "Derrotadas"), killed),
    h("div", { class: "night__stat" }, h("span", { class: "night__label" }, "Na sala"), alive),
  );

  const warnText = h("span", { class: "night__warn-text" });
  const warnSecs = h("b", { class: "night__warn-secs" });
  const warn = h("div", { class: "night__warn", role: "status" }, h("span", { class: "night__warn-title" }, "Vem horda!"), warnText, warnSecs);
  warn.hidden = true;

  const list = h("ol", { class: "night__hordes" });
  // Spec 018: aberto pelo item Hordas do menu ☰; o Fechar só aparece com ele aberto.
  const closeBtn = Button({ label: "Fechar", sfx: "back", variant: "secondary", onClick: () => setOpen(false) });
  closeBtn.classList.add("night__panel-close");
  const hordes = h("div", { class: "night__panel panel", id: "night-hordes" }, h("p", { class: "night__label" }, "Hordas"), list, closeBtn);
  const setOpen = (open: boolean) => hordes.classList.toggle("is-open", open);

  const faint = h("div", { class: "night__faint", role: "status" });
  faint.hidden = true;

  let hordesKey = "";
  return {
    els: [top, warn, hordes, faint],
    /** A lista de hordas abre pelo menu ☰ (spec 018) e fecha pelo Fechar. */
    setHordesOpen: setOpen,
    update(s: MatchHud) {
      set(clock, s.clock);
      set(phase, PHASE[s.phase]);
      set(points, String(s.points));
      set(killed, `${s.killed} / ${s.total}`);
      set(alive, String(s.alive));
      warn.hidden = !s.warning;
      if (s.warning) {
        set(warnText, s.warning.text);
        set(warnSecs, String(s.warning.secs));
      }
      const key = s.hordes.map((x) => x.hour + x.status + x.text).join("|");
      if (key !== hordesKey) {
        hordesKey = key;
        list.replaceChildren(
          ...s.hordes.map((x) =>
            h("li", { class: `night__horde ${STATUS_CLASS[x.status] ?? ""}` }, h("b", {}, x.hour), h("span", {}, x.text), h("i", {}, x.status)),
          ),
        );
      }
      faint.hidden = s.faintLeft === null;
      if (s.faintLeft !== null) set(faint, `Desmaiou! Volta em ${s.faintLeft} s`);
    },
  };
}

function set(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

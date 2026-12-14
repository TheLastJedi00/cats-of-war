import { JOY_RADIUS, NO_KEYS, readStick, stick, type Point } from "../game/joystick";
import { h } from "./dom";

/** Folga entre o joystick e a borda da camada, px. */
const MARGIN = 8;

/**
 * Joystick virtual flutuante (spec 014). Uma camada transparente na metade esquerda da tela,
 * entre o canvas e o HUD: o primeiro dedo que encosta nela vira a base do joystick e o pino
 * segue o dedo. Os painéis e botões do HUD ficam por cima da camada, então tocar neles não
 * abre o joystick. A camada só aparece em tela de toque (CSS `pointer: coarse`). Uma marca
 * fraca no canto mostra que ele existe enquanto ninguém o usa.
 */
export function Joystick(): { el: HTMLElement; destroy: () => void } {
  const knob = h("div", { class: "joy__knob" });
  const base = h("div", { class: "joy__base" }, knob);
  const ghost = h("div", { class: "joy__ghost" }, h("div", { class: "joy__knob" }));
  const el = h("div", { class: "joy", "aria-hidden": "true", "data-sfx": "off" }, ghost, base);
  base.hidden = true;

  let finger: number | null = null;
  let center: Point = { x: 0, y: 0 };

  const local = (e: PointerEvent): Point => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const draw = (p: Point) => {
    const s = readStick(center, p);
    stick.keys = s.keys;
    knob.style.transform = `translate(${Math.round(s.knob.x)}px, ${Math.round(s.knob.y)}px)`;
  };

  // Sem isto, o gato seguiria andando se o app fosse para o segundo plano com o dedo na tela.
  // Só ouve enquanto há um dedo, para não sobrar listener se a tela sair antes do destroy.
  const onHide = () => {
    if (finger !== null) end();
  };
  const end = () => {
    if (finger !== null) {
      window.removeEventListener("blur", onHide);
      document.removeEventListener("visibilitychange", onHide);
    }
    finger = null;
    stick.keys = { ...NO_KEYS };
    base.hidden = true;
    ghost.hidden = false;
    knob.style.transform = "";
  };

  const onDown = (e: PointerEvent) => {
    if (finger !== null) return;
    e.preventDefault();
    finger = e.pointerId;
    // Segue o dedo mesmo se ele sair da camada; sem captura (pointerId desconhecido), segue igual.
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* sem captura */
    }
    window.addEventListener("blur", onHide);
    document.addEventListener("visibilitychange", onHide);
    // A base inteira cabe na camada, mesmo encostando perto da borda.
    const r = el.getBoundingClientRect();
    const p = local(e);
    const min = JOY_RADIUS + MARGIN;
    center = {
      x: Math.min(Math.max(p.x, min), Math.max(min, r.width - min)),
      y: Math.min(Math.max(p.y, min), Math.max(min, r.height - min)),
    };
    base.style.left = `${center.x}px`;
    base.style.top = `${center.y}px`;
    base.hidden = false;
    ghost.hidden = true;
    draw(p);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== finger) return;
    draw(local(e));
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId === finger) end();
  };

  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  return { el, destroy: end };
}

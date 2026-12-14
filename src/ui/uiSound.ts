import type { SfxVoice } from "../audio/sfx";
import { playSfx } from "../audio/sounds";

/**
 * Som dos botões dos menus (spec 019). Um ouvinte só, no `document`: todo botão toca ao ser
 * apertado (clique, toque, Enter ou Espaço) e as setas que movem o foco entre botões tocam o
 * cursor. Cada botão escolhe o tipo pelo `data-sfx` (ou pela prop `sfx` do `Button`):
 *   confirm (padrão) · back · danger · off (sem som; quem tem som próprio toca sozinho).
 */
export type UiSfx = "confirm" | "back" | "danger" | "off";
export type UiSoundId = "ui_cursor" | "ui_confirm" | "ui_back" | "ui_toggle_on" | "ui_toggle_off" | "ui_danger" | "ui_lock" | "ui_invite";

/** Mais baixo que o jogo: a interface não pode cobrir um golpe. */
export const UI_SFX_GAIN = 0.6;
/** Evita som dobrado num toque duplo. */
export const UI_SFX_COOLDOWN_MS = 60;

const BUTTONS = 'button, [role="button"], a[href]';
const ARROWS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const BY_KIND: Record<Exclude<UiSfx, "off">, UiSoundId> = { confirm: "ui_confirm", back: "ui_back", danger: "ui_danger" };

/** Toca um som da interface com o volume e o cooldown dela. */
export function playUiSound(id: UiSoundId): SfxVoice | null {
  return playSfx(id, { gain: UI_SFX_GAIN, cooldownMs: UI_SFX_COOLDOWN_MS });
}

/** Som de ligar ou desligar (Som, Tela cheia): quem chama marca o botão com `sfx: "off"`. */
export function playToggleSound(on: boolean): SfxVoice | null {
  return playUiSound(on ? "ui_toggle_on" : "ui_toggle_off");
}

/** O botão que um alvo de clique ou foco representa, se ele tiver som. */
function soundButton(target: Element | null): HTMLElement | null {
  const el = target?.closest<HTMLElement>(BUTTONS) ?? null;
  if (!el) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return null;
  if (el.closest('[data-sfx="off"]')) return null;
  return el;
}

/** Qual som um botão toca, ou null se ele não toca nenhum. */
export function uiSoundFor(target: Element | null): UiSoundId | null {
  const el = soundButton(target);
  if (!el) return null;
  const kind = el.dataset.sfx as UiSfx | undefined;
  if (kind && kind in BY_KIND) return BY_KIND[kind as keyof typeof BY_KIND];
  return el.classList.contains("btn--danger") ? "ui_danger" : "ui_confirm";
}

/** Liga os sons da interface; devolve a função que desliga. */
export function bindUiSounds(doc: Document = document, play: (id: UiSoundId) => void = playUiSound): () => void {
  const win = doc.defaultView;
  // Captura: toca mesmo se o handler do botão parar a propagação ou trocar de tela.
  const onClick = (e: Event) => {
    const id = uiSoundFor(e.target as Element | null);
    if (id) play(id);
  };
  // As telas movem o foco no próprio keydown; o cursor só toca depois, se o foco mudou.
  const onKey = (e: KeyboardEvent) => {
    if (!ARROWS.has(e.key)) return;
    const before = doc.activeElement;
    win?.setTimeout(() => {
      const now = doc.activeElement;
      if (now !== before && soundButton(now)) play("ui_cursor");
    }, 0);
  };
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("keydown", onKey, true);
  return () => {
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("keydown", onKey, true);
  };
}

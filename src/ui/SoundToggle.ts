import { isMusicMuted, onMusicMuteChange, setMusicMuted } from "../audio/musicMute";
import { isMuted, onMuteChange, setMuted, unlockAudio } from "../audio/sfx";
import { Button } from "./Button";
import { playToggleSound } from "./uiSound";

export function musicLabel(muted: boolean): string {
  return muted ? "Música: Off" : "Música: On";
}

export function sfxLabel(muted: boolean): string {
  return muted ? "Efeitos sonoros: Off" : "Efeitos sonoros: On";
}

/**
 * Liga ou desliga os efeitos (golpes, mobs e sons da interface) tocando o próprio som
 * (spec 019): o "ligar" depois de tirar o mudo, o "desligar" antes de pôr, e poupado pelo
 * corte. Quem chama marca `data-sfx="off"`, senão o ouvinte global tocaria junto.
 */
export function toggleSfx(): void {
  unlockAudio();
  if (isMuted()) {
    setMuted(false);
    playToggleSound(true);
  } else {
    setMuted(true, playToggleSound(false));
  }
}

/** Liga ou desliga a música do menu e a de batalha (spec 021). O som de ligar/desligar é um efeito: com eles desligados, troca em silêncio. */
export function toggleMusic(): void {
  unlockAudio();
  const muted = !isMusicMuted();
  setMusicMuted(muted);
  if (!isMuted()) playToggleSound(!muted);
}

export interface ToggleHandle {
  el: HTMLButtonElement;
  destroy: () => void;
}

function toggleButton(o: {
  label: (muted: boolean) => string;
  title: (muted: boolean) => string;
  isMuted: () => boolean;
  onChange: (cb: (muted: boolean) => void) => () => void;
  toggle: () => void;
}): ToggleHandle {
  const el = Button({ label: "", variant: "secondary", sfx: "off", onClick: o.toggle });
  const label = el.querySelector(".btn__label")!;
  const sync = (muted: boolean) => {
    label.textContent = o.label(muted);
    el.setAttribute("aria-pressed", String(!muted));
    el.title = o.title(muted);
  };
  sync(o.isMuted());
  return { el, destroy: o.onChange(sync) };
}

/** Botão Música: On/Off (spec 021), para o ☰ e as Opções. */
export function MusicToggle(): ToggleHandle {
  return toggleButton({
    label: musicLabel,
    title: (m) => (m ? "Ativar a música" : "Silenciar a música"),
    isMuted: isMusicMuted,
    onChange: onMusicMuteChange,
    toggle: toggleMusic,
  });
}

/** Botão Efeitos sonoros: On/Off (spec 021), para o ☰ e as Opções. */
export function SfxToggle(): ToggleHandle {
  return toggleButton({
    label: sfxLabel,
    title: (m) => (m ? "Ativar os efeitos sonoros" : "Silenciar os efeitos sonoros"),
    isMuted,
    onChange: onMuteChange,
    toggle: toggleSfx,
  });
}

// Até o fim da spec 021: ☰, login e menu principal ainda usam estes.
export const SoundToggle = SfxToggle;
export const soundLabel = (muted: boolean) => (muted ? "Som: Off" : "Som: On");
export const toggleSound = toggleSfx;

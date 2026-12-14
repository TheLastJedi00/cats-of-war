import { isMuted, onMuteChange, setMuted, unlockAudio } from "../audio/sfx";
import { Button } from "./Button";

/** Botão discreto de som/mudo para o HUD das cenas de jogo. */
export function SoundToggle(): { el: HTMLButtonElement; destroy: () => void } {
  const el = Button({
    label: "",
    variant: "secondary",
    onClick: () => {
      unlockAudio();
      setMuted(!isMuted());
    },
  });
  const label = el.querySelector(".btn__label")!;
  const sync = (muted: boolean) => {
    label.textContent = muted ? "Som: Off" : "Som: On";
    el.setAttribute("aria-pressed", String(!muted));
    el.title = muted ? "Ativar efeitos sonoros e música" : "Silenciar efeitos sonoros e música";
  };
  sync(isMuted());
  const off = onMuteChange(sync);
  return { el, destroy: off };
}

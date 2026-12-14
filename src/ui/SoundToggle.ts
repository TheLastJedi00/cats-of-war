import { isMuted, onMuteChange, setMuted, unlockAudio } from "../audio/sfx";
import { Button } from "./Button";
import { playToggleSound } from "./uiSound";

/** Botão discreto de som/mudo para o HUD das cenas de jogo. */
export function SoundToggle(): { el: HTMLButtonElement; destroy: () => void } {
  const el = Button({
    label: "",
    variant: "secondary",
    // Toca o próprio som (spec 019): o ouvinte global tocaria antes do mudo mudar.
    sfx: "off",
    onClick: () => {
      unlockAudio();
      if (isMuted()) {
        setMuted(false);
        playToggleSound(true);
      } else {
        // O "desligar" toca até o fim, mesmo com o mudo já ligado.
        setMuted(true, playToggleSound(false));
      }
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

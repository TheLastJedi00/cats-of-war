import { isMuted, onMuteChange, setMuted, unlockAudio } from "../audio/sfx";
import { Button } from "./Button";
import { playToggleSound } from "./uiSound";

export function soundLabel(muted: boolean): string {
  return muted ? "Som: Off" : "Som: On";
}

/**
 * Liga ou desliga efeitos e músicas tocando o próprio som (spec 019): o "ligar" depois de
 * tirar o mudo, o "desligar" antes de pôr, e poupado pelo corte. Quem chama marca
 * `data-sfx="off"`, senão o ouvinte global tocaria junto.
 */
export function toggleSound(): void {
  unlockAudio();
  if (isMuted()) {
    setMuted(false);
    playToggleSound(true);
  } else {
    setMuted(true, playToggleSound(false));
  }
}

/** Botão discreto de som/mudo para o HUD das cenas de jogo e o login. */
export function SoundToggle(): { el: HTMLButtonElement; destroy: () => void } {
  const el = Button({ label: "", variant: "secondary", sfx: "off", onClick: toggleSound });
  const label = el.querySelector(".btn__label")!;
  const sync = (muted: boolean) => {
    label.textContent = soundLabel(muted);
    el.setAttribute("aria-pressed", String(!muted));
    el.title = muted ? "Ativar efeitos sonoros e música" : "Silenciar efeitos sonoros e música";
  };
  sync(isMuted());
  const off = onMuteChange(sync);
  return { el, destroy: off };
}

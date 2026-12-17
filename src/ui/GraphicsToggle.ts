import { gfxLabel, graphics, nextGfx, type GraphicsSetting } from "../game/hd/quality";
import { Button } from "./Button";
import type { ToggleHandle } from "./SoundToggle";
import { playToggleSound } from "./uiSound";

/** Troca o nível de gráficos (spec 028): Alto → Médio → Baixo → Alto. A cena aberta aplica na hora. */
export function cycleGraphics(s: GraphicsSetting = graphics()): void {
  s.set(nextGfx(s.level));
  playToggleSound(s.level !== "baixo");
}

/** Botão "Gráficos: X" do ☰ (spec 028); acompanha trocas feitas em outro lugar. */
export function GraphicsToggle(s: GraphicsSetting = graphics()): ToggleHandle {
  const el = Button({ label: "", variant: "secondary", sfx: "off", onClick: () => cycleGraphics(s) });
  const label = el.querySelector(".btn__label")!;
  const sync = () => {
    label.textContent = gfxLabel(s.level);
    el.title = "Luz, sombras e efeitos do cenário";
  };
  sync();
  return { el, destroy: s.onChange(sync) };
}

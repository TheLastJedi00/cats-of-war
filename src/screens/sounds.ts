import type { SfxVoice } from "../audio/sfx";
import { ALL_SOUND_IDS, playSfx, soundDuration, type SoundId } from "../audio/sounds";
import type { Screen } from "../router";
import { h } from "../ui/dom";

/** Zumbido e fim dos especiais (spec 015). */
const isSpecialExtra = (id: SoundId) => id.endsWith("_loop") || id.endsWith("_fim");

const GROUPS: { title: string; test: (id: SoundId) => boolean }[] = [
  { title: "Golpes dos gatos", test: (id) => id.startsWith("atk_") && !id.startsWith("atk_barata") && !isSpecialExtra(id) },
  { title: "Especiais de 10 s: zumbido e fim", test: isSpecialExtra },
  { title: "Golpes da barata", test: (id) => id.startsWith("atk_barata") },
  { title: "Movimento", test: (id) => ["collision", "jump", "jump_bounce", "land", "slip"].includes(id) },
  { title: "Sala", test: (id) => !id.startsWith("atk_") && !["collision", "jump", "jump_bounce", "land", "slip"].includes(id) },
];

/**
 * Banco de sons (spec 011, só em dev): um botão por som do catálogo, para ouvir e ajustar
 * as partituras do chip sem entrar no jogo. Segurar o botão da carga da Barrigada toca
 * enquanto ele estiver pressionado, como no jogo. O zumbido dos especiais (10 s) liga e
 * desliga no mesmo botão.
 */
export const soundsScreen: Screen = (root) => {
  let transpose = 0;
  const semis = h("output", { class: "sounds__semis" }, "0");
  const shift = (d: number) => {
    transpose = Math.max(-12, Math.min(12, transpose + d));
    semis.textContent = String(transpose);
  };
  const button = (id: SoundId) => {
    const b = h("button", { type: "button", class: "btn btn--secondary sounds__btn" }, h("b", {}, id), h("small", {}, `${soundDuration(id).toFixed(2)} s`));
    let voice: SfxVoice | null = null;
    const loop = id.endsWith("_loop");
    b.addEventListener("pointerdown", () => {
      const wasOn = voice !== null && loop && b.classList.contains("is-on");
      voice?.stop();
      voice = wasOn ? null : playSfx(id, { transpose, cooldownMs: 0 });
      if (loop) b.classList.toggle("is-on", !wasOn);
    });
    if (id === "atk_barrigada_carga") for (const ev of ["pointerup", "pointerleave"]) b.addEventListener(ev, () => voice?.stop());
    return b;
  };
  root.append(
    h(
      "main",
      { class: "sounds" },
      h("h1", {}, "Banco de sons (chip 8-bit)"),
      h(
        "p",
        { class: "sounds__bar" },
        "Transpor: ",
        h("button", { type: "button", class: "btn btn--ghost", onclick: () => shift(-1) }, "−"),
        semis,
        h("button", { type: "button", class: "btn btn--ghost", onclick: () => shift(1) }, "+"),
        " semitons",
      ),
      ...GROUPS.map((g) => h("section", {}, h("h2", {}, g.title), h("div", { class: "sounds__grid" }, ...ALL_SOUND_IDS.filter(g.test).map(button)))),
    ),
  );
};

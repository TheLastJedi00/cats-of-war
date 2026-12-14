import { getCharacter } from "../data/characters";
import { messBonus, nightPoints, starsFor, totalPoints, type ScoreJSON } from "../match/score";
import { TOTAL_ROACHES } from "../match/night";
import { CATS, type CatId } from "../net/MatchService";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";

export interface MatchResult {
  score: ScoreJSON;
  /** Nome de quem jogou com cada gato. */
  players: Partial<Record<CatId, string>>;
  /** Medidor de bagunça (spec 008), %. */
  messPct: number;
}

/**
 * Resultado da noite (spec 009): estrelas pelas derrotadas, pontos da noite, bônus da
 * bagunça, total e a linha de cada gato. Devolve o elemento e a limpeza dos sprites.
 */
export function ResultView(r: MatchResult, onExit: () => void): { el: HTMLElement; destroy(): void } {
  const killed = r.score.killed;
  const stars = starsFor(killed);
  const animators: ReturnType<typeof SpriteAnimator>[] = [];

  const rows = CATS.filter((c) => r.players[c]).map((c) => {
    const char = getCharacter(c);
    const st = r.score.byCat[c];
    const anim = SpriteAnimator(c, stars.stars > 0 ? "stand" : "sit", 2);
    animators.push(anim);
    return h(
      "tr",
      { class: `result__row match__cat--${char.class}` },
      h("td", { class: "result__who" }, anim.el, h("span", {}, h("b", {}, r.players[c]!), " ", char.name, " ", Badge(char.class))),
      h("td", {}, String(st?.killed ?? 0)),
      h("td", {}, String(st?.damage ?? 0)),
      h("td", {}, String(st?.chineladas ?? 0)),
      h("td", {}, String(st?.faints ?? 0)),
    );
  });

  const el = h(
    "div",
    { class: "result", role: "dialog", "aria-label": "Resultado da noite" },
    h(
      "section",
      { class: "result__card panel" },
      h("p", { class: "result__dawn" }, "04:00 — Amanheceu"),
      h("p", { class: `result__stars is-${stars.stars}`, "aria-label": `${stars.stars} de 3 estrelas` }, ...[1, 2, 3].map((i) => h("span", { class: i <= stars.stars ? "is-on" : "" }, "★"))),
      h("h1", { class: "result__title" }, stars.label),
      h(
        "dl",
        { class: "result__score" },
        h("dt", {}, "Derrotadas"),
        h("dd", {}, `${killed} / ${TOTAL_ROACHES}`),
        h("dt", {}, "Pontos da noite"),
        h("dd", {}, String(nightPoints(killed))),
        h("dt", {}, `Bônus da bagunça (${r.messPct}%)`),
        h("dd", {}, `+${messBonus(r.messPct)}`),
        h("dt", { class: "result__total" }, "Total"),
        h("dd", { class: "result__total" }, String(totalPoints(killed, r.messPct))),
      ),
      h(
        "table",
        { class: "result__cats" },
        h("thead", {}, h("tr", {}, h("th", {}, "Gato"), h("th", {}, "Derrotadas"), h("th", {}, "Dano"), h("th", {}, "Chineladas"), h("th", {}, "Desmaios"))),
        h("tbody", {}, ...rows),
      ),
      Button({ label: "Voltar ao menu", sfx: "back", block: true, onClick: onExit }),
    ),
  );
  return { el, destroy: () => animators.forEach((a) => a.destroy()) };
}

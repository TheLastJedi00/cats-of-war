import { getCharacter } from "../data/characters";
import { AWARD_DEFS, buildPodium, type AwardId } from "../match/awards";
import { TOTAL_ROACHES } from "../match/night";
import { applyRankGain, loadLocalRankPoints, saveLocalRankPoints } from "../match/ranks";
import {
  houseScoreBreakdown,
  multiRankPoints,
  soloRankPoints,
  starsFor,
  type ScoreJSON,
} from "../match/score";
import type { WhimSummary } from "../match/whims";
import { CATS, type CatId } from "../net/MatchService";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { RankProgressBar } from "../ui/RankBadge";
import { SpriteAnimator } from "../ui/SpriteAnimator";

export interface MatchResult {
  score: ScoreJSON;
  /** Nome de quem jogou com cada gato. */
  players: Partial<Record<CatId, string>>;
  /** Medidor de bagunça (spec 008), %. */
  messPct: number;
  solo?: boolean;
  myCat?: CatId;
  seed?: number;
  whimsCompleted?: WhimSummary[];
}

const AWARD_GLYPH: Record<AwardId, string> = {
  muralha: "🛡",
  acrobata: "⚡",
  chinelo: "🩴",
  intocavel: "✦",
  critico: "★",
  caos: "💥",
};

/**
 * Resultado da noite (spec 009 + spec 024):
 * 1. Resultado da Casa (estrelas, bônus com selo NOVO e total)
 * 2. Prêmios Surpresa (multi: 2 cartas virando) / Desafios da Noite (solo)
 * 3. Pódio em degraus + tabela de detalhamento (multi)
 * 4. Barra de Patente (Solo ou Multiplayer, separados)
 * No celular deitado, exibe os blocos em etapas com botão "Próximo".
 */
export function ResultView(r: MatchResult, onExit: () => void): { el: HTMLElement; destroy(): void } {
  const activeCats = CATS.filter((c) => r.players[c]);
  const solo = r.solo ?? activeCats.length <= 1;
  const myCat: CatId = r.myCat ?? activeCats[0] ?? "chico";
  const killed = r.score.killed;
  const stars = starsFor(killed);
  const house = houseScoreBreakdown(r.score, r.messPct);
  const animators: ReturnType<typeof SpriteAnimator>[] = [];
  const timers: number[] = [];

  const bonusRow = (label: string, value: number, isNew = false) => [
    h("dt", { class: value === 0 ? "is-zero" : "" }, label, isNew ? h("span", { class: "result__new" }, "NOVO") : ""),
    h("dd", { class: value === 0 ? "is-zero" : "" }, `+${value}`),
  ];

  // ---------- Etapa 1: Resultado da Casa ----------
  const stepHouse = h(
    "div",
    { class: "result__step" },
    h("p", { class: "result__dawn" }, "04:00 — Amanheceu"),
    h(
      "p",
      { class: `result__stars is-${stars.stars}`, "aria-label": `${stars.stars} de 3 estrelas` },
      ...[1, 2, 3].map((i) => h("span", { class: i <= stars.stars ? "is-on" : "" }, "★")),
    ),
    h("h1", { class: "result__title" }, stars.label),
    h(
      "dl",
      { class: "result__score" },
      h("dt", {}, "Derrotadas"),
      h("dd", {}, `${killed} / ${TOTAL_ROACHES}`),
      h("dt", {}, "Abates (+10)"),
      h("dd", {}, `+${house.kills}`),
      ...bonusRow(`Chineladas (${house.chineladaCount} × 25)`, house.chineladas, true),
      ...bonusRow(`Limpeza rápida (${house.fastClearSec} s × 2)`, house.fastClear, true),
      ...bonusRow(`Esquivas perfeitas (${house.dodgeCount} × 5)`, house.dodges, true),
      ...bonusRow(
        house.totalFaints === 0
          ? "Noite intacta (0 desmaios)"
          : `Noite intacta (${house.totalFaints} desmaio${house.totalFaints === 1 ? "" : "s"})`,
        house.intactNight,
        true,
      ),
      ...bonusRow(`Bônus da bagunça (${house.messPct}%)`, house.mess),
      h("dt", { class: "result__total" }, "Total da Casa"),
      h("dd", { class: "result__total" }, String(house.total)),
    ),
  );

  const steps: HTMLElement[] = [stepHouse];
  let myRankGain = 0;

  if (!solo) {
    const podium = buildPodium(activeCats, r.score, r.seed ?? 1);

    // ---------- Etapa 2 (Multi): Prêmios Surpresa (2 cartas virando) ----------
    const awardCards = podium.awards.map((a, idx) => {
      const winnerNames = a.winners.map((c) => `${r.players[c] ?? getCharacter(c).name} (${getCharacter(c).name})`).join(" & ");
      const card = h(
        "div",
        { class: "result__award-card" },
        h("div", { class: "result__award-back" }, "?"),
        h(
          "div",
          { class: "result__award-front" },
          h("span", { class: "result__award-icon" }, AWARD_GLYPH[a.id]),
          h("strong", {}, a.name),
          h("small", {}, a.criteria),
          h("p", { class: "result__award-winner" }, winnerNames),
          h("span", { class: "result__award-pts" }, `+${a.points} DESTAQUE`),
        ),
      );
      timers.push(window.setTimeout(() => card.classList.add("is-flipped"), 450 + idx * 650));
      return card;
    });

    if (awardCards.length > 0) {
      steps.push(
        h(
          "div",
          { class: "result__step" },
          h("h2", { class: "result__subtitle" }, "Prêmios Surpresa"),
          h("div", { class: "result__awards" }, ...awardCards),
        ),
      );
    }

    // ---------- Etapa 3 (Multi): Pódio em degraus + Tabela de detalhamento ----------
    // Ordem visual do pódio: 2º à esquerda, 1º no centro, 3º à direita.
    const visualOrder = [podium.entries[1], podium.entries[0], podium.entries[2]].filter(Boolean);
    const podiumEl = h(
      "div",
      { class: "result__podium" },
      ...visualOrder.map((e) => {
        const char = getCharacter(e.cat);
        const anim = SpriteAnimator(e.cat, e.place === 3 ? "sit" : "stand", 2);
        animators.push(anim);
        return h(
          "div",
          { class: `result__podium-col is-place-${e.place} match__cat--${char.class}` },
          e.isAlpha ? h("span", { class: "result__alpha-tag" }, "👑 Gato Alfa") : h("span", { class: "result__place-tag" }, `${e.place}º`),
          anim.el,
          h("b", { class: "result__podium-name" }, r.players[e.cat] ?? char.name),
          h("span", { class: "result__podium-pts" }, `${e.highlightTotal} pts`),
          h("div", { class: "result__podium-step" }, `${e.place}º`),
        );
      }),
    );

    const rows = podium.entries.map((e) => {
      const char = getCharacter(e.cat);
      const st = r.score.byCat[e.cat];
      const rankPts = multiRankPoints({ stars: stars.stars, place: e.place, faints: st?.faints ?? 0 });
      if (e.cat === myCat) myRankGain = rankPts.total;
      const icons = e.awardsWon.map((id) => h("span", { class: "result__mini-award", title: AWARD_DEFS[id].name }, AWARD_GLYPH[id]));
      return h(
        "tr",
        { class: `result__row match__cat--${char.class}${e.cat === myCat ? " is-me" : ""}` },
        h("td", { class: "result__who" }, h("b", {}, `${e.place}º `), r.players[e.cat] ?? char.name, " ", Badge(char.class), ...icons),
        h("td", {}, `${Math.floor(e.bellSec)}s · ${e.bellPoints}`),
        h("td", {}, `${e.whimsWon} (${e.whimPoints})`),
        h("td", {}, String(e.awardPoints)),
        h("td", {}, h("b", {}, String(e.highlightTotal))),
        h("td", { class: "result__rank-gain" }, `+${rankPts.total}`),
      );
    });

    steps.push(
      h(
        "div",
        { class: "result__step" },
        h("h2", { class: "result__subtitle" }, "Pódio da Noite"),
        podiumEl,
        h(
          "table",
          { class: "result__cats" },
          h(
            "thead",
            {},
            h("tr", {}, h("th", {}, "Gato"), h("th", {}, "Guizo"), h("th", {}, "Caprichos"), h("th", {}, "Prêmios"), h("th", {}, "Destaque"), h("th", {}, "Patente")),
          ),
          h("tbody", {}, ...rows),
        ),
        h("p", { class: "result__legend" }, "Patente Multi = Base da Casa (estrelas) + Pódio (50/25/10) + Sem desmaio (+15)."),
      ),
    );
  } else {
    // ---------- Etapa 2 (Solo): Desafios da Noite + Pontos de Patente Solo ----------
    const st = r.score.byCat[myCat];
    const whims = r.whimsCompleted ?? [];
    const completedCount = whims.filter((w) => w.completed).length;
    const soloPts = soloRankPoints({
      stars: stars.stars,
      whimsCompleted: completedCount,
      faints: st?.faints ?? 0,
      chineladas: st?.chineladas ?? 0,
      messPct: r.messPct,
    });
    myRankGain = soloPts.total;

    const whimItems =
      whims.length > 0
        ? whims.map((w) =>
            h(
              "li",
              { class: `result__whim-item ${w.completed ? "is-ok" : "is-miss"}` },
              h("span", {}, `${w.name} (meta ${w.target})`),
              h("b", {}, w.completed ? "✓ +25" : `✗ ${w.achieved}/${w.target}`),
            ),
          )
        : [h("li", { class: "result__whim-item is-miss" }, h("span", {}, "Nenhum desafio concluído"), h("b", {}, "+0"))];

    steps.push(
      h(
        "div",
        { class: "result__step" },
        h("h2", { class: "result__subtitle" }, "Desafios da Noite & Patente Solo"),
        h("ul", { class: "result__whim-list" }, ...whimItems),
        h(
          "dl",
          { class: "result__score" },
          ...bonusRow(`Base da Casa (${stars.stars}★)`, soloPts.houseBase),
          ...bonusRow(`Desafios da Noite (${completedCount}/2)`, soloPts.whims),
          ...bonusRow("Sem desmaios", soloPts.cleanRun),
          ...bonusRow(`Chineladas (${st?.chineladas ?? 0})`, soloPts.chineladas),
          ...bonusRow(`Bagunça — ${soloPts.messTier} (${Math.round(r.messPct)}%)`, soloPts.mess),
          h("dt", { class: "result__total" }, "Pontos de Patente Solo"),
          h("dd", { class: "result__total" }, `+${soloPts.total}`),
        ),
      ),
    );
  }

  // ---------- Etapa Final: Barra de Patente (Solo ou Multi, separados) ----------
  const queue = solo ? "solo" : "multi";
  const beforePts = loadLocalRankPoints(queue);
  const rankRes = applyRankGain(beforePts, myRankGain);
  saveLocalRankPoints(queue, rankRes.after);

  steps.push(h("div", { class: "result__step" }, RankProgressBar(queue, rankRes)));

  // ---------- Modo em etapas no celular deitado ----------
  let currentStep = 0;
  const isCompactLandscape = typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-height: 520px)").matches
    : false;

  const nextBtn = Button({
    label: "Próximo",
    variant: "primary",
    block: true,
    onClick: () => {
      if (currentStep < steps.length - 1) {
        currentStep++;
        syncSteps();
      } else {
        onExit();
      }
    },
  });
  const exitBtn = Button({ label: "Voltar ao menu", sfx: "back", block: true, onClick: onExit });

  function syncSteps() {
    if (!isCompactLandscape) {
      for (const st of steps) st.hidden = false;
      nextBtn.hidden = true;
      exitBtn.hidden = false;
      return;
    }
    steps.forEach((st, idx) => {
      st.hidden = idx !== currentStep;
    });
    const last = currentStep >= steps.length - 1;
    nextBtn.hidden = last;
    exitBtn.hidden = !last;
  }
  syncSteps();

  const el = h(
    "div",
    { class: `result${isCompactLandscape ? " is-stepped" : ""}`, role: "dialog", "aria-label": "Resultado da noite" },
    h("section", { class: "result__card panel result__card--v2" }, ...steps, h("div", { class: "result__actions" }, nextBtn, exitBtn)),
  );

  return {
    el,
    destroy: () => {
      timers.forEach((id) => clearTimeout(id));
      animators.forEach((a) => a.destroy());
    },
  };
}

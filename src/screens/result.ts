import { getCharacter } from "../data/characters";
import { getMob, MOBS, mobSpriteUrl, newlyUnlockedMobs, type MobId } from "../data/mobs";
import { AWARD_DEFS, buildPodium, type AwardId } from "../match/awards";
import { TOTAL_ROACHES } from "../match/night";
import { applyRankGain } from "../match/ranks";
import {
  houseScoreBreakdown,
  mobPoints,
  multiRankPoints,
  soloRankPoints,
  starsFor,
  type ScoreJSON,
} from "../match/score";
import type { WhimSummary } from "../match/whims";
import { CATS, type CatId } from "../net/MatchService";
import { matchDelta, playerStats, pointsOf, type PlayerStatsService } from "../stats";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { PixelIcon, RankProgressBar, type PixelGlyph } from "../ui/RankBadge";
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
  /** Spec 030: mobs da noite (105 só com baratas; 126 com mariposas). Sem isso, 105. */
  totalMobs?: number;
}

/**
 * Conta dos abates (spec 030): "88 × 10" com um mob só; "88 × 10 + 18 × 15" quando a
 * noite teve mais de um. Sem `byMob` (placar antigo), tudo é barata.
 */
export function killsCalc(score: Pick<ScoreJSON, "killed" | "byMob">): string {
  const by = Object.entries(score.byMob ?? {}).filter(([, n]) => (n ?? 0) > 0) as [MobId, number][];
  if (by.length <= 1) {
    const mob = by[0]?.[0] ?? "barata";
    return `${score.killed} × ${mobPoints(mob)}`;
  }
  const order = (id: MobId) => MOBS.findIndex((m) => m.id === id);
  return by
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([id, n]) => `${n} × ${mobPoints(id)}`)
    .join(" + ");
}

/** Ícone pixel art de cada Prêmio Surpresa (fix da spec 024: sem emojis). */
const AWARD_GLYPH: Record<AwardId, PixelGlyph> = {
  muralha: "shield",
  acrobata: "jump",
  chinelo: "slipper",
  intocavel: "feather",
  critico: "spark",
  caos: "chaos",
};

/** Mesma condição de "celular deitado" do resto do app (tokens.css / spec 014). */
const COMPACT_LANDSCAPE = "(max-height: 500px)";
const fmt = (n: number) => n.toLocaleString("pt-BR");

/**
 * Resultado da noite (spec 009 + spec 024):
 * 1. Resultado da Casa (estrelas, bônus com selo NOVO e total)
 * 2. Prêmios Surpresa (multi: 2 cartas virando) / Desafios da Noite (solo)
 * 3. Pódio em degraus + tabela de detalhamento (multi)
 * 4. Barra de Patente (Solo ou Multiplayer, separados)
 * No celular deitado, exibe os blocos em etapas com botão "Próximo".
 * Spec 025: soma a partida às estatísticas do jogador (`stats`) uma vez, ao montar.
 */
export function ResultView(
  r: MatchResult,
  onExit: () => void,
  stats: PlayerStatsService = playerStats,
): { el: HTMLElement; destroy(): void } {
  const activeCats = CATS.filter((c) => r.players[c]);
  const solo = r.solo ?? activeCats.length <= 1;
  const myCat: CatId = r.myCat ?? activeCats[0] ?? "chico";
  const killed = r.score.killed;
  const total = r.totalMobs ?? TOTAL_ROACHES;
  const stars = starsFor(killed, total);
  const house = houseScoreBreakdown(r.score, r.messPct, total);
  const animators: ReturnType<typeof SpriteAnimator>[] = [];
  const timers: number[] = [];

  // A conta ("6 × 25") fica num span à parte, que some em telas estreitas (fix 024).
  const bonusRow = (label: string, value: number, isNew = false, calc = "") => [
    h(
      "dt",
      { class: value === 0 ? "is-zero" : "" },
      label,
      calc ? h("span", { class: "result__calc" }, `(${calc})`) : "",
      isNew ? h("span", { class: "result__new" }, "NOVO") : "",
    ),
    h("dd", { class: value === 0 ? "is-zero" : "" }, `+${fmt(value)}`),
  ];

  // ---------- Etapa 1: Resultado da Casa ----------
  const stepHouse = h(
    "div",
    { class: "result__step result__step--house" },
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
      h("dd", {}, `${killed} / ${total}`),
      ...bonusRow("Abates", house.kills, false, killsCalc(r.score)),
      ...bonusRow("Chineladas", house.chineladas, true, `${house.chineladaCount} × 25`),
      ...bonusRow("Limpeza rápida", house.fastClear, true, `${house.fastClearSec} s × 2`),
      ...bonusRow("Esquivas perfeitas", house.dodges, true, `${house.dodgeCount} × 5`),
      ...bonusRow(
        "Noite intacta",
        house.intactNight,
        true,
        stars.stars === 0
          ? "precisa de 1★"
          : `${house.totalFaints} desmaio${house.totalFaints === 1 ? "" : "s"}`,
      ),
      ...bonusRow("Bônus da bagunça", house.mess, false, `${house.messPct}%`),
      h("dt", { class: "result__total" }, "Total da Casa"),
      h("dd", { class: "result__total" }, fmt(house.total)),
    ),
  );

  const steps: HTMLElement[] = [stepHouse];
  let myRankGain = 0;
  let myAlpha = false;
  let myAwards: AwardId[] = [];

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
          h("span", { class: "result__award-icon" }, PixelIcon(AWARD_GLYPH[a.id], 24)),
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
          { class: "result__step result__step--awards" },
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
          e.isAlpha ? h("span", { class: "result__alpha-tag" }, PixelIcon("crown", 20), "Gato Alfa") : h("span", { class: "result__place-tag" }, " "),
          anim.el,
          h("b", { class: "result__podium-name", title: r.players[e.cat] ?? char.name }, r.players[e.cat] ?? char.name),
          h("span", { class: "result__podium-pts" }, `${fmt(e.highlightTotal)} pts`),
          h("div", { class: "result__podium-step" }, `${e.place}º`),
        );
      }),
    );

    const rows = podium.entries.map((e) => {
      const char = getCharacter(e.cat);
      const st = r.score.byCat[e.cat];
      const rankPts = multiRankPoints({ stars: stars.stars, place: e.place, faints: st?.faints ?? 0 });
      if (e.cat === myCat) {
        myRankGain = rankPts.total;
        myAlpha = e.isAlpha;
        myAwards = e.awardsWon;
      }
      const icons = e.awardsWon.map((id) => h("span", { class: "result__mini-award" }, PixelIcon(AWARD_GLYPH[id], 16, AWARD_DEFS[id].name)));
      return h(
        "tr",
        { class: `result__row match__cat--${char.class}${e.cat === myCat ? " is-me" : ""}` },
        h(
          "td",
          { class: "result__who" },
          h("span", { class: "result__who-inner" }, h("b", {}, `${e.place}º`), r.players[e.cat] ?? char.name, Badge(char.class), ...icons),
        ),
        // Fix 024.2: data-label vira o rótulo de cada valor quando a tabela vira cartões no celular.
        h("td", { class: "result__bell", "data-label": "Guizo" }, `${Math.floor(e.bellSec)}s (+${e.bellPoints})`),
        h("td", { "data-label": "Caprichos" }, `${e.whimsWon} (${e.whimPoints})`),
        h("td", { "data-label": "Prêmios" }, String(e.awardPoints)),
        h("td", { "data-label": "Destaque" }, h("b", {}, String(e.highlightTotal))),
        h("td", { class: "result__rank-gain", "data-label": "Patente" }, `+${rankPts.total}`),
      );
    });

    steps.push(
      h(
        "div",
        { class: "result__step result__step--podium" },
        h("h2", { class: "result__subtitle" }, "Pódio da Noite"),
        podiumEl,
        h(
          "div",
          { class: "result__podium-detail" },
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
        h("p", { class: "result__legend" }, "Patente Multi = Base da Casa (estrelas) + Pódio (50/25/10) + Sem desmaio (+15, com 1★ ou mais)."),
        ),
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
        { class: "result__step result__step--solo" },
        h("h2", { class: "result__subtitle" }, "Desafios da Noite & Patente Solo"),
        h("ul", { class: "result__whim-list" }, ...whimItems),
        h(
          "dl",
          { class: "result__score" },
          ...bonusRow("Base da Casa", soloPts.houseBase, false, `${stars.stars}★`),
          ...bonusRow("Desafios da Noite", soloPts.whims, false, `${completedCount}/2`),
          ...bonusRow("Sem desmaios", soloPts.cleanRun, false, stars.stars === 0 ? "precisa de 1★" : ""),
          ...bonusRow("Chineladas", soloPts.chineladas, false, `${st?.chineladas ?? 0} × 10`),
          ...bonusRow(`Bagunça: ${soloPts.messTier}`, soloPts.mess, false, `${Math.round(r.messPct)}%`),
          h("dt", { class: "result__total" }, "Pontos de Patente Solo"),
          h("dd", { class: "result__total" }, `+${soloPts.total}`),
        ),
      ),
    );
  }

  // ---------- Etapa Final: Barra de Patente (Solo ou Multi, separados) ----------
  const queue = solo ? "solo" : "multi";
  const before = stats.current();
  const beforePts = pointsOf(before, queue);
  const rankRes = applyRankGain(beforePts, myRankGain);
  // Spec 030: mob que estava bloqueado nas duas filas e liberou agora.
  const after = { soloPoints: before.soloPoints, multiPoints: before.multiPoints, [queue === "solo" ? "soloPoints" : "multiPoints"]: rankRes.after };
  const unlocked = newlyUnlockedMobs(before, after);
  // Spec 025: grava no Firestore (ou localStorage) sem travar a tela; sem rede, fica na fila.
  const mine = r.score.byCat[myCat];
  void stats
    .recordMatch(
      matchDelta({ solo, rankGain: myRankGain, killed: mine?.killed, faints: mine?.faints, isAlpha: myAlpha, awardsWon: myAwards }),
    )
    .catch(() => undefined);

  steps.push(
    h(
      "div",
      { class: "result__step result__step--rank" },
      RankProgressBar(queue, rankRes),
      ...unlocked.map((m) => unlockBanner(m.id)),
    ),
  );

  // ---------- Modo em etapas no celular deitado ----------
  let currentStep = 0;
  const isCompactLandscape = typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(COMPACT_LANDSCAPE).matches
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

/** "Novo mob desbloqueado" abaixo da barra de patente (spec 030). */
function unlockBanner(id: MobId): HTMLElement {
  const m = getMob(id);
  return h(
    "div",
    { class: "result__unlock", role: "status" },
    h("span", { class: "result__unlock-icon", style: `background-image: url(${mobSpriteUrl(id, "idle", "right")})`, "aria-hidden": "true" }),
    h(
      "p",
      {},
      h("b", {}, "NOVO MOB DESBLOQUEADO"),
      "Novo mob desbloqueado: ",
      h("strong", {}, m.name),
      " — liberada na Dex, no Treino e nas próximas noites!",
    ),
  );
}

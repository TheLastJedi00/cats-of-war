import { getCharacter } from "../data/characters";
import type { MatchHud } from "../game/MatchScene";
import type { CatId } from "../net/MatchService";
import { Button } from "../ui/Button";
import { PixelIcon } from "../ui/RankBadge";
import { h } from "../ui/dom";

const PHASE: Record<MatchHud["phase"], string> = { prep: "Anoitecendo", night: "Noite", dawn: "Amanheceu" };
const STATUS_CLASS: Record<string, string> = { "por vir": "is-next", entrando: "is-on", encerrada: "is-done" };

/**
 * HUD da partida (spec 009 + spec 024): relógio da noite, pontuação e baratas no topo,
 * aviso das hordas, faixa do Capricho de Gato, painel "Destaque da noite" (multi),
 * toast do Guizo Dourado, painel das 4 hordas e aviso de desmaio.
 */
export function MatchHudView() {
  const clock = h("span", { class: "night__clock" }, "23:50");
  const phase = h("span", { class: "night__phase" }, PHASE.prep);
  const points = h("b", { class: "night__points" }, "0");
  const killed = h("span", { class: "night__killed" }, "0 / 105");
  const alive = h("span", { class: "night__alive" }, "0");
  const top = h(
    "div",
    { class: "night__top panel", "aria-live": "off" },
    h("div", { class: "night__time" }, clock, phase),
    h("div", { class: "night__stat" }, h("span", { class: "night__label" }, "Pontos"), points),
    h("div", { class: "night__stat" }, h("span", { class: "night__label" }, "Derrotadas"), killed),
    h("div", { class: "night__stat" }, h("span", { class: "night__label" }, "Na sala"), alive),
  );

  const warnText = h("span", { class: "night__warn-text" });
  const warnSecs = h("b", { class: "night__warn-secs" });
  // Fix 024.3: o aviso do Capricho vem junto com o da horda, numa linha a mais do mesmo card.
  const warnWhim = h("span", { class: "night__warn-whim" });
  warnWhim.hidden = true;
  const warn = h(
    "div",
    { class: "night__warn", role: "status" },
    h("span", { class: "night__warn-title" }, "Vem horda!"),
    warnText,
    warnSecs,
    warnWhim,
  );
  warn.hidden = true;

  // Spec 024: Faixa do Capricho de Gato (abaixo do placar do topo).
  const whimTitle = h("span", { class: "night__whim-title" });
  const whimRule = h("span", { class: "night__whim-rule" });
  const whimScores = h("div", { class: "night__whim-scores" });
  const whimSecs = h("b", { class: "night__whim-secs" });
  // Fix 024.3: no celular só esta linha aparece (nome · progresso · segundos), no canto.
  const whimMiniName = h("span", { class: "night__whim-mini-name" });
  const whimMiniTail = h("b", { class: "night__whim-mini-tail" });
  const whimMini = h("div", { class: "night__whim-mini" }, whimMiniName, whimMiniTail);
  const whimFill = h("div", { class: "night__whim-fill" });
  const whimBar = h("div", { class: "night__whim-bar" }, whimFill);
  const whim = h(
    "div",
    { class: "night__whim", role: "status" },
    h("div", { class: "night__whim-head" }, whimTitle, whimSecs),
    whimMini,
    whimRule,
    whimScores,
    whimBar,
  );
  whim.hidden = true;

  // Spec 024: Painel "Destaque da noite" no canto superior direito (oculto no celular).
  const highlightList = h("ol", { class: "night__hl-list" });
  const highlights = h(
    "aside",
    { class: "night__highlights panel", "aria-label": "Destaque da noite" },
    h("p", { class: "night__label" }, "Destaque da noite"),
    highlightList,
  );
  highlights.hidden = true;

  // Spec 024: Toast curto de troca de dono do Guizo Dourado.
  const bellToast = h("div", { class: "night__bell-toast", role: "status" });
  bellToast.hidden = true;

  const list = h("ol", { class: "night__hordes" });
  // Spec 018: aberto pelo item Hordas do menu ☰; o Fechar só aparece com ele aberto.
  const closeBtn = Button({ label: "Fechar", sfx: "back", variant: "secondary", onClick: () => setOpen(false) });
  closeBtn.classList.add("night__panel-close");
  const hordes = h("div", { class: "night__panel panel", id: "night-hordes" }, h("p", { class: "night__label" }, "Hordas"), list, closeBtn);
  const setOpen = (open: boolean) => hordes.classList.toggle("is-open", open);

  const faint = h("div", { class: "night__faint", role: "status" });
  faint.hidden = true;

  let hordesKey = "";
  let hlKey = "";
  let whimScoresKey = "";
  let hlPlaceKey = "";

  /** Fix spec 024: o Destaque fica logo abaixo do painel de Hordas, sem sobrepor. */
  const placeHighlights = () => {
    const visible = hordes.isConnected && getComputedStyle(hordes).display !== "none";
    highlights.style.top = visible ? `${hordes.offsetTop + hordes.offsetHeight + 12}px` : "";
  };

  return {
    els: [top, warn, whim, highlights, bellToast, hordes, faint],
    /** A lista de hordas abre pelo menu ☰ (spec 018) e fecha pelo Fechar. */
    setHordesOpen: setOpen,
    update(s: MatchHud) {
      set(clock, s.clock);
      set(phase, PHASE[s.phase]);
      set(points, String(s.points));
      set(killed, `${s.killed} / ${s.total}`);
      set(alive, String(s.alive));

      warn.hidden = !s.warning;
      if (s.warning) {
        set(warnText, s.warning.text);
        set(warnSecs, String(s.warning.secs));
      }

      // Fix 024.3: o Capricho começa junto com uma horda, então o aviso dele entra no card da horda.
      const whimInWarn = !!s.whim && s.whim.phase === "warn" && !!s.warning;
      warnWhim.hidden = !whimInWarn;
      if (whimInWarn && s.whim) set(warnWhim, `★ Capricho: ${s.whim.name} — ${s.whim.rule}`);

      // Faixa do Capricho. Fix spec 024: com o aviso de horda na tela, desce para logo
      // abaixo dele em vez de sumir (o cronômetro e a meta continuam visíveis).
      whim.hidden = !s.whim || whimInWarn;
      whim.style.top = s.whim && s.warning ? `${warn.offsetTop + warn.offsetHeight + 8}px` : "";
      if (s.whim && !whimInWarn) {
        const w = s.whim;
        whim.classList.toggle("is-warn", w.phase === "warn");
        set(whimTitle, w.phase === "warn" ? `CAPRICHO DE GATO EM ${w.secsLeft}` : `★ ${w.name}`);
        set(whimRule, w.phase === "warn" ? `${w.name} — ${w.rule}` : w.rule);
        set(whimSecs, w.phase === "warn" ? "" : `${w.secsLeft}s`);
        whimBar.hidden = w.phase === "warn";
        whimFill.style.width = `${Math.round(w.progressPct)}%`;

        let scoreText = "";
        if (w.phase === "active") {
          if (w.kind === "guizo_quente") {
            const holder = s.highlights.find((x) => x.hasBell);
            scoreText = holder ? `Com o Guizo: ${holder.username} (${getCharacter(holder.cat).name})` : "Guizo livre na sala!";
          } else if (s.solo) {
            const val = Object.values(w.scores)[0] ?? 0;
            scoreText = `Meta: ${val} / ${w.target}`;
          } else {
            scoreText = s.highlights
              .map((x) => `${x.username}: ${w.scores[x.cat as CatId] ?? 0}`)
              .join(" · ");
          }
        }
        set(whimMiniName, `★ ${w.name}`);
        set(whimMiniTail, [w.phase === "active" ? miniProgress(s, w) : "", `${w.secsLeft}s`].filter(Boolean).join(" · "));
        if (scoreText !== whimScoresKey) {
          whimScoresKey = scoreText;
          set(whimScores, scoreText);
        }
        whimScores.hidden = !scoreText;
      }

      // Painel "Destaque da noite" (multiplayer)
      const showHl = !s.solo && s.highlights.length > 0;
      highlights.hidden = !showHl;
      if (showHl) {
        const nextHlKey = s.highlights.map((x) => `${x.uid}:${x.points}:${x.hasBell ? 1 : 0}`).join("|");
        const placeKey = `${hordesKey}|${innerWidth}x${innerHeight}|${hordes.className}`;
        if (placeKey !== hlPlaceKey) {
          hlPlaceKey = placeKey;
          placeHighlights();
        }
        if (nextHlKey !== hlKey) {
          hlKey = nextHlKey;
          highlightList.replaceChildren(
            ...s.highlights.map((x, idx) => {
              const char = getCharacter(x.cat);
              return h(
                "li",
                { class: `night__hl-row match__cat--${char.class}${x.isMe ? " is-me" : ""}` },
                h("span", { class: "night__hl-pos" }, `${idx + 1}º`),
                h(
                  "span",
                  { class: "night__hl-name" },
                  x.username,
                  h("small", {}, ` · ${char.name}`),
                  x.hasBell ? h("span", { class: "night__bell-dot" }, PixelIcon("bell", 14, "Com o Guizo Dourado")) : "",
                ),
                h("b", { class: "night__hl-pts" }, String(x.points)),
              );
            }),
          );
        }
      }

      // Toast curto do Guizo
      bellToast.hidden = !s.bellToast;
      if (s.bellToast) set(bellToast, s.bellToast);

      const key = s.hordes.map((x) => x.hour + x.status + x.text).join("|");
      if (key !== hordesKey) {
        hordesKey = key;
        list.replaceChildren(
          ...s.hordes.map((x) =>
            h("li", { class: `night__horde ${STATUS_CLASS[x.status] ?? ""}` }, h("b", {}, x.hour), h("span", {}, x.text), h("i", {}, x.status)),
          ),
        );
      }
      faint.hidden = s.faintLeft === null;
      if (s.faintLeft !== null) set(faint, `Desmaiou! Volta em ${s.faintLeft} s`);
    },
  };
}

function set(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/** Progresso do Capricho numa palavra, para a faixa compacta do celular (fix 024.3). */
function miniProgress(s: MatchHud, w: NonNullable<MatchHud["whim"]>): string {
  if (w.kind === "guizo_quente") return s.highlights.find((x) => x.hasBell)?.username ?? "livre";
  if (s.solo) return `${Object.values(w.scores)[0] ?? 0}/${w.target}`;
  let best: { name: string; pts: number } | null = null;
  for (const x of s.highlights) {
    const pts = w.scores[x.cat as CatId] ?? 0;
    if (pts > 0 && (!best || pts > best.pts)) best = { name: x.username, pts };
  }
  return best ? `${best.name} ${best.pts}` : "";
}

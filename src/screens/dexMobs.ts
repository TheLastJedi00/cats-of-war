import { dexMobs } from "../data/dex";
import type { Screen } from "../router";
import { h } from "../ui/dom";
import { DexTop } from "./dex";

/** Catálogo de mobs hostis. Vazio até a spec 007. */
export const dexMobsScreen: Screen = (root) => {
  const top = DexTop("Mobs hostis", "/dex");
  const mobs = dexMobs();
  const body = mobs.length
    ? h("p", {}, "")
    : h(
        "section",
        { class: "dex-empty panel" },
        h("span", { class: "dex-empty__art", "aria-hidden": "true" }),
        h("p", { class: "dex-empty__text" }, "Nenhum mob hostil catalogado ainda. Eles aparecem aqui quando entram no jogo."),
      );
  root.append(h("main", { class: "dex" }, top.el, body));
  return top.destroy;
};

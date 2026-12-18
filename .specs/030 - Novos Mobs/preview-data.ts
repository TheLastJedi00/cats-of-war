// Dados do preview da spec 030, calculados com o código real do jogo (rodado com tsx pelo build-preview.mjs):
// tabela "Contra cada gato" da Barata e da Mariposa proposta, patentes e estrelas proporcionais.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mobHitOnCat, patadaOnMob, patadasToDefeat } from "../../src/combat/mobDamage";
import { CHARACTERS } from "../../src/data/characters";
import { catDerived } from "../../src/data/dex";
import { getMob, mobReduction, MOB_RULES, type Mob } from "../../src/data/mobs";
import { RANKS } from "../../src/match/ranks";

const dir = dirname(fileURLToPath(import.meta.url));
const moth = JSON.parse(readFileSync(join(dir, "mariposa.json"), "utf8")) as Mob & Record<string, unknown>;
const barata = {
  ...getMob("barata"),
  unlockRank: "filhote_de_caixa",
  points: 10,
  allowedEntries: ["porta", "janela", "cozinha"],
  flying: false,
  lightReaction: "flee",
};

const table = (m: Mob) =>
  CHARACTERS.map((c) => ({
    id: c.id,
    name: c.name,
    cls: c.class,
    patada: patadaOnMob(c, m),
    toDefeat: patadasToDefeat(c, m),
    hits: m.attacks.map((a) => (a.damageBase > 0 ? mobHitOnCat(a.damageBase, c) : 0)),
    detection: catDerived(c).detection,
  }));

const withDerived = (m: Mob) => ({ ...m, reductionPct: Math.round(mobReduction(m) * 100), table: table(m) });

const stars = (total: number) => [40, 70, 95].map((n) => Math.round(total * (n / 105)));

process.stdout.write(
  JSON.stringify({
    rules: MOB_RULES,
    mobs: [withDerived(barata as Mob), withDerived(moth)],
    ranks: RANKS,
    stars: { 105: stars(105), 126: stars(126) },
  }),
);

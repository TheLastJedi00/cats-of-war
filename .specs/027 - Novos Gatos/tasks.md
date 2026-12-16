# Tasks — Spec 027: Novos Gatos

Referência: [context.md](./context.md) · [preview.html](./preview.html) · depende das specs 001, 005, 006, 008, 009, 011, 015, 022 e 024

Uma branch `feat/027-<fase>` por fase e um commit por task. No fim, merge em `release/027-novos-gatos`.

## 0. Validação

- [x] 0.1 Decisões: **Cabral** (All-Rounder, Fúria) e **Coraline** (Support, Cuidado); especiais de `10 s`; cura da Coraline por **itens no chão** (caça e petisco) + *Ronronar* `3 HP/s`; **1 filhote por aliado** (solo/treino: `2`), máx. `3` na partida; crédito dos filhotes para a Coraline; `slow`; Cabral vence Coraline
- [x] 0.2 Revisão do `context.md` e da `preview.html` por você (comando *executar*)

## 1. Dados e sprites — `feat/027-dados-sprites`

- [ ] 1.1 `src/data/characters.json` + `characters.ts`: classes `allrounder`/`support`, fichas do Cabral e da Coraline (atributos, `derived`, `abilities`, forte/fraco), `matchups` e `ANIM_PACE`; `--class-allrounder`/`--class-support` nos tokens; testes de dados
- [ ] 1.2 `src/data/moves.json` + `moves.ts`: `FighterId` com os 5 gatos, os 8 golpes novos, `energySources`, `jump.cats` e `basic.boosted`; `moves.test.ts`/`dex.test.ts`
- [ ] 1.3 `src/data/house.json`: `catSpawn` e `trainingPosts` com 5 posições, Cabral bloqueado embaixo do móvel do Chico e `physicalMoves` (*Bote na Presa* e *Surto Laranja*); `house.test.ts`
- [ ] 1.4 Sprites: pelagens `orangeWhite`/`tuxedo` e acessório `bandaid` no gerador da spec 001, filhote e itens em `scripts/sprites/`; `scripts/export-sprites.mjs` exporta os PNGs; `sprites.test.ts`

## 2. Combate, itens e filhotes — `feat/027-combate`

- [ ] 2.1 Status `slow` (−35% de velocidade): `src/combat/roach.ts`, `SimStatus`, alvos (`Target`, arranhador, barata local e de rede) e ícone; testes
- [ ] 2.2 `src/combat/CatFighter.ts`: Fúria (acúmulos, `+4%`, cura de `15%` com 5, travada no *Surto*), Energia por golpe (Cabral e Coraline), *Surto Laranja* e *Ninhada* de `10 s`, *Ronronar* e cura por item; `CatFighter.test.ts`
- [ ] 2.3 `src/combat/items.ts` (puro): caças e petiscos (vida útil, limite de 3, quem pegou, cura); `items.test.ts`
- [ ] 2.4 `src/match/kittens.ts` (puro) + `MatchSim`: divisão 1 por aliado (solo `2`), troca de parceiro ao desmaiar/sair, máx. 3, patadas a cada `0,6 s` com os atributos da Coraline e crédito para ela; ação `summon`; `kittens.test.ts`/`sim.test.ts`

## 3. Rede, regras e sons — `feat/027-rede`

- [ ] 3.1 Regras RTDB (TDD): testes em `tests/rules/` para os 5 gatos, `slow`, `summon`, itens (`by` gravado uma vez) e sons novos; `scripts/build-database-rules.mjs` + `database.rules.json`
- [ ] 3.2 `CATS` em `MatchService`, placar `byCat` dos 5 gatos, itens no `MatchChannel` (`sendItem`/`onItems`/`takeItem`) em `RtdbMatchChannel` e `LocalMatchChannel`; testes
- [ ] 3.3 `src/audio/sounds.ts`: 9 sons novos (golpes, patadas e `item_comer`) + zumbido/fim dos 2 especiais, 8-bit no estilo Game Boy; `specialSound.ts`; testes de som

## 4. Cenas — `feat/027-cenas`

- [ ] 4.1 `TrainingScene`: golpes do Cabral (*Garrada Larga*, *Bola de Pelo*, *Bote na Presa*, *Surto Laranja*, Fúria e pouso) com efeitos visuais
- [ ] 4.2 `TrainingScene`: golpes da Coraline (*Patada Protetora*, *Presente da Rua*, *Sopro Protetor*, *Ninhada*), itens no chão, filhotes e *Ronronar* no treino/solo
- [ ] 4.3 `MatchScene`: itens pela rede, filhotes vistos por todos, *Ronronar* e cura no pouso aplicados pelo próprio jogador a partir da posição da Coraline

## 5. Telas — `feat/027-telas`

- [ ] 5.1 Seleção (`play`, `pick`, treino) com 5 gatos em desktop e celular; Dex (`dexCats`, `dex`) e cores das classes novas
- [ ] 5.2 `src/ui/CatStatus.ts`: Fúria do Cabral e filhotes/itens da Coraline no painel

## 6. Release e testes — `release/027-novos-gatos`

- [ ] 6.1 Merge das branches `feat/027-*` em `release/027-novos-gatos`
- [ ] 6.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [ ] 6.3 No Chrome (`localhost:4200` com emuladores): treino com Cabral e Coraline, Solo, e partida com 2–3 abas (itens, filhotes, Ronronar)
- [ ] 6.4 Abrir o PR contra a `main`

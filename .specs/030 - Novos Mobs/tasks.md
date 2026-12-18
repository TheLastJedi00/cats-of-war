# Tasks — Spec 030: Novos Mobs (Infraestrutura, Mariposa e Trilha de Patentes)

Referência: [context.md](./context.md) · depende das specs 006, 007, 008, 009, 011, 024, 025, 028 e 029.

Uma branch `feat/030-<fase>` por fase e um commit por task. No fim, merge em `release/030-novos-mobs`.

## 0. Validação

- [x] 0.1 Decisões alinhadas: infra multi-mob + **Mariposa (#M02)** em *Gato de Apartamento* (Tier 2); `15 pts`; 1:5 somando (`105 + 21 = 126`) só por Janela e Cozinha; estrelas proporcionais (`48/84/114`); voo em `level 2` + atração pela TV + pó atordoante sem dano + mergulho anulável; patente do anfitrião no multi; Dex oculta + Treino ao atingir Tier 2 em qualquer fila; trilha horizontal de patentes no perfil
- [x] 0.2 Revisão do `context.md` e `tasks.md` (incoerências corrigidas)
- [x] 0.3 `preview.html` com as mudanças de front (`node build-preview.mjs`): sprites e comportamento da Mariposa, Dex oculta/liberada, Treino, Trilha de Patentes, Resultado e HUD da noite
- [x] 0.4 Aprovação do preview por você (comando *executar*)

## 1. Dados, progressão e sprites — `feat/030-dados-sprites`

- [x] 1.1 `src/data/mobs.json` + `src/data/mobs.ts`: campos `unlockRank`, `points`, `allowedEntries`, `flying`, `flyLevel`, `lightReaction` na Barata (#M01) e ficha completa da **Mariposa (#M02)**; helpers `mobUnlockTier`, `unlockedMobsForTier`, `mobsUnlockedAtRank`, `isMobUnlocked`; `mobs.test.ts` e `dex.test.ts`
- [x] 1.2 `src/match/night.ts` + `src/match/score.ts`: `NightPlan.tier`, `Wave.mob` / `Spawn.mob`, hordas com +21 Mariposas (1:5 somando, só `janela`/`cozinha`, ids `h<h>-<entrada>-m<n>`, uma a cada `3 s`), `totalSpawns(plan)`, `wavesText` por entradas distintas, estrelas proporcionais (`starThresholds` / `starsFor(killed, total)` / `houseScoreBreakdown(..., total)`), `killPoints` e `byMob` no `Scoreboard`; `night.test.ts` e `score.test.ts`
- [x] 1.4 SFX 8-bit da Mariposa em `src/audio/sounds.ts` (`atk_mariposa_po`, `atk_mariposa_mergulho`, `moth_dive_warn`, `moth_interrupt`, `cat_stun`) e mapeamento em `MOB_ATTACK_SOUNDS`; `sounds.test.ts` (antecipada da 3.3: o teste de sons exige som para todo ataque de mob do `mobs.json`)
- [x] 1.3 Sprites da Mariposa (`32×32`, base em `moth.sprites.js` desta spec) em `scripts/sprites/mobs.js` (`idle`, `run`, `windup`, `charge`, `bite`, `hurt`, `dead`), exportação via `scripts/export-sprites.mjs` para `public/assets/sprites/mariposa_*.png`; `src/data/sprites.test.ts`

## 2. IA da Mariposa e simulação — `feat/030-combate-sim`

- [x] 2.1 Interface comum `MobAI` (`src/combat/mobAI.ts`) compartilhada entre `RoachAI` e novos mobs; suporte a `DustCloud` e evento de interrupção/anulação; `RoachWorld.tvTarget()` (`OPEN_WORLD` → `null`, `HouseMap` → ponto no cone da TV)
- [x] 2.1b `src/combat/dust.ts`: `DustGuard` (tontura de `1,0 s`, imunidade de `2,0 s`, ignorado com a Muralha) e nuvens de pó; `dust.test.ts`
- [x] 2.2 `src/combat/moth.ts`: IA pura da Mariposa (voo em `level 2`, ignora obstáculos/poças, atração pela luz da TV ligada, **Pó das Asas** sem dano com atordoamento e limite de nuvens, **Investida Rasante** descendo até o nível do gato, **anulação** ao receber golpe no aviso/mergulho, recuperação vulnerável, status `stun`/`slow`/`blind`/`taunt` e saída ao amanhecer); `src/combat/moth.test.ts`
- [x] 2.3 `src/match/sim.ts`: `MatchSim` instancia `RoachAI` ou `MothAI` conforme `Spawn.mob`, avalia colisões de `DustCloud` (respeitando imunidade pós-stun e `Muralha`), emite `Bite` de `dust` (`base: 0`, `stun`), contabiliza `killPoints`/`byMob` e serializa `m`, `px`, `py`, `pl`, `pt` e estado `interrupted` no `RoachSnap`; `src/match/sim.test.ts`

## 3. Rede, regras RTDB e áudio — `feat/030-rede-audio`

- [x] 3.1 Regras RTDB (TDD): testes em `tests/rules/rtdb-match.test.ts` para `plan.tier`, `roaches/$id` (`m`, `px`, `py`, `pl`, `pt`, estado `interrupted`), `bites` (`kind: "dust"`, `stun`) e `score` (`killPoints`, `byMob`); atualizar `scripts/build-database-rules.mjs` e gerar `database.rules.json` (sem SFX novo na rede)
- [x] 3.2 `src/net/MatchChannel.ts`, `RtdbMatchChannel.ts` e `LocalMatchChannel.ts`: serializar/ler os novos campos de `NightPlan`, `RoachSnap`, `Bite` e `ScoreJSON`; `LocalMatchChannel.test.ts` e `tests/rules/`
- [ ] ~~3.3~~ movida para a 1.4

## 4. Cenas (Treino e Partida) — `feat/030-cenas`

- [x] 4.1 Renderização da Mariposa e nuvens de pó (`src/game/Roach.ts` / `NetRoach.ts` ou generalização `MobSprite` na cena): altura de voo `level 2` com sombra projetada no apoio abaixo (compatível com HD-2D e Falso 3D), partículas de Pó das Asas, faixa de aviso do mergulho e feedback **"INTERROMPIDA!"**
- [x] 4.2 `src/game/TrainingScene.ts` + `src/screens/training.ts`: suporte a soltar Barata ou Mariposa (somente Janela/Cozinha, quando desbloqueada), aplicação de atordoamento do pó no gato com janela de imunidade de `2,0 s` e `Muralha de Pelos`, e interrupção da investida ao acertar golpe
- [x] 4.3 `src/game/MatchScene.ts` + `src/screens/match.ts`: passagem da patente do anfitrião (Multi) ou do jogador (Solo) ao criar `NightPlan`, `totalSpawns(plan)` no HUD e no `MatchResult`, renderização sincronizada das nuvens de pó e interrupções na rede

## 5. Dex oculta, Resultado e Trilha de Patentes — `feat/030-telas-ranking`

- [x] 5.1 `src/screens/dexMobs.ts` + `src/screens/dex.ts` + `src/styles/dex.css`: estado oculto (silhueta + `???` + aviso de patente necessária) para mobs bloqueados, tabela *"Contra cada gato"* dinâmica para ataques de qualquer mob, e contador de mobs catalogados na Dex
- [x] 5.2 `src/ui/PlayerProfileModal.ts` + `src/styles/components.css`: **Trilha Horizontal de Patentes** estilo CoD Mobile com scroll horizontal (`scroll-snap`, swipe, setas `‹`/`›`), alternância Multi/Solo, destaque e centralização na patente atual, pontuação das próximas patentes, selos automáticos de desbloqueio (`mobsUnlockedAtRank`) e rótulo **"Mobs derrotados"**; `PlayerProfileModal.test.ts`
- [x] 5.3 `src/screens/result.ts`: exibir `totalMobs`, estrelas com o `total` da noite, detalhamento de abates com `killPoints` (quando houver múltiplos mobs) e banner comemorativo só para mob que estava bloqueado antes da partida (em qualquer fila) e liberou agora; `result.test.ts`

## 6. Release e testes — `release/030-novos-mobs`

- [x] 6.1 Merge das branches `feat/030-*` em `release/030-novos-mobs`
- [x] 6.2 `npm test`, `npm run test:rules`, `node scripts/build-database-rules.mjs --check` e `npm run build` sem erros
- [ ] 6.3 Testes manuais no Chrome (`localhost:4200` com emuladores):
  - Conta Tier 1 (*Filhote de Caixa*): partida só com 105 baratas, Mariposa oculta na Dex, sem Mariposa no Treino, trilha de patentes mostrando *Gato de Apartamento* como próximo marco com selo *"Desbloqueia: Mariposa"*
  - Conta Tier 2+ (*Gato de Apartamento*): partida Solo e Multi (anfitrião Tier 2 com convidado Tier 1) com 126 mobs, Mariposas pela Janela/Cozinha, atração pela TV ligada, pó atordoando sem dano, anulação da investida, Dex completa e Treino com Mariposa
  - Layout responsivo da Trilha Horizontal de Patentes em desktop e celular deitado
  - **Feito na execução:** Tier 1 (Dex oculta, trilha com o selo bloqueado), Tier 2 (Dex completa, trilha nas duas filas, Treino com Mariposa: TV, pó, mergulho e anulação; partida Solo com 126 e mariposas pela Janela/Cozinha) e a sombra do Falso 3D no pulo e no voo. **Falta:** partida Multi com anfitrião Tier 2 e convidado Tier 1, partida Tier 1 no navegador (coberta pelos testes de `night`/`sim`) e a trilha no celular deitado.
- [x] 6.4 Abrir PR contra a `main`

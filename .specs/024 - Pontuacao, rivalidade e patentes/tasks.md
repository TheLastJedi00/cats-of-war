# Tasks — Spec 024: Pontuação, rivalidade e patentes

Referência: [context.md](./context.md) · depende das specs 008, 009, 022 e 023

Uma branch `feat/024-<fase>` por fase e um commit por task. No fim, merge em `release/024-pontuacao-patentes`.

## 0. Validação

- [x] 0.1 Decisões: **Solo e Multiplayer separados**; 7 patentes de **Filhote de Caixa** a **Faraó Felino**; **Guizo Dourado** equilibrado; **4 Caprichos** sem laser; **2 Prêmios Surpresa** no fim da noite; **Bagunça** contando na Patente Solo (`+0/+10/+20/+30`)
- [x] 0.2 Revisão do `context.md`, `preview.html` e deste `tasks.md` por você

## 1. Patentes, pontuação e Prêmios Surpresa — `feat/024-pontuacao-patentes`

- [x] 1.1 `src/match/ranks.ts` + `ranks.test.ts`: tabela das 7 patentes (0 a 7.000 pts), cálculo da patente atual, progresso até a próxima faixa e detecção de subida de patente (`leveledUp`)
- [x] 1.2 `src/match/score.ts` + `score.test.ts`: ampliar `CatStats` (`dodges`, `damageTaken`, `taunts`, `crits`, `messPct`, `whimsWon`, `bellSec`), novos bônus da Casa (chinelada `+25`, limpeza rápida `+2/s`, esquiva `+5`, noite intacta `+150`) e conversão para Pontos de Patente **Multi** (máx. `215`) e **Solo** (com Bagunça, máx. `275`)
- [x] 1.3 `src/match/awards.ts` + `awards.test.ts`: cálculo dos 6 Prêmios Surpresa (*Muralha da Casa*, *Acrobata da Sala*, *Mestre do Chinelo*, *Intocável*, *Golpe de Mestre*, *Agente do Caos*), sorteio determinístico de 2 elegíveis (`> 0`), empates e classificação do pódio (**Gato Alfa**, 2º e 3º)

## 2. Guizo Dourado e Caprichos (simulação + RTDB) — `feat/024-guizo-caprichos`

- [x] 2.1 `src/match/bell.ts` + `bell.test.ts`: surgimento aos `00:15` na mesa, pontuação `+3/s` e `+40` às `04:00`, limite de velocidade `145 px/s`, bloqueio de Escondido/Camuflado, `+40 px` de detecção, roubo por tapa de gato (`tag`) com `4 s` de imunidade e queda no desmaio/chinelada
- [x] 2.2 `src/match/whims.ts` + `whims.test.ts`: agendamento dos 2 Caprichos (`00:45` e `02:15`, aviso `3 s`, duração `20 s`), regras Multi (*Guizo Quente*, *Hora do Chinelo*, *Gato Arisco*, *Anjo da Guarda*; `+60` / empate `+40`) e metas Solo (*Hora do Chinelo*, *Gato Arisco*, *Controle de Horda*; `+25`)
- [x] 2.3 `src/match/sim.ts` + `sim.test.ts`: integrar `bell`, `whims`, limpeza rápida de horda, estatísticas ampliadas (`CatStats`) e ação `tag` na simulação do anfitrião (multi e solo)
- [x] 2.4 Regras RTDB (TDD) e canais: testes em `tests/rules/` + atualização de `scripts/build-database-rules.mjs` / `database.rules.json` (`roomMatch/{id}/bell`, `whim`, `score.byCat` ampliado e `actions` com `tag`); atualizar `MatchChannel`, `RtdbMatchChannel` e `LocalMatchChannel`

## 3. Cena da partida e HUD de rivalidade — `feat/024-hud-rivalidade`

- [x] 3.1 `src/game/MatchScene.ts` (e `PlayerCat`/`RemoteCat`): desenhar o Guizo na mesa/chão e sobre o portador (balançando, anel tracejado `+40 px`, texto `"imune X s"`), aplicar cap `145 px/s` e bloqueio de esconder/camuflar, disparar `tag` no tapa de gato e exibir textos flutuantes (`CHINELADA! +25`, `ESQUIVA! +5`, `+3/s`)
- [x] 3.2 `src/screens/matchHud.ts`: painel **"Destaque da noite"** no canto superior direito (oculto no celular), **toast curto** de troca de dono do Guizo e **faixa do Capricho** abaixo do placar (aviso de `3 s` piscando + barra de `20 s` com placar parcial ou portador no *Guizo Quente*)

## 4. Tela de resultado e Patentes — `feat/024-tela-resultado`

- [x] 4.1 `src/ui/RankBadge.ts` (+ testes): ícones pixel art 12×12 das 7 patentes e barra de patente animada (etiqueta `SOLO`/`MULTIPLAYER`, barra antiga dourado escuro + ganho dourado claro, quadro `"SUBIU DE PATENTE!"`)
- [x] 4.2 `src/screens/result.ts`: fluxo completo do resultado — Resultado da Casa (com selo `NOVO` nos novos bônus e bônus zerado apagado), 2 cartas virando dos Prêmios Surpresa, pódio em degraus (3º sentado) + tabela de detalhamento, bloco "Desafios da Noite" no Solo, barra de patente (progresso local provisório até a spec de persistência) e etapas com botão `"Próximo"` no celular deitado

## 5. Release e testes — `release/024-pontuacao-patentes`

- [x] 5.1 Merge das branches `feat/024-*` em `release/024-pontuacao-patentes`
- [x] 5.2 Rodar `npm test` (76 arquivos / 654 testes), `npm run test:rules` (emuladores: `rtdb-match` + `RtdbMatchChannel` 24/24) e `npm run build` sem erros
- [ ] 5.3 No Chrome (`localhost:4200` com emuladores, `gato1`/`gato2`/`gato3` + modo Solo + celular deitado): validação visual manual do Guizo Dourado, roubo com imunidade de `4 s`, Caprichos, Prêmios Surpresa, pódio, Bagunça no Solo e barra de patente
- [x] 5.4 Abrir o PR contra a `main`

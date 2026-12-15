# Tasks — Spec 025: Perfil de ranking e estatísticas

Referência: [context.md](./context.md) · [preview.html](./preview.html) · depende das specs 010, 022 e 024

Uma branch `feat/025-<fase>` por fase e um commit por task. No fim, merge em `release/025-perfil-ranking`.

## 0. Validação

- [x] 0.1 Decisões: stats em **`users/{uid}/stats/summary`** no Firestore; patente em destaque = **maior pontuação** (empate → **Multi**); **7 medalhas** (Gato Alfa + 6 Prêmios Surpresa) com contador `×N`; card de amigo com **ícone + patente** e abertura do mesmo modal
- [x] 0.2 Revisão do `context.md` e do `preview.html` por você (aprovados, incluindo os ícones `roach` e `faint`)
- [x] 0.3 Revisão deste `tasks.md` por você

## 1. Regras do Firestore e modelo de stats — `feat/025-stats-firestore`

- [x] 1.1 Testes de emulador (TDD) em `tests/rules/firestore-stats.test.ts`: leitura pelo dono, leitura por amigo confirmado, bloqueio para não-amigo e para conta não verificada, criação válida, chave extra/faltando, número negativo ou não inteiro, `updatedAt` diferente de `request.time`, update que diminui contador (pontos, kills, faints e cada medalha) e `delete` negado
- [x] 1.2 `firestore.rules`: `match /stats/summary` dentro de `match /users/{uid}`, com `validStatsDoc` e `monotonicStats`, até os testes da 1.1 passarem
- [x] 1.3 `src/stats/PlayerStatsService.ts` + `PlayerStatsService.test.ts`: tipos (`PlayerStats`, `PlayerMedals`, `MatchStatsDelta`), `MEDAL_DEFS` (id, nome, `PixelGlyph`, critério), `emptyStats`, `featuredRank` (Solo só se `soloPoints > multiPoints`), `matchDelta` (delta a partir do resultado: fila, `killed`, `faints`, `isAlpha`, `awardsWon`; medalhas só no Multi), `applyMatchDelta` e a interface do serviço (`watch(uid)`, `get(uid)`, `recordMatch(delta)`)
- [x] 1.4 `src/stats/LocalPlayerStatsService.ts` + teste: fallback em `localStorage`, partindo de `cow_rank_points_solo` / `cow_rank_points_multi` (spec 024) e mantendo essas chaves em sincronia
- [x] 1.5 `src/stats/FirestorePlayerStatsService.ts` + teste de emulador em `tests/net/` (pasta dos testes de adaptadores): `onSnapshot` de `users/{uid}/stats/summary` (próprio e de amigo), documento inexistente → `emptyStats()`, `recordMatch` em transação (cria com os pontos locais da 024 como base na primeira vez; depois soma o delta) com `updatedAt: serverTimestamp()`, e cache local para abrir rápido e funcionar offline
- [x] 1.6 `src/stats/index.ts`: singleton no padrão de `src/social/index.ts` (Firestore quando há Firebase e conta verificada, senão `LocalPlayerStatsService`)

## 2. Modal de detalhes do jogador — `feat/025-modal-perfil`

- [x] 2.1 `src/ui/RankBadge.ts` + `RankBadge.test.ts`: novos `PixelGlyph` `roach` (baratas derrotadas) e `faint` (desmaios), iguais aos do preview
- [x] 2.2 `src/ui/PlayerProfileModal.ts` + `PlayerProfileModal.test.ts`: sobre `Overlay`, com cabeçalho (nome e presença quando for amigo), as duas trilhas (Multi e Solo; a em destaque com borda dourada e "EM DESTAQUE"), kills, desmaios e as 7 medalhas (`×N`, `is-empty` em ×0, critério no `title`), estado de carregamento, perfil zerado sem erro, fechar por botão (`sfx: "back"`), `Esc` e backdrop, com o foco voltando para quem abriu
- [x] 2.3 `src/styles/components.css`: estilos do modal no desktop e no celular deitado (`max-height: 500px`: trilhas empilhadas e rolagem interna)

## 3. Menu e Amigos — `feat/025-menu-amigos`

- [x] 3.1 `src/screens/menu.ts` + `src/styles/screens.css`: trocar `.menu__hello` por `button.menu__profile` em grid (ícone 36 px, nome, etiqueta `MULTI`/`SOLO`, patente na cor da faixa, `X / Y pts` ou `MÁX` e barra), atualizado pelo `watch` do serviço; clique/Enter/Espaço abre o modal com som de clique (spec 019); `:hover`/`:focus-visible`; as setas `↑`/`↓` continuam só nos itens do menu; versão compacta no celular deitado
- [x] 3.2 `src/screens/friends.ts` + `src/styles/screens.css`: nos amigos confirmados, `button.friends__card-btn` com ícone (~28 px), nickname, patente em destaque e presença; **Remover** como irmão do card dentro da `li.friends__row`; clique no card abre o modal do amigo (`watch(friendUid)` enquanto estiver aberto); pedidos e convites sem mudança

## 4. Gravação no fim da partida — `feat/025-gravacao-resultado`

- [x] 4.1 `src/screens/result.ts` + `result.test.ts`: montar o delta do `myCat` (pontos da fila, `killed`, `faints` e, no Multi, `alpha` + `awardsWon`) e chamar `recordMatch` uma única vez por partida, no lugar da gravação direta em `localStorage` da spec 024; a barra de patente passa a usar os pontos do serviço; falha de rede não quebra a tela

## 5. Release e testes — `release/025-perfil-ranking`

- [x] 5.1 Merge das branches `feat/025-*` em `release/025-perfil-ranking`
- [x] 5.2 Rodar `npm test` (81 arquivos / 703 testes), `npm run test:rules` (`tests/rules` + `tests/net`: 17 arquivos / 243 testes) e `npm run build` sem erros
- [x] 5.3 No Chrome (`localhost:4200` com emuladores, `gato1`/`gato2`/`gato3` amigos entre si + modo Solo + celular deitado): botão de perfil no menu, modal próprio e de amigo, card de amigo, gravação após uma noite Multi e uma Solo, migração dos pontos locais e leitura negada para quem não é amigo
- [x] 5.4 Abrir o PR contra a `main` (#30)

# Tasks — Spec 009: Partida (uma noite na sala)

Referência: [context.md](./context.md) · depende das specs 003, 007 e 008

Uma branch `feat/009-<fase>` por fase e um commit por task. No fim, merge em `release/009-partida`.

## 0. Validação

- [ ] 0.1 Você valida as decisões do topo do context: anfitrião simulando as baratas, relógio de 00:00 a 04:00 com 10 s de "Anoitecendo", desmaio em 5 s, noite sem sol e sem porta, noite solo, faixas das estrelas

## 1. Regras puras da noite — `feat/009-noite`

- [ ] 1.1 Testes de `src/match/night.ts`: fases (Anoitecendo, noite, amanheceu) a partir do `startsAt`, hora do relógio (1 min = 1 h), horda atual e próxima, aviso 5 s antes
- [ ] 1.2 Testes de `night.ts`: sorteio com `seed` (1 entrada na 1ª horda, 2 diferentes na 2ª, mesma seed dá o mesmo plano), as 4 hordas somando 105, fila de uma barata a cada 0,6 s por entrada, entradas diferentes ao mesmo tempo, quantas ainda vão sair em cada entrada
- [ ] 1.3 `src/match/night.ts`
- [ ] 1.4 Testes de `src/match/score.ts`: +10 por derrotada, bônus da bagunça (`medidor × 3`, até 300), total, faixas das estrelas (95, 70, 40), estatísticas por gato (derrotadas, dano, desmaios, chineladas)
- [ ] 1.5 `src/match/score.ts`

## 2. Barata na partida — `feat/009-barata`

- [ ] 2.1 Testes de `roach.ts`: sem alvo, escolhe um ponto livre da sala inteira (fora da luz da TV e da toca), anda até ele e escolhe outro; ao perceber um gato persegue; ao desistir volta a passear; às 04:00 foge pela entrada mais perto
- [ ] 2.2 `roach.ts` com o passeio pela sala inteira e a fuga ao amanhecer (o treino continua passeando perto da entrada)
- [ ] 2.3 Testes de `PlayerCat`/`CatFighter`: com 0 de HP desmaia (não age, não é alvo), volta em 5 s na frente da toca com HP cheio; no treino o HP continua parando em 1

## 3. Simulação do anfitrião — `feat/009-sim`

- [ ] 3.1 Testes de `src/match/sim.ts`: nasce barata pela fila do plano, IA de cada barata com os gatos conhecidos (posição, altura, escondido, desmaiado), aplica `actions` (dano, status, chinelada), barata derrotada sai e soma no placar com quem derrotou
- [ ] 3.2 Testes de `sim.ts`: mordida e investida viram `bites` para o gato certo; snapshot só com as baratas que mudaram; retomar a simulação a partir do último snapshot (troca de anfitrião); amanhecer encerra e marca `ended`
- [ ] 3.3 `src/match/sim.ts`

## 4. Rede — `feat/009-rede`

- [ ] 4.1 Testes das regras do RTDB para `roomMatch`: `host`, `plan`, `roaches`, `score` e `ended` só o anfitrião; `actions`, `bites` e `mess` só integrantes, com campos validados; leitura só integrantes; trocar de anfitrião por transação só se o atual saiu; `hp` em `roomPos`
- [ ] 4.2 `database.rules.json` (e o gerador `rules:build`) com `roomMatch` e `hp`
- [ ] 4.3 `src/net/MatchChannel.ts` (interface) e `src/net/LocalMatchChannel.ts` (sem rede)
- [ ] 4.4 `src/net/RtdbMatchChannel.ts`: plano, snapshot das baratas a 8/s, placar, `actions`, `bites`, `mess`, `onDisconnect` e troca de anfitrião pelo menor `joinedAt`
- [ ] 4.5 `positionSender` e `RoomChannel` com `hp`

## 5. Cena da partida — `feat/009-cena`

- [ ] 5.1 `src/game/MatchScene.ts`: a sala da spec 008 de noite (sem sol, porta fechada, TV no ciclo), o próprio gato e os remotos, nascimento na frente da toca
- [ ] 5.2 `Roach.ts` em modo só desenho: baratas vindas do snapshot, interpoladas ~120 ms atrás, com animação pelo estado
- [ ] 5.3 Golpes do gato acertam as baratas desenhadas e mandam `actions`; `bites` recebidas aplicam dano, empurrão e "Esquiva!" no próprio gato
- [ ] 5.4 Bagunça pela rede: cada evento local vai para `mess`; os recebidos entram no `MessState` em ordem; chinelada manda `actions` com dano 999
- [ ] 5.5 Desmaio e volta na cena (gato deitado, contagem de 5 s, remoto desmaiado aparece deitado)
- [ ] 5.6 Quem sai no meio some com fumacinha e a partida continua

## 6. HUD e legenda — `feat/009-hud`

- [ ] 6.1 Relógio da noite, pontuação, `Derrotadas X / 105`, baratas vivas e HP; "+10" amarelo saindo da barata derrotada
- [ ] 6.2 Aviso 5 s antes de cada horda com a hora, as entradas e a contagem `5…1`
- [ ] 6.3 Marcador pulsando em cada entrada ativa com quantas ainda vão sair; seta na borda quando a entrada está fora da tela
- [ ] 6.4 Painel das 4 hordas (`por vir`, `entrando`, `encerrada`) com as entradas de cada

## 7. Telas — `feat/009-telas`

- [ ] 7.1 `#/match?room=<id>` abre a `MatchScene` no lugar da tela "Partida pronta"
- [ ] 7.2 `src/screens/result.ts`: estrelas, pontuação da noite, bônus da bagunça com o medidor, total, `Derrotadas X / 105`, linha de cada gato e `Voltar ao menu`
- [ ] 7.3 Botão `Noite solo` no modo solo, com o `LocalMatchChannel`

## 8. Release e testes — `release/009-partida`

- [ ] 8.1 Merge das branches `feat/009-*` em `release/009-partida`
- [ ] 8.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [ ] 8.3 Chrome, noite solo completa: Anoitecendo, as 4 hordas pelas entradas certas, legenda e setas, desmaio e volta, amanhecer e resultado
- [ ] 8.4 Chrome com 3 abas (emulador, `gato1` a `gato3`): mesmas baratas e mesmo placar nas 3, golpes de todos contando, bagunça igual nas 3
- [ ] 8.5 Chrome: fechar a aba do anfitrião no meio; outra aba assume sem perder as baratas e a partida segue com 2
- [ ] 8.6 Conferir a banda de uma partida no painel do emulador/RTDB contra a estimativa do context
- [ ] 8.7 Atualizar os entregáveis do context e abrir o PR de `release/009-partida` para `main`

# Spec 009 — Partida: uma noite na sala

Depende das specs 003 (salas em tempo real), 007 (barata) e 008 (sala, bagunça como lista de eventos).

## Objetivo

1. **Partida de verdade** no lugar da tela "Partida pronta": os 3 gatos na sala, juntos, durante **uma noite de 4 minutos**.
2. **Missão:** **derrotar o máximo de baratas** até o fim da noite. A pontuação, visível o tempo todo, depende disso.
3. **4 hordas**, uma por minuto, cada vez maiores e por mais entradas, com uma **legenda** mostrando por onde elas vêm.
4. **Tudo sincronizado pelo Realtime Database:** posições, ações, baratas, placar e bagunça.

```
Lobby ─► 3/3 prontos ─► contagem ─► Partida (noite de 4 min) ─► Resultado ─► Menu
```

## Decisões para você validar

- **Quem simula as baratas é um dos jogadores (anfitrião)**, não um servidor: sem Cloud Functions (plano Spark, spec 003). O anfitrião é o integrante com o menor `joinedAt`. Ele roda a IA de todas as baratas e publica o estado; os outros só desenham. Se ele cair, o próximo assume a partir do último estado publicado.
- **Cada gato continua dono de si:** posição, HP e golpes são calculados no navegador do próprio jogador. Um golpe que pega barata vira uma **ação** (`hit`) que o anfitrião aplica.
- **Relógio do servidor manda no tempo:** início, hordas e fim saem do `startsAt` do servidor (`serverTime.ts`), então todos veem a mesma hora sem trocar mensagens.
- **Noite = relógio de 00:00 a 04:00** (1 minuto real = 1 hora). Hordas às 00:00, 01:00, 02:00 e **03:00 (a mais forte, na hora do Três da Manhã)**. Antes das 00:00, **10 s de "Anoitecendo"** para os gatos se posicionarem.
- **Às 04:00 amanhece:** as baratas que ainda estão na sala fogem pelas entradas; elas só deixam de render pontos.
- **O corredor não entra no jogo:** continua uma porta fechada da sala, sem papel na partida.
- **Gato com 0 de HP desmaia** e volta em 5 s na frente da toca, com o HP cheio (o treino continua parando em 1).
- **Bagunça sincronizada:** a lista de eventos da spec 008 (`MessState`) passa a ir pela rede. Cada um publica o que derrubou; todos aplicam na ordem.
- **De noite não tem sol** e **a porta da entrada não abre** (as baratas passam por baixo dela). A TV continua no ciclo (e de noite a luz dela vale mais).
- **Modo solo:** a mesma partida roda sem rede (o próprio jogador é o anfitrião), para testar e treinar.
- **Foco em combate:** a barata persegue os gatos como hoje (specs 007 e 008) e, sem gato à vista, passeia pela sala inteira.
- **Quem sai no meio:** a partida continua com quem ficou (2 ou 1). A vaga fica vazia e o gato some com uma fumacinha.

## Hordas

| Hora | Quando (real) | Baratas | Por onde |
| --- | --- | --- | --- |
| 00:00 | 0:00 | 10 | 1 entrada **sorteada** |
| 01:00 | 1:00 | 20 | 10 por cada uma de **2 entradas sorteadas**, juntas |
| 02:00 | 2:00 | 30 | 10 por **cada** entrada |
| 03:00 | 3:00 | 45 | 15 por **cada** entrada |
| **Total** | | **105** | |

- **Fila na entrada:** as baratas de uma entrada não nascem empilhadas; saem **uma a cada 0,6 s** (10 em 6 s, 15 em 9 s). Entradas diferentes saem ao mesmo tempo.
- **Sorteio:** ao começar, o anfitrião sorteia a entrada da 1ª horda e as 2 entradas (diferentes) da 2ª, e grava no plano da partida (`plan`). Todos leem dali.

## Legenda das entradas

- **Aviso 5 s antes de cada horda:** faixa no topo com a hora e as entradas (`01:00 — 10 pela Porta · 10 pela Janela`) e contagem `5…1`.
- **Durante a horda:** cada entrada ativa ganha um **marcador pulsando** na parede com o número de baratas que ainda vão sair (`Janela ×7`). Se a entrada estiver fora da tela, uma **seta na borda** aponta para ela.
- **Painel de hordas** (canto): as 4 hordas com o estado de cada uma (`por vir`, `entrando`, `encerrada`) e as entradas de cada.

## Placar

- **No HUD, sempre visível:** a **pontuação**, `Derrotadas 32 / 105`, as baratas vivas na sala e o relógio da noite.
- **Pontuação durante a noite:**

| Evento | Pontos | Na tela |
| --- | --- | --- |
| Barata derrotada | **+10** | "+10" amarelo saindo da barata |

- **Bônus da bagunça no fim:** `medidor de bagunça (%) × 3`, ou seja, até **+300** com a sala destruída (spec 008). Entra só no resultado, somado à pontuação da noite.
- **Exemplo:** 90 derrotadas e sala 60% bagunçada → `900 + 180 = 1080` (máximo: `1050 + 300 = 1350`).
- **Estrelas no fim** (pelas derrotadas, que é a missão):

| Derrotadas | Resultado |
| --- | --- |
| 95 a 105 | ★★★ Casa limpa |
| 70 a 94 | ★★ Quase |
| 40 a 69 | ★ Infestada |
| menos de 40 | Perderam a casa |

- **Por gato** (no resultado): baratas derrotadas, dano causado, desmaios e chineladas.

## Barata na partida

A IA continua a das specs 007 e 008, **com o foco em combate**: perceber, perseguir, morder, investida, escalar, luz da TV, poça, faíscas e chinelo valem como hoje. Muda só o que ela faz quando não tem gato:

- **Passeia pela sala inteira:** no lugar de ficar perto da entrada, a barata sem alvo escolhe um ponto livre da sala (fora da luz da TV e da toca), anda até ele em zigue-zague a 70 px/s e escolhe outro. Assim as hordas se espalham e encontram os gatos.
- **Percebe e persegue** com o raio normal de detecção (spec 007). Desiste do gato pela regra de sempre (3 s a mais de 220 px) e volta a passear.
- **Provocada** (Miado Trovão), **cega** (Tempestade de Pelos) e **folhas tremendo** funcionam como nas specs 007 e 008.
- **Consequência:** gato escondido não ganha pontos; para pontuar é preciso ir atrás delas.

## Rede (Realtime Database)

### Estrutura nova

```
/roomMatch/{roomId}
    host:       "<uid>"                    ← anfitrião atual
    plan:       { seed, entries: { h1: ["cozinha"], h2: ["porta", "janela"] }, startsAt }
    roaches/{id}: { x, y, s, hp, f }        ← s = estado, f = direção; só o anfitrião escreve
    score:      { points, killed, byCat: { chico: {...}, ... } }   ← só o anfitrião escreve
    actions/{pushId}: { uid, t, type, roach, dmg, status }        ← golpes dos gatos nas baratas
    bites/{uid}/{pushId}: { roach, dmg, kind, t }                 ← mordida/investida num gato
    mess/{pushId}: { uid, t, type, id, dir, x, y }                ← eventos da bagunça (spec 008)
    ended:      true
```

As posições dos gatos continuam em `roomPos` (spec 003), com `hp` a mais.

### Quem escreve o quê

| Dado | Quem escreve | Frequência |
| --- | --- | --- |
| Posição e HP do gato | o próprio jogador | 8/s andando (como no lobby) |
| Golpe numa barata (`actions`) | quem bateu, com o id da barata e o dano | a cada acerto |
| Estado das baratas | o anfitrião, só as que mudaram | 8/s |
| Mordida e investida num gato (`bites`) | o anfitrião; o gato aplica o dano em si | a cada acerto |
| Placar | o anfitrião | quando muda |
| Bagunça (`mess`) | quem derrubou | a cada evento |

- **Acerto:** o golpe é calculado no navegador de quem bateu, contra a barata como ela aparece ali (interpolada, ~120 ms atrás). O anfitrião aplica sem refazer a conta (anti-trapaça fora de escopo).
- **Barata derrotada** some do nó `roaches` e entra no placar.
- **Troca de anfitrião:** todos olham `host`; se o dono sair (`onDisconnect`), o integrante com menor `joinedAt` grava a si mesmo por transação e continua do último `roaches` publicado.
- **Banda estimada:** com ~50 baratas vivas a 8/s, cerca de **6 MB por partida** para os 3. O Spark (10 GB/mês) aguenta mais de mil partidas por mês.
- **Regras:** `roaches`, `score`, `plan` e `ended` só o `host`; `actions`, `bites` e `mess` só integrantes, com tipos e campos validados; leitura só integrantes. Testadas com o emulador, como na spec 003.

## Telas

- **Partida (`#/match?room=<id>`):** a sala da spec 008 com os 3 gatos, as baratas e o HUD (relógio, placar, legenda, HP). Substitui a tela "Partida pronta".
- **Resultado:** estrelas, pontuação da noite, bônus da bagunça (com o medidor da spec 008), total, `Derrotadas X / 105`, e a linha de cada gato. Botão `Voltar ao menu`.
- **Noite solo:** botão no menu do modo solo que abre a mesma partida sem rede.

## Estrutura nova

```
src/match/night.ts (+ test)        # relógio da noite, hordas, filas por entrada, sorteio (puro)
src/match/sim.ts (+ test)          # simulação do anfitrião: baratas, ações, mordidas, placar (pura)
src/match/score.ts (+ test)        # pontuação, estrelas, estatísticas por gato (puro)
src/net/MatchChannel.ts            # interface do canal da partida
src/net/RtdbMatchChannel.ts        # adaptador do Realtime Database
src/net/LocalMatchChannel.ts       # adaptador sem rede (noite solo e testes)
src/game/MatchScene.ts             # cena da partida (sala, gatos remotos, baratas remotas, HUD)
src/screens/result.ts              # tela de resultado
```

**Muda:** `roach.ts` (passeio pela sala inteira), `Roach.ts` (modo só desenho, interpolado), `mess.ts` (eventos vindos da rede), `houseEvents.ts` (noite sem sol e sem porta), `PlayerCat` (desmaio e volta), `RoomChannel`/`positionSender` (`hp`), `match.ts` (vira a partida), `database.rules.json` (`roomMatch`).

## Fora de escopo

- Servidor autoritativo e anti-trapaça
- Revanche / voltar ao lobby com a mesma sala
- Salvar pontuação e ranking no Firestore
- XP, recompensas e progressão
- Sons
- Outros mobs e outras noites

## Entregáveis

- [ ] Relógio da noite, plano das hordas com sorteio e filas por entrada, com testes
- [ ] Barata passeando pela sala inteira e fugindo ao amanhecer; gato desmaiando e voltando, com testes
- [ ] Simulação do anfitrião (baratas, ações, mordidas, placar) com testes, retomável pelo último estado
- [ ] `roomMatch` no Realtime Database com regras testadas e troca de anfitrião
- [ ] Partida com os 3 gatos, baratas e bagunça iguais em todas as telas
- [ ] HUD com relógio, pontuação, legenda das entradas, setas e painel das hordas
- [ ] Tela de resultado com estrelas, bônus da bagunça e linha de cada gato
- [ ] Noite solo sem rede

## Respostas da especificação

- **2ª horda:** 2 entradas sorteadas, diferentes entre si.
- **Barata:** foco só em combate; ela persegue os gatos como hoje. A ideia do corredor saiu.
- **Pontuação:** +10 por barata derrotada e bônus da bagunça no fim.
- **Jogador que sai:** a partida continua com quem ficou.

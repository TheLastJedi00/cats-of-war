# Spec 008 — Mapa: a Sala

Depende das specs 005 (salto e golpes), 007 (barata) e 003 (lobby em tempo real). Planta de referência: [{821B773D-4118-4B51-B229-6020CD5C2FBC}.png](./{821B773D-4118-4B51-B229-6020CD5C2FBC}.png). Preview jogável para validar antes de executar: [preview.html](./preview.html) (gerado com `node build-preview.mjs`).

## Objetivo

1. **A sala vira o mapa do jogo:** a sala de uma casa de piso branco, montada a partir da planta, no lugar da praça.
2. **Escala de gato:** o mapa é espalhado para parecer grande; vários "telões" de largura.
3. **Móveis vivos:** cada móvel tem uma mecânica própria. Dá para subir em cima, esconder-se embaixo ou dentro.
4. **Da sala arrumada à sala destruída:** toda rodada começa arrumada. Itens pequenos caem quando alguém passa, itens grandes tombam com golpes físicos, e tudo (água, cacos, terra, pegadas) fica até o fim da rodada.
5. **Baratas entram pela casa:** pela porta, pela janela e pela porta da cozinha.
6. **Fix:** o arranhão branco some no piso branco; passa a ser vermelho.

## Decisões para você validar

- **A sala substitui a praça** no Lobby e no Campo de treino. A praça (`world.ts`, bancos, barracas, postes) sai do jogo.
- **Escala:** 1 tile = 32 px ≈ 15 cm. A sala tem **64×30 tiles (2048×960 px)**, 2,2× a área da praça. Atravessar de ponta a ponta leva de 10 a 16 s.
- **Três alturas** e **um salto sobe uma altura**, igual para os 3 gatos. Para chegar à mesa: chão → cadeira → mesa.
- **O Chico não cabe embaixo do sofá** (Tank grandão).
- **Bagunça por rodada:** nada se conserta sozinho (os copos não voltam, a poça não seca, a TV quebrada não religa). A próxima rodada começa arrumada.
- **Golpes físicos** (tombam itens grandes): Barrigada, Unhada na Sombra, Tempestade de Pelos, Arranque, Miau-Miau-Miau e Três da Manhã. **Não são físicos:** Miado Trovão, Muralha de Pelos e Sumiço. A Patada derruba só itens pequenos e o chinelo da sapateira.
- **Cadeira tomba em vez de ser empurrada:** a Barrigada derruba a cadeira, como qualquer golpe físico.
- **Bater no rack derruba a TV:** a TV fica no fundo do rack, longe demais para ser alcançada pela frente; o golpe físico que pega o rack inteiro já serve.
- **No Lobby a sala fica sempre arrumada:** valem andar, subir, esconder, a porta, a TV e o sol (pelo relógio do servidor). A bagunça vale no Treino e, depois, na partida. O estado da bagunça é uma lista de eventos, pronta para ir pela rede na spec da partida.
- **Baratas:** um botão por entrada no Treino (até 3 vivas). O bueiro sai.
- **Arte gerada em tempo de execução** (implementação): o `houseArt.ts` roda o mesmo `scripts/sprites/house.js` do preview, em vez de exportar PNGs para `public/assets/map/`. Uma fonte só para o jogo e o preview.
- **Patada na sapateira** precisa estar colada nela (alcance de 26 px a partir da lateral).
- **Colisão por altura em código próprio** (`terrain.ts`), no lugar dos grupos `low`/`high` de física da praça.

## Planta e tamanho

Coordenadas em tiles (x, y, largura, altura). Tudo fica em `src/data/house.json` (rascunho em [house.json](./house.json)); o preview lê tudo dele.

| Peça | Onde | Altura |
| --- | --- | --- |
| Parede de cima | linhas 0 a 3 (face visível, rodapé, quadro, interruptor) | — |
| Chão (porcelanato branco 64×64 px) | (1, 3, 62, 26) | Chão |
| Porta (entrada) | parede de cima, x 6 a 10; abre para dentro | — |
| Porta da cozinha | parede da esquerda, y 19 a 25; grade fechada para gatos | — |
| Janela | parede da direita, y 12 a 20 | — |
| Corredor | parede de baixo, x 25 a 33; porta fechada com luz por baixo | — |
| Sapateira | (1, 5, 3, 11) | Móvel baixo |
| Mesa | (14, 10, 18, 8) | Móvel alto |
| 4 cadeiras | (16, 6), (25, 6), (16, 18), (26, 18), 4×4 cada | Móvel baixo |
| Sofá | (37, 3, 19, 6): encosto (1,5 tile) e assento | Encosto alto, assento baixo |
| Toca dos gatos | (57, 3, 5, 6) | Móvel alto |
| Rack com TV | (37, 22, 19, 6); TV de costas para a câmera, tela para o sofá | Móvel baixo (a TV e os fios bloqueiam) |
| Planta | jarro em (60; 26,6), folhagem com raio de 2,6 tiles | — |

**Gatos nascem** na frente da toca: (58; 10,8), (59,5; 10,4) e (61; 10,8).

| Gato | Velocidade | Atravessar (1984 px) | De cima a baixo (832 px) |
| --- | --- | --- | --- |
| Chico | 122 px/s | 16,3 s | 6,8 s |
| Nezuko | 152 px/s | 13,1 s | 5,5 s |
| Neskau | 194 px/s | 10,2 s | 4,3 s |

A câmera continua igual (zoom inteiro de 2 a 4): mostra cerca de 640×360 px num monitor Full HD, ou seja, a sala tem uns 3 telões de largura. O minimapa não entra nesta spec (o preview tem um só para revisão).

## Alturas

| Altura | z | Móveis |
| --- | --- | --- |
| Chão | 0 | — |
| Móvel baixo | 16 px | cadeiras, assento do sofá, rack, sapateira |
| Móvel alto | 30 px | mesa, encosto do sofá, topo da toca |

- **Subir:** o salto pousa no móvel mais alto embaixo do ponto de pouso, até uma altura acima de onde saiu. Bater na lateral de um móvel alto demais para o salto para o gato ali.
- **Descer:** andar para fora da borda. O gato cai na altura de baixo, sem dano.
- **Em cima:** um móvel mais alto na frente é parede (ex.: do assento para o encosto, só saltando).
- **Golpes e altura:** golpes que não acertam no ar (`hitsAirborne: false`, spec 005, como a Investida) também não acertam quem está em outra altura. A Patada só acerta na mesma altura.
- **Desenho:** o gato é desenhado `z` px acima do pé; a sombra fica no tampo do móvel embaixo dele. Quem está em cima de um móvel é desenhado depois dele.

## Esconder e luz

| Estado | Onde | Efeito |
| --- | --- | --- |
| **Escondido** | dentro da sapateira, da toca, dos nichos do rack, da folhagem (com o jarro em pé); embaixo do sofá | Mobs não percebem. Os outros jogadores não veem o gato; o dono o vê a 40% com uma marca roxa. Atacar ou tomar dano revela por 1 s |
| **Sombra** | embaixo da mesa e das cadeiras em pé | Raio de detecção do gato pela metade |
| **Na luz da TV** | cone da TV ligada até o sofá | Ninguém fica Escondido nem camuflado (a Nezuko é revelada) |

## Mecânica de cada móvel

| Móvel | Mecânica | Números |
| --- | --- | --- |
| **Sapateira** | **Chinelada:** patada na frente dela (até 26 px) ou pouso em cima derruba um chinelo 72 px à frente. A sombra cresce 0,4 s e ele cai num círculo de 40 px: barata embaixo é esmagada; gato embaixo fica atordoado 0,5 s, sem dano. O chinelo fica no chão onde caiu. Dentro, entre os sapatos, Escondido | 4 chinelos por rodada |
| **Mesa** | Só se chega por uma cadeira. Em cima, 2 copos d'água. Embaixo, Sombra. Pesada demais para tombar | — |
| **Cadeiras** | O degrau para a mesa; embaixo é Sombra. **Tombam** com golpe físico (veja abaixo) | — |
| **Sofá** | **Almofadas:** o salto que sai de cima do sofá vai 50% mais longe, sobe 60% mais e fica 25% mais no ar. Embaixo, na fresta, Escondido (o Chico não cabe). Um controle da TV fica no assento | — |
| **Toca dos gatos** | **Casa e mirante:** os gatos nascem na frente. Dentro (cabe um gato): Escondido e recupera 3% do HP máximo por segundo; mobs não entram. Em cima: a câmera se afasta um nível de zoom | — |
| **Rack com TV** | **TV:** liga e desliga sozinha e pelos controles. Ligada, joga luz até o sofá: baratas fogem e não entram nela, e ali ninguém fica Escondido. **Tomba** com golpe físico no rack. Nos nichos, Escondido. Em cima, um copo e um controle | 25 s ligada, 20 s desligada; o controle inverte até o próximo ciclo |
| **Planta** | **Folhagem:** Escondido, mas andando lá dentro as folhas tremem e a barata a até 120 px vem investigar. Se chegar e o gato ainda estiver lá, acha (revela por 2 s). O **jarro tomba** com golpe físico | — |

## Itens pequenos: caem ao passar

Caem quando um gato **anda** por cima (na mesma altura), leva uma **patada** ou um **golpe físico**. Pular por cima não derruba. Depois de caídos, **ficam no chão até o fim da rodada**.

| Item | Onde começa | O que acontece |
| --- | --- | --- |
| **Copo d'água** ×3 | mesa (19,5; 12,5) e (27,5; 15,3); rack (44; 23,6) | Cai da borda na direção de quem passou (do rack, sempre para a frente). Fica deitado no chão e a água escorre pela borda por 6 s, formando uma **poça de 40 px que não seca**. Na poça tudo escorrega (aderência 0,06 por quadro) e as baratas andam na metade. Quem sai fica Molhado (−15% de velocidade por 3 s) e deixa pegadas molhadas |
| **Controle remoto** ×2 | assento do sofá (40,5; 7,2); rack (52; 23,4) | Ao bater no chão aperta o botão: a TV liga ou desliga. No chão, pisar nele alterna de novo (recarga 3 s). Com a TV quebrada, não faz nada. A tampa abre e as pilhas rolam |
| **Chinelo** ×2 + 4 | par na entrada (11,6; 4,3) e (12,5; 4,5); 4 na sapateira | O da entrada é chutado 28 px na direção do passo e fica onde parou (dá para chutar de novo). Os da sapateira caem com a patada (veja a Chinelada) e também viram chinelos chutáveis no chão |

## Itens grandes: tombam com golpe físico

A **área do golpe** chegando a **16 px** do item tomba ele, em qualquer altura. O item tomba para o lado oposto a quem bateu, com uma animação de 0,35 s e um tremor de câmera de 0,25 s.

| Golpe físico | Área que conta |
| --- | --- |
| Barrigada (Chico) | a linha da barrigada (largura 24), conforme ela avança |
| Unhada na Sombra (Nezuko) | círculo de 32 px onde ela reaparece |
| Tempestade de Pelos (Nezuko) | a nuvem (raio 72), no momento em que surge |
| Arranque (Neskau) | a linha do arranque (largura 20), conforme ele avança |
| Miau-Miau-Miau (Neskau) | o cone de 40 px à frente |
| Três da Manhã (Neskau) | durante os 5 s, tudo que ele encosta (20 px) |

Os golpes físicos também derrubam os itens pequenos que pegarem na mesma altura.

| Item | Depois de tombar |
| --- | --- |
| **Cadeira** ×4 | Deita de lado: quem estava em cima cai. Deixa de ser degrau e Sombra e vira um obstáculo baixo de 4×2 tiles no chão (dá para pular por cima) |
| **Jarro da planta** | Espatifa: **cacos de barro** (raio 0,9 tile), **terra** espalhada (raio 1,7 tile) e a planta deitada no chão. A folhagem não esconde mais e o jarro deixa de ser sólido |
| **TV** | Cai para a frente do rack, de cara no chão (obstáculo baixo de 13×2 tiles). A tela estoura em **cacos de vidro** (raio 1,6 tile), a luz acaba até o fim da rodada, os controles param de funcionar e ela solta **faíscas** |

## Sujeira e perigos (ficam até o fim da rodada)

| Coisa | Efeito | Números |
| --- | --- | --- |
| **Cacos** (vidro ou barro) | Gato andando no chão em cima deles perde HP. Pulando, passa ileso. Baratas não se cortam | 4 HP/s |
| **Terra** | Quem pisa sai com as patas sujas e deixa pegadas de terra, que ficam até o fim da rodada | 6 s de caminhada; uma pegada a cada 12 px |
| **Água** | A poça não seca. Quem sai dela deixa pegadas molhadas, que secam | 4 s de caminhada; pegada seca em 20 s |
| **Faíscas** | A até 24 px da TV caída, gato ou barata leva um choque e fica atordoado | 8 de dano, 0,3 s, no máximo a cada 2 s por alvo |

## Medidor de bagunça

Cada coisa derrubada pela primeira vez na rodada soma pontos; com tudo derrubado uma vez, dá 100%.

| Item | Pontos | Total |
| --- | --- | --- |
| Copo | 5 | 15 |
| Controle | 3 | 6 |
| Chinelo | 2 | 12 (6 chinelos) |
| Cadeira | 8 | 32 |
| Jarro | 15 | 15 |
| TV | 20 | 20 |

Faixas: **0% Arrumada · 20% Bagunçada · 45% Zoneada · 75% Destruída**. No Treino o medidor aparece no painel lateral, com a lista do que quebrou, e o botão `Nova rodada` arruma a sala. Na partida (spec futura) ele pode virar placar de fim de rodada.

## Efeitos visuais

- **Partículas:** cacos e terra voam e **grudam no chão** onde caem; respingos de água; poeira no pouso e no rastro das investidas; faíscas brilhando em volta da TV caída; pelos da Tempestade (alguns grudam no chão).
- **Camada de sujeira:** um canvas do tamanho da sala, por cima do chão, onde ficam pintados cacos, terra e pegadas de terra. Limpo a cada rodada.
- **Poças:** elipse azul com borda, brilho e uma onda que cresce e some em loop. Crescem de 8 a 40 px enquanto a água escorre; gotas caem da borda do móvel por 6 s.
- **Pegadas:** de terra (marrom, ficam) e molhadas (azul, somem em 20 s), alternando pata esquerda e direita.
- **Queda:** copo e controle caem em arco; chinelo desliza girando; cadeira, jarro e TV giram até deitar, com "CRASH!" e tremor de câmera.
- **Três da Manhã:** imagens residuais do Neskau que somem.
- **Textos que sobem** ganham contorno branco, para ler sobre o piso branco.

## Fix: arranhão no piso branco

- **Patada:** o arco do arranhão passa de branco (`#f2ecff`) para **vermelho `#e8423a`**, com contorno escuro (`#2a2540`) por baixo.
- **3ª patada (potencializada):** de dourado (`#ffd166`) para **azul `#3a7bd5`**, maior e mais grosso.
- **Corte em X da Unhada na Sombra:** o traço de dentro sai do branco para vermelho.
- **Poeira do pouso:** de `#b9b2d6` para `#8a83a8`, que aparece no branco.
- Ficam em `src/game/effects.ts` (`swipe`, `slash`, `dust`).

## Eventos da sala

| Evento | Como funciona | Números |
| --- | --- | --- |
| **A porta abre** | A maçaneta treme 1 s com "!", a folha varre um quarto de círculo (dobradiça em (6, 3), raio 128 px) e empurra quem está no chão no caminho. Fica aberta e fecha | a cada 40 s; varre em 0,4 s; empurra 32 px; aberta 6 s |
| **Raio de sol** | Faixa de luz da janela no chão, que sobe e desce devagar. Parado nela por 1,5 s, o gato toma sol e recupera HP | volta completa em 60 s; 11×5 tiles; 1% do HP máximo por segundo |
| **Grade da cozinha** | Gatos não passam; baratas passam por baixo | — |

Porta, TV e sol são **funções do tempo** (`houseEvents.ts`). No Lobby usam o relógio do servidor (`serverTime.ts`), então todo mundo vê a mesma coisa sem mandar nada pela rede. No Treino usam o relógio da cena.

## Baratas na casa

- **Entradas:** porta (8; 3,6), janela (62,4; 16) e cozinha (1,4; 22). No Treino, os botões `Pela porta`, `Pela janela` e `Pela cozinha` (até 3 vivas ao todo). Ela passeia perto de onde entrou.
- **Móveis:** a barata passa por baixo de tudo (é um inseto), menos da toca. Não derruba nada.
- **Escalar:** se o gato que ela persegue está num móvel mais alto, ela chega embaixo dele e escala em 0,8 s, parada e sem atacar. Pode ir direto do chão para a mesa. Saindo da borda, cai.
- **Luz da TV:** dentro dela, foge para o lado mais perto a 130% da velocidade de perseguição; fora, não entra.
- **Bagunça:** metade da velocidade na poça; não se corta nos cacos; leva choque das faíscas.
- **Planta:** folha tremendo chama para investigar.
- **Chinelo:** mata na hora (dano 999).
- O resto da IA (investida, mordida, status, desistir) segue a spec 007. A Investida não acerta gato em outra altura.

## Lobby e rede

- A posição enviada pelo `positionSender` ganha `level` (0 a 2) e `hidden` (booleano). As regras do RTDB aceitam os dois campos.
- O `RemoteCat` desenha na altura certa e some quando `hidden`.
- Eventos por relógio (porta, TV, sol) rodam iguais em todos os navegadores. O empurrão da porta é local (cada um empurra o próprio gato; a posição já é sincronizada).
- No Lobby nada cai nem quebra: a sala fica arrumada.
- O estado da bagunça (`MessState`) é uma lista de eventos (`{ t, tipo, id, direção, posição }`) aplicada em ordem. Rever a lista desde o começo reconstrói a sala, o que deixa pronta a sincronização na spec da partida.

## Arte

- Vista de cima em 3/4, como a praça: o pé fica no chão e cada móvel é um bloco (tampo subido `z` px + frente de `z` px), com sombra.
- **Paleta:** piso branco-lilás (`#f3f0f8`) com rejunte claro; parede lilás com rodapé branco; madeira (mesa, cadeiras com assento rosa, sapateira, rack); sofá azul-petróleo; toca de carpete bege com caminha rosa; planta verde em jarro de barro.
- **Estados quebrados:** cadeira de lado, planta deitada com torrão, TV de cara no chão com o pé solto; copo deitado, controle aberto com pilhas, chinelo azul com tira amarela.
- O gerador fica em `scripts/sprites/house.js` (o rascunho é o [house.js](./house.js) desta pasta). ~~O `export-sprites.mjs` passa a exportar para `public/assets/map/`~~ (mudou: a arte é gerada em tempo de execução por `src/game/houseArt.ts`): `sala.png` (chão e paredes), um PNG por móvel, `tv.png`, `porta.png`, os estados quebrados (`cadeira_tombada_<lado>.png`, `planta_caida_<lado>.png`, `tv_caida.png`) e os itens (`copo.png`, `copo_caido.png`, `controle.png`, `controle_caido.png`, `chinelo.png`). Cacos, terra e pegadas são pintados em código na camada de sujeira.

## Treino na sala

- O gato nasce na frente da toca.
- Os 3 arranhadores ficam no espaço livre entre a mesa e o rack: (22; 24), (26; 25,5) e (30; 24). Não tombam.
- O painel lateral ganha o **medidor de bagunça** e o botão `Nova rodada`.
- O registro conta os eventos ("A porta vai abrir!", "O jarro se espatifou", "O chinelo esmagou 2 baratas").

## Estrutura nova

```
src/data/house.json, house.ts (+ test)      # planta, alturas, zonas, itens, tombáveis, perigos, pesos da bagunça
src/game/terrain.ts (+ test)                # altura no ponto, subir/descer, bloqueio, esconder/sombra/luz (puro; muda com o que tombou)
src/game/houseEvents.ts (+ test)            # porta, TV e sol em função do tempo (puro)
src/game/mess.ts (+ test)                   # MessState: eventos, itens caídos, tombados, poças, cacos, terra, medidor (puro)
src/game/houseProps.ts (+ test)             # chinelada, queda de copo/controle, chute de chinelo, tombar por área (puro)
src/game/HouseMap.ts                        # monta a sala no Phaser: chão, camada de sujeira, móveis, itens, profundidade, porta, luzes
src/game/houseFx.ts                         # partículas que grudam no chão, poças, gotas, pegadas, faíscas, tremor
scripts/sprites/house.js                    # gerador da arte da sala
```

**Muda:** `PlayerCat` (altura, z, escondido, colisão pelo `terrain`, pegadas, cacos), `RemoteCat` (altura e escondido), `roach.ts` (entradas, luz, escalar, investigar, poça, faíscas), `TrainingScene` e `LobbyScene` (sala no lugar da praça), golpes do `TrainingScene` (avisam a área física ao `houseProps`), `effects.ts` (cores do fix), `moves.json` (campo `physical: true` nos 6 golpes e texto do salto), `mobs.json` (habitat e bio da barata), `positionSender`/`RoomChannel` e regras do RTDB (`level`, `hidden`).

**Sai:** `src/game/world.ts` e `src/game/plaza.ts` (o que ainda servir, como `followCamera`, `puff` e `makeLabel`, vai para `HouseMap.ts` ou `src/game/scene.ts`), o bueiro do treino e o empurrão de cadeira.

## Fora de escopo

- Outros cômodos (cozinha e corredor ficam fechados)
- Bagunça sincronizada pela rede (fica pronta como lista de eventos para a spec da partida)
- Limpar ou consertar no meio da rodada
- Minimapa no jogo
- Sons (chinelada, CRASH, TV, porta)
- Mais mobs e ondas de baratas automáticas

## Entregáveis

- [x] `house.json` com a planta, alturas, zonas, itens, tombáveis, perigos e pesos da bagunça
- [x] Arte da sala gerada em tempo de execução (chão, paredes, móveis, TV, porta, estados quebrados e itens)
- [x] Sala no Lobby e no Treino, no lugar da praça
- [x] Subir, descer e esconder-se nos móveis, com testes
- [x] Itens pequenos caindo ao passar e ficando no chão até o fim da rodada
- [x] Cadeiras, jarro e TV tombando com golpes físicos, com cacos, terra, água e faíscas
- [x] Medidor de bagunça e `Nova rodada` no Treino
- [x] Porta, TV e sol por relógio, iguais para todos no Lobby (teste com 2 contas ao mesmo tempo ainda pendente)
- [x] Baratas entrando pela porta, janela e cozinha, reagindo aos móveis e à bagunça
- [x] Arranhão vermelho (e 3ª patada azul) visíveis no piso branco

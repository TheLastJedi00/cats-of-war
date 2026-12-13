# Tasks — Spec 008: Mapa (a Sala)

Referência: [context.md](./context.md) · [preview.html](./preview.html) · [house.json](./house.json) · depende das specs 003, 005 e 007

Uma branch `feat/008-<fase>` por fase e um commit por task. No fim, merge em `release/008-mapa`.

## 0. Validação

- [x] 0.1 Você valida o preview (planta, escala, alturas, esconderijos, itens que caem, o que tomba, sujeira, medidor de bagunça) e as decisões do topo do context

## 1. Dados e regras puras — `feat/008-dados`

- [x] 1.1 Testes de `src/data/house.ts`: tipos, móveis por id, retângulos em px, entradas, nascimentos e itens dentro do chão, pesos da bagunça somando 100
- [x] 1.2 Mover `house.json` para `src/data/`, escrever `house.ts` e marcar `physical: true` nos 6 golpes físicos do `moves.json`
- [x] 1.3 Testes de `src/game/terrain.ts`: altura no ponto, salto sobe uma altura, bater na lateral, cair da borda, móvel mais alto é parede, sólidos do chão (pernas, jarro, encosto), Chico não cabe embaixo do sofá
- [x] 1.4 Testes de `terrain.ts` com a sala bagunçada: cadeira tombada vira obstáculo baixo e perde tampo e Sombra; jarro quebrado deixa de ser sólido e de esconder; TV caída vira obstáculo
- [x] 1.5 Testes de `terrain.ts`: Escondido (dentro e embaixo), Sombra, luz da TV anula Escondido, revelar por 1 s
- [x] 1.6 `src/game/terrain.ts`
- [x] 1.7 Testes de `src/game/houseEvents.ts`: fases da porta e arco do empurrão, ciclo da TV com o controle invertendo até o próximo ciclo, TV quebrada sempre desligada, faixa do sol no tempo
- [x] 1.8 `src/game/houseEvents.ts`
- [x] 1.9 Testes de `src/game/mess.ts`: rodada começa arrumada, cada evento soma o peso só na primeira vez, faixas do medidor, poças não secam, cacos e terra ficam, reconstruir o estado a partir da lista de eventos
- [x] 1.10 `src/game/mess.ts`
- [x] 1.11 Testes de `src/game/houseProps.ts`: copo e controle caem ao passar (não ao pular), caem da borda na direção do passo (do rack, para a frente), controle aperta a TV ao cair e ao ser pisado (recarga 3 s); chinelo chutado 28 px; chinelada (4 por rodada, aviso, círculo, mata barata, atordoa gato)
- [x] 1.12 Testes de `houseProps.ts`: tombar por área física a 16 px (cada um dos 6 golpes), golpe não físico não tomba, lado da queda, quem está na cadeira cai
- [x] 1.13 `src/game/houseProps.ts`

## 2. Arte — `feat/008-arte`

- [x] 2.1 Mover o gerador para `scripts/sprites/house.js` e apontar o `build-preview.mjs` para ele
- [x] 2.2 ~~`export-sprites.mjs` exporta PNGs~~ **Mudou:** a arte é gerada em tempo de execução a partir de `scripts/sprites/house.js` (`src/game/houseArt.ts`), a mesma fonte do preview. Sem PNG para manter em dia.
- [x] 2.3 Teste: tamanho de cada sprite gerado bate com o retângulo do móvel mais a altura (`houseArt.test.ts`)

## 3. Sala no Phaser — `feat/008-sala`

- [x] 3.1 `src/game/HouseMap.ts`: chão, camada de sujeira, móveis com profundidade pelo pé, TV à parte, folha da porta animada; `followCamera`, `puff` e `makeLabel` saem do `plaza.ts`
- [x] 3.2 `PlayerCat` usa o `terrain`: altura, z de base, sombra no tampo, salto que sobe e desce, desenho depois do móvel em que está
- [x] 3.3 Escondido no `PlayerCat` (40% e marca roxa para o dono), Sombra e luz; mirante afasta a câmera um nível
- [x] 3.4 `TrainingScene` e `LobbyScene` montam a sala; gatos nascem na frente da toca; arranhadores entre a mesa e o rack; bueiro sai

## 4. Mecânicas e bagunça no treino — `feat/008-bagunca`

- [x] 4.1 Itens pequenos no `HouseMap`: copos, controles e chinelos; caem ao passar, com a patada e com golpe físico
- [x] 4.2 Poça (cresce, escorrega, Molhado), gotas da borda e pegadas molhadas que secam
- [x] 4.3 Chinelada na sapateira com estoque de 4
- [x] 4.4 Golpes físicos do treino avisam a área ao `houseProps`; cadeira, jarro e TV tombam com animação, "CRASH!" e tremor
- [x] 4.5 Jarro: cacos de barro, terra e pegadas de terra; TV: cacos de vidro, luz apagada e faíscas com choque
- [x] 4.6 Dano dos cacos no gato andando no chão
- [x] 4.7 `src/game/houseFx.ts`: partículas que grudam na camada de sujeira, faíscas, respingos, imagens residuais do Três da Manhã
- [x] 4.8 Almofadas do sofá (salto maior), toca (cura, um gato por vez), sol, porta e planta tremendo
- [x] 4.9 Medidor de bagunça com a lista do que quebrou e botão `Nova rodada` no painel do treino; eventos no registro

## 5. Fix do arranhão — `feat/008-fix-arranhao`

- [x] 5.1 `effects.ts`: patada vermelha com contorno escuro, 3ª patada azul e maior, corte em X vermelho, poeira mais escura
- [x] 5.2 Conferir no Chrome os efeitos dos 9 golpes sobre o piso branco; o que sumir ganha contorno ou cor mais escura

## 6. Baratas na casa — `feat/008-baratas`

- [x] 6.1 Testes de `roach.ts`: entrar pela porta, janela e cozinha; fugir da luz e não entrar nela; não entrar na toca; escalar em 0,8 s; cair da borda; investigar a planta; metade da velocidade na poça; choque das faíscas; investida não acerta em outra altura
- [x] 6.2 `roach.ts` com as regras acima
- [x] 6.3 Botões `Pela porta`, `Pela janela` e `Pela cozinha` no treino (até 3 vivas)

## 7. Lobby e rede — `feat/008-lobby`

- [x] 7.1 Testes do `positionSender` e das regras do RTDB com `level` e `hidden`
- [x] 7.2 `positionSender`, `RoomChannel` e `database.rules.json` com `level` e `hidden`
- [x] 7.3 `RemoteCat` na altura certa e sumindo quando escondido
- [x] 7.4 Porta, TV e sol no Lobby pelo relógio do servidor; nada cai nem quebra no Lobby

## 8. Limpeza — `feat/008-limpeza`

- [x] 8.1 Remover `world.ts`, `plaza.ts`, testes da praça e o empurrão de cadeira
- [x] 8.2 Textos: salto em `moves.json` (móveis em vez de bancos e caixotes), habitat e bio da barata em `mobs.json`

## 9. Release e testes — `release/008-mapa`

- [x] 9.1 Merge das branches `feat/008-*` em `release/008-mapa`
- [x] 9.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [x] 9.3 Chrome, treino com os 3 gatos: chão → cadeira → mesa → descer; Chico barrado embaixo do sofá; esconder em cada esconderijo
- [x] 9.4 Chrome: andar derruba copo e controle (pular não); poça escorrega e não seca; controle liga a TV ao cair; chinelos chutados
- [x] 9.5 Chrome: cada golpe físico tomba cadeira, jarro e TV; os não físicos não tombam; cacos machucam, terra suja as patas, faíscas dão choque
- [x] 9.6 Chrome: bagunça chega a 100% derrubando tudo; `Nova rodada` deixa a sala arrumada
- [x] 9.7 Chrome: arranhão vermelho e 3ª patada azul visíveis no piso branco
- [x] 9.8 Chrome: baratas pelas 3 entradas, fugindo da luz, escalando e investigando a planta
- [ ] 9.9 (pendente: precisa de 2 contas logadas ao mesmo tempo; testado só com 1 aba) Chrome, Lobby com 2 abas: altura e esconderijo aparecem para o outro; porta, TV e sol iguais nas duas; sala sem bagunça
- [ ] 9.10 Marcar os entregáveis no `context.md` (feito) e abrir o PR (aguardando ok)

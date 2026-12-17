# Tasks — Spec 028: Visual HD-2D

Referência: [context.md](./context.md) · [preview.html](./preview.html) · depende das specs 008, 009, 021 e 027

Uma branch `feat/028-<fase>` por fase e um commit por task. No fim, merge em `release/028-visual-hd-2d`.

## 0. Validação

- [x] 0.1 Decisões: estilo **HD-2D** no Phaser 4.3; gameplay e rede intactos; normal maps **gerados por código**; luzes vindas de `house.json` (sol, TV, janela, corredor, cozinha); dia no Treino/Lobby e noite na Partida; piso de luz de 55% nos personagens; holofote no gato à noite; níveis `Alto`/`Médio`/`Baixo` com queda automática abaixo de 45 fps
- [x] 0.2 Revisão do `context.md` e da `preview.html` por você (comando *executar*)

## 1. Base pura — `feat/028-base`

- [x] 1.1 `src/game/hd/normals.ts` (puro): `normalMap()` (altura = alfa borrado + luminância, Sobel, força). `normals.test.ts`: superfície plana → `(128,128,255)`, rampa → inclinação certa, transparente → neutro
- [x] 1.2 `src/game/hd/quality.ts` (puro): `Gfx`, leitura e gravação em `cats-of-war:graphics`, padrão por renderer/ponteiro, `FpsGuard` (média móvel, queda uma vez por sessão). `quality.test.ts`
- [x] 1.3 `src/game/hd/lights.ts` (puro): `roomLights(house, { night, tvOn, sunT })` devolve a lista de luzes (posição, cor, raio, intensidade, cone) a partir de `house.json`. `lights.test.ts`: o sol segue `sunPoly`, a TV some quebrada ou desligada, nenhuma luz de sol à noite, no máximo 12 luzes (`MAX_LIGHTS`)

## 2. Luz e relevo — `feat/028-luz`

- [x] 2.1 `src/game/hd/HdLighting.ts`: `lights.enable()`, ambiente, sincroniza `roomLights` por quadro (cintilação da TV, balanço do sol) e flashes de golpe com o limite de 12 luzes
- [x] 2.2 Normal maps nas texturas: sala e móveis (`HouseMap.build`), gatos (`preloadCats`), baratas (`preloadMob`), filhotes e itens (`coraline.ts`), arranhador (`ScratchPost`). Textura `<chave>:n` + `setDataSource`; `setLighting(true)` nos objetos do mundo
- [x] 2.3 Noite: tira o véu `0x0b1030` fora do nível Baixo; piso de luz de 55% nos personagens; olhos emissivos (`pal.e`) apagados quando Escondido; holofote no próprio gato e nos aliados (some quando Escondido)
- [x] 2.4 Flash de golpe (120 ms, cor da classe) em `TrainingScene` e `MatchScene` quando o golpe acerta

## 3. Sombras e pós — `feat/028-pos`

- [x] 3.1 `src/game/hd/castShadows.ts`: silhuetas cisalhadas para longe da luz principal num `Layer` (profundidade `1.8`) com `addBlur`; móveis tombados/quebrados atualizam a silhueta
- [x] 3.2 Filtros da câmera: `addColorMatrix` (dia/noite), glow dos emissivos, `addTiltShift`, `addVignette`, por nível
- [x] 3.3 Poeira no raio de sol e no cone da TV (emissor `ADD`, máx. 60), só no Alto

## 4. Opções e cenas — `feat/028-opcoes`

- [x] 4.1 Menu de opções (spec 021): linha **Gráficos** (`Alto`/`Médio`/`Baixo`), aplicada na hora na cena aberta
- [x] 4.2 `FpsGuard` ligado em `TrainingScene`, `MatchScene` e `LobbyScene`, com a linha no registro ao cair de nível
- [x] 4.3 Nomes, números, `!` e ícones de status com `setLighting(false)`, legíveis em todos os níveis

## 5. Release e testes — `release/028-visual-hd-2d`

- [x] 5.1 Merge das branches `feat/028-*` em `release/028-visual-hd-2d`
- [x] 5.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [~] 5.3 (feito: Treino de dia e Partida solo à noite nos 3 níveis, troca pelo ☰ com o jogo pausado, queda automática simulada; pendente: Partida com 2–3 abas e throttling real de CPU) No Chrome (`localhost:4200` com emuladores): Treino (dia) e Partida com 2–3 abas (noite) nos 3 níveis; TV ligando/quebrando apaga a luz; fps no DevTools ≥ 60 no Alto (desktop); queda automática forçada (CPU throttling 6×)
- [x] 5.4 Abrir o PR contra a `main`

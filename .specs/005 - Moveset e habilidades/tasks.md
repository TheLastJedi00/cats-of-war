# Tasks — Spec 005: Moveset e habilidades

Referência: [context.md](./context.md) · [preview.html](./preview.html)

Uma branch `feat/005-<fase>` por fase e um commit por task. No fim, merge em `release/005-moveset`.

## 0. Validação

- [x] 0.1 Você valida o [preview.html](./preview.html) (golpes, números, carregamentos e salto); os ajustes vão para `moves.json` e para o context antes de executar

## 1. Dados e lógica de combate — `feat/005-combate`

- [x] 1.1 Mover `moves.json` para `src/data/` com os tipos (`Move`, `Recharge`, `Shape`, `JumpStats`)
- [x] 1.2 Testes de `formulas.ts`: dano, crítico, Embalo, intervalo da Patada, recarga do salto
- [x] 1.3 `formulas.ts`
- [x] 1.4 Testes de `recharge.ts`: recarga simples, cargas, segurar, após o efeito, Energia e recargas aceleradas (Três da Manhã)
- [x] 1.5 `recharge.ts`
- [x] 1.6 Testes de `shapes.ts`: corpo a corpo, linha, área em volta, área à distância, cone, alvo à distância
- [x] 1.7 `shapes.ts`
- [x] 1.8 Testes de `jump.ts`: fases, altura `z` em arco, quadro por fase, golpe guardado para o pouso
- [x] 1.9 `jump.ts`
- [x] 1.10 Testes de `CatFighter.ts`: passivas (Couro de Rua, Pelúcia Silenciosa, Zoomies), escudo, Camuflagem, fontes de Energia, terceira patada
- [x] 1.11 `CatFighter.ts`

## 2. Sprites do salto — `feat/005-sprites`

- [x] 2.1 `poseJump` no gerador da spec 001 (`preview.template.html`), com o mesmo resultado do preview desta spec
- [x] 2.2 `export-sprites.mjs` exporta `jump_right` e `jump_left`; `AnimId` e `ANIM_FPS` ganham o salto
- [x] 2.3 Regerar o preview da spec 001 com o salto na Catdex

## 3. Salto no lobby — `feat/005-salto`

- [x] 3.1 `LobbyScene`: `Espaço` salta, com altura `z`, sombra e passagem sobre obstáculos baixos
- [x] 3.2 Obstáculos baixos e altos separados no mapa (`world.ts`)
- [x] 3.3 Testes das regras do Realtime Database: `z` e `anim` de salto em `roomPos`
- [x] 3.4 Regras atualizadas; `PosUpdate` e `PositionSender` com `z`
- [x] 3.5 `RemoteTrack` interpola o `z`; `RemoteCat` mostra o salto dos outros

## 4. Campo de treino — `feat/005-treino`

- [x] 4.1 Item `Treino` no menu e tela `#/training` (com a escolha de gato de `#/play`)
- [x] 4.2 `TrainingScene` com os 3 arranhadores (HP, Pelagem, empurrão, reaparecer)
- [x] 4.3 Golpes ligados ao `CatFighter`: teclas `J` `K` `L` `I` e segurar o `K` da Barrigada
- [x] 4.4 Efeitos dos golpes em código (`effects.ts`): arco, onda, linha, cone, nuvem, fumaça, imagens residuais
- [x] 4.5 Números de dano e ícones de estado nos arranhadores
- [x] 4.6 `MoveButtons`: grupo de botões estilo Unite, com recarga, cargas e Energia (mouse e toque)
- [x] 4.7 HUD: HP com escudo, Energia, Embalo, Camuflagem e `Tomar golpe`

## 5. Release e testes — `release/005-moveset`

- [x] 5.1 Merge das branches `feat/005-*` em `release/005-moveset`
- [x] 5.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [x] 5.3 Chrome: os 4 golpes de cada gato no campo de treino, com o dano igual à tabela do preview
- [x] 5.4 Chrome: salto dos 3 gatos, passando sobre banco e caixote e bloqueado pela barraca
- [x] 5.5 Chrome com 2 abas no lobby multi: o salto aparece para o outro jogador
- [x] 5.6 Marcar os entregáveis no `context.md` e abrir o PR

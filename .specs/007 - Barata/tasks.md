# Tasks — Spec 007: Barata

Referência: [context.md](./context.md) · [preview.html](./preview.html) · depende da spec 006

Uma branch `feat/007-<fase>` por fase e um commit por task. No fim, merge em `release/007-barata`.

## 0. Validação

- [x] 0.1 Você valida o preview (sprite, números, comportamento, esquiva) e a decisão de a barata aparecer só no treino

## 1. Dados — `feat/007-dados`

- [x] 1.1 Testes de `src/data/mobs.ts`: tipos, redução da Carapaça, ataques por id
- [x] 1.2 Mover `mobs.json` para `src/data/` e escrever `mobs.ts`
- [x] 1.3 Testes de `src/combat/mobDamage.ts`: dano no gato (Pelagem), dano na barata (Garra e Carapaça), mínimo 1, tabela do context
- [x] 1.4 `src/combat/mobDamage.ts`

## 2. Sprite — `feat/007-sprite`

- [x] 2.1 Mover o gerador para `scripts/sprites/mobs.js` e apontar o `build-preview.mjs` para ele
- [x] 2.2 `export-sprites.mjs` exporta `barata_<anim>_<lado>.png`
- [x] 2.3 Teste: largura de cada PNG = 32 × quadros

## 3. IA — `feat/007-ia`

- [x] 3.1 Testes de `src/combat/roach.ts`: passear, perceber pelo raio, ignorar Nezuko camuflada, perseguir, desistir depois de 3 s longe
- [x] 3.2 Testes: mordida com aviso e recarga; investida só de 40 a 110 px, aviso, trajeto, recarga, empurrão
- [x] 3.3 Testes: gato no ar não é atingido pela investida (esquiva); mordida acerta no ar
- [x] 3.4 Testes: atordoada, cega, provocada; derrotada e reaparecimento
- [x] 3.5 `src/combat/roach.ts`

## 4. Treino — `feat/007-treino`

- [x] 4.1 `src/game/targets.ts`: interface comum de alvo; `ScratchPost` passa a usá-la
- [x] 4.2 `src/game/Roach.ts`: sprite, sombra, barra de HP, "!" e faixa de aviso da investida
- [x] 4.3 Golpes do gato acertam baratas (patada, golpes 1 e 2, especial) com os status
- [x] 4.4 Dano no gato (HP mínimo 1), empurrão, "Esquiva!" e registro no log
- [x] 4.5 Botão `Soltar barata` (até 3) e bueiro no campo

## 5. Dex — `feat/007-dex`

- [x] 5.1 Lista de mobs com `#M01 Barata`
- [x] 5.2 Ficha da barata: palco e animações, dados, ataques, comportamento, dicas, tabela contra cada gato

## 6. Release e testes — `release/007-barata`

- [x] 6.1 Merge das branches `feat/007-*` em `release/007-barata`
- [x] 6.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [x] 6.3 Chrome, treino com os 3 gatos: patadas para derrubar e dano recebido batem com a tabela
- [x] 6.4 Chrome: saltar na investida dá "Esquiva!" e 0 de dano; no chão, dano e empurrão
- [x] 6.5 Chrome: Barrigada atordoa, Tempestade cega, Miado provoca; Nezuko camuflada passa despercebida
- [x] 6.6 Chrome: ficha da barata na Dex
- [x] 6.7 Marcar os entregáveis no `context.md` e abrir o PR

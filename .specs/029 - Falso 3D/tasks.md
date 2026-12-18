# Tasks — Spec 029: Falso 3D

Referência: [context.md](./context.md) · [preview.html](./preview.html) · depende da spec 028

Uma branch `feat/029-<fase>` por fase e um commit por task. No fim, merge em `release/029-falso-3d`.

## 0. Validação

- [x] 0.1 Decisões: sprite stacking recortado da arte atual; câmera fixa em 0° com perspectiva DS (`k = 0.3`); **plano B** (filtro de tela, a luz da 028 calculada antes); sprites 2D em pé e sem escala; parede do fundo numa câmera própria; Alto (fatias de 1 px), Médio (2 px) e Baixo (visual de hoje)
- [x] 0.2 Visual aprovado no preview (câmera fixa 0° + DS; brilho da TV só na borda de cima)

## 1. Base pura — `feat/029-base`

- [x] 1.1 `src/game/stack/perspective.ts` (puro): `sAt`, `sceneRow`, `screenOf`, `toScreen`, `toScene`, `project`, `screenToWorld` e a moldura (`framing`: folga acima e dos lados para o filtro). `perspective.test.ts`: `k = 0` é a identidade, base em `s = 1`, topo em `1 - k`, ida e volta, ponto subido na mesma coluna do pé
- [x] 1.2 `src/game/stack/model.ts` (puro): `boxesOf(f, back)` (seção 2) e `sliceSpec` (cor dominante, laterais e cantos). `model.test.ts`: caixas de cada móvel dentro do `rect`, alturas certas, encosto no lado certo, cor dominante e sombreado
- [x] 1.3 `src/game/stack/stackShadows.ts` (puro): pegadas deslocadas `k · dirLuz` de cada caixa (dia e noite, rack e TV sem sombra à noite, alcance de 700 px). `stackShadows.test.ts`

## 2. Render — `feat/029-render`

- [x] 2.1 `PerspectiveFilter` (controlador + *render node* + shader, amostragem *nearest*) e a moldura da câmera principal (viewport com folga, `followOffset`, limites)
- [x] 2.2 *Render node* `Fake3DTransformer`: cada objeto do mundo é `floor` (chão: sem ajuste), `bill` (sprite em pé e sem escala, padrão) ou `quad3d` (peça com os 4 cantos no mundo, com altura). Ligado sozinho a todo objeto novo da cena
- [x] 2.3 Pilhas: atlas `house:stack:<id>` (tampo, frente e laterais por faixa de altura, ver "Ajustes na execução") com normal map próprio; `HouseMap` troca as imagens dos móveis pelas pilhas; tombando, volta o sprite de hoje
- [x] 2.4 Parede do fundo numa câmera de fundo sem filtro (faixas de `house:room` e da porta, escala `s` do pé), com a luz por `setTint`; o chão da câmera principal começa na linha 96
- [x] 2.5 Sombras das fatias (`house:stack-shadow-dia`/`-noite`, borradas uma vez) no lugar das silhuetas dos móveis; brilho da TV só na borda de cima da pilha

## 3. Níveis e cenas — `feat/029-cenas`

- [x] 3.1 `Fake3D` (orquestrador, criado pelo `HdLighting`): Alto e Médio ligam, Baixo desliga, aplicado na hora pelo menu de opções; Canvas fica no Baixo
- [x] 3.2 `TrainingScene`, `MatchScene` e `LobbyScene` ligadas pelo `HdLighting`; luzes da 028 compensadas pela folga da câmera (vinheta e tilt-shift já seguem a área visível)

## 4. Release e testes — `release/029-falso-3d`

- [x] 4.1 Merge das branches `feat/029-*` em `release/029-falso-3d`
- [x] 4.2 `npm test` e `npm run build` sem erros
- [x] 4.3 No Chrome (`localhost:4200`): Treino (dia) e Partida (noite) nos 3 níveis; móveis em volume, sprites em pé, parede limpa, TV tombando
- [x] 4.4 Abrir o PR contra a `main`

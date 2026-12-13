# Tasks — Spec 006: Dex

Referência: [context.md](./context.md) · Catdex da spec 001 ([preview.html](../001%20-%20Modelos/preview.html))

Uma branch `feat/006-<fase>` por fase e um commit por task. No fim, merge em `release/006-dex`.

## 1. Dados e componentes — `feat/006-base`

- [x] 1.1 Testes de `src/data/dex.ts`: entradas dos gatos na ordem do número, rótulos de carregamento e formato dos golpes, próxima/anterior com volta
- [x] 1.2 `src/data/dex.ts`
- [x] 1.3 Testes do `Radar`: pontos por atributo, escala 1 a 100, comparação tracejada
- [x] 1.4 `src/ui/Radar.ts`
- [x] 1.5 `src/ui/DexList.ts` (setas, teclas 1 a 9, `aria-selected`) e `src/ui/MoveCard.ts`

## 2. Telas — `feat/006-telas`

- [x] 2.1 Item `Dex` no menu e rotas `#/dex`, `#/dex/gatos`, `#/dex/mobs`
- [x] 2.2 Entrada da Dex com os dois cartões e o teclado (setas, Enter, Esc)
- [x] 2.3 Ficha dos gatos: palco com sprite e botões de animação, radar, derivados
- [x] 2.4 Ficha dos gatos: cabeçalho, fatos, personalidade, bio, atributos, mecânica, habilidades com os golpes e o salto, confrontos
- [x] 2.5 Catálogo de mobs com o estado vazio
- [x] 2.6 `dex.css`: cor da classe, layout de celular (lista em fileira, colunas empilhadas)

## 3. Release e testes — `release/006-dex`

- [x] 3.1 Merge das branches `feat/006-*` em `release/006-dex`
- [x] 3.2 `npm test` e `npm run build` sem erros
- [x] 3.3 Chrome: menu → Dex → Gatos, trocar de gato pelo clique, pelas setas e pelos números, todas as animações
- [x] 3.4 Chrome: conferir a ficha com o preview da spec 001 (bio, atributos, derivados) e os golpes com o `moves.json`
- [x] 3.5 Chrome: Mobs hostis vazio, `Voltar` e Esc, link direto `#/dex/gatos?id=neskau`, largura de celular
- [x] 3.6 Marcar os entregáveis no `context.md` e abrir o PR

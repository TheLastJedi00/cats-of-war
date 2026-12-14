# Tasks — Spec 013: Música de batalha

Referência: [context.md](./context.md) · depende das specs 009 e 011

Uma branch `feat/013-musica` e um commit por task. No fim, merge em `release/013-musica-de-batalha`.

## 1. Música — `feat/013-musica`

- [x] 1.1 Faixa em `src/audio/battle.m4a`
- [x] 1.2 Testes de `src/audio/music.ts` (fase, fades, mudo, segundo plano, autoplay recusado, destroy)
- [x] 1.3 `src/audio/music.ts`: `musicWanted` e `BattleMusic`
- [x] 1.4 Partida toca a música na fase `night`; botão de som fala de efeitos e música

## 2. Release e testes — `release/013-musica-de-batalha`

- [x] 2.1 Merge de `feat/013-musica` em `release/013-musica-de-batalha`
- [x] 2.2 `npm test` e `npm run build` sem erros
- [x] 2.3 Noite solo no navegador: silêncio no Anoitecendo, música na 00:00, mudo e fade no fim
- [x] 2.4 Marcar os entregáveis no `context.md` e abrir o PR

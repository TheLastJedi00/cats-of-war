# Tasks — Spec 011: Efeitos sonoros

Referência: [context.md](./context.md) · depende das specs 003, 005, 007, 008 e 009

Uma branch `feat/011-<fase>` por fase e um commit por task. No fim, merge em `release/011-efeitos-sonoros`.

## 0. Validação

- [x] 0.1 Decisões alinhadas: síntese procedural retrô via Web Audio API, botão de mudo persistido no HUD, som exclusivo dedicado para cada ataque de personagem ou mob, sincronização dos sons de outros gatos no multiplayer via RTDB

## 1. Motor de áudio e catálogo — `feat/011-audio`

- [x] 1.1 Testes unitários em `src/audio/sfx.test.ts`: fallback silencioso sem `AudioContext`, cooldown anti-spam por chave, limite de vozes simultâneas, persistência de `muted` em `localStorage` e atenuação de volume (`gain`) para sons remotos
- [x] 1.2 Criar `src/audio/sfx.ts` com inicialização/desbloqueio lazy do `AudioContext` no primeiro gesto do usuário, controle de mute/volume mestre, cooldown por chave e primitivas de síntese (osciladores, pitch sweep, ruído branco filtrado e envelopes)
- [x] 1.3 Criar `src/audio/sounds.ts` com catálogo tipado (`SoundId`, `NET_SFX_IDS`, `ATTACK_SOUNDS`) e receitas dedicadas para movimento/colisão, itens/móveis (incluindo copo quebrando, planta caindo/quebrando e TV caindo/quebrando) e todos os 15 ataques (Patada, 3ª patada por classe, 9 habilidades/especiais, Mordidinha e Investida da barata), mais testes em `src/audio/sounds.test.ts` garantindo cobertura 1:1 com `moves.json` e `mobs.json`

## 2. Rede e regras RTDB (TDD) — `feat/011-rede`

- [x] 2.1 Testes em `tests/rules/rtdb-match.test.ts` para `roomMatch/$roomId/sfx/$pushId`: leitura/escrita apenas para integrantes da sala, `uid == auth.uid`, `s` validado contra `NET_SFX_IDS`, `t` numérico e rejeição de campos extras
- [x] 2.2 Atualizar `scripts/build-database-rules.mjs` com as regras de `roomMatch/$roomId/sfx` e gerar `database.rules.json` (`npm run rules:build`)
- [x] 2.3 Estender `MatchChannel` (`src/net/MatchChannel.ts`), `LocalMatchChannel.ts` e `RtdbMatchChannel.ts` com `sendSfx` e `onSfx` (filtrando eventos do próprio `uid`), com testes em `src/net/LocalMatchChannel.test.ts` e `tests/net/RtdbMatchChannel.test.ts`

## 3. Integração nas cenas e HUD — `feat/011-cenas`

- [x] 3.1 Integrar sons de movimento, colisão, salto, pouso, escorregão e eventos da sala em `PlayerCat.ts`, `CatRoom.ts`, `RemoteCat.ts` (salto de gatos remotos) e `HouseMap.ts` (itens caindo, controle/TV, chinelo, cadeira, copo quebrando, planta caindo/quebrando, TV caindo/quebrando e trampolim do sofá)
- [x] 3.2 Integrar sons exclusivos de ataques em `TrainingScene.ts` e `MatchScene.ts` (todos os golpes dos 3 gatos + ataques de `Roach` e `NetRoach`/`bites`) e sincronizar sons de outros gatos via `MatchChannel.sendSfx` / `onSfx` com volume atenuado (`0.65×`)
- [x] 3.3 Conectar `unlockAudio()` no primeiro gesto do usuário e criar botão discreto de som/mudo (`src/ui/SoundToggle.ts`) integrado ao HUD de `lobby.ts`, `training.ts` e `match.ts`

## 4. Release e testes — `release/011-efeitos-sonoros`

- [x] 4.1 Merge das branches `feat/011-*` em `release/011-efeitos-sonoros`
- [x] 4.2 `npm test`, `npm run test:rules`, `npx tsc --noEmit` e `npm run build` sem erros
- [ ] 4.3 Testar no Chrome (localhost 4200): colisão, salto, salto no sofá, escorregão na poça, queda de itens, copo quebrando, planta caindo e quebrando, TV caindo e quebrando, botão de mudo, todos os ataques no Treino e sincronização de sons entre 2 abas numa partida multiplayer
- [x] 4.4 Abrir PR de `release/011-efeitos-sonoros` para `main`

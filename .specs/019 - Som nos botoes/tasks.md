# Tasks — Spec 019: Som nos botões dos menus

Referência: [context.md](./context.md) · depende das specs 011, 015, 016 e 018

Uma branch `feat/019-<fase>` por fase e um commit por task. No fim, merge em `release/019-som-botoes`.

## 0. Validação

- [x] 0.1 Respostas: **um som por tipo** (confirmar, voltar, ligar/desligar, perigo); **som de cursor** nas setas do teclado
- [ ] 0.2 Revisão deste context.md por você

## 1. Sons — `feat/019-sons`

- [ ] 1.1 Testes: os 6 sons `ui_*` existem, nenhum abaixo de 0,1 s, `ui_danger` ≥ 0,4 s
- [ ] 1.2 Partituras `ui_cursor`, `ui_confirm`, `ui_back`, `ui_toggle_on`, `ui_toggle_off`, `ui_danger` em `src/audio/sounds.ts`, com prioridade `P.ui = 4`
- [ ] 1.3 Grupo "Interface (spec 019)" no banco de sons (`/sounds`) e `data-sfx="off"` na tela

## 2. Ouvinte global — `feat/019-ouvinte`

- [ ] 2.1 Testes: `uiSoundFor` (padrão, `data-sfx`, `danger`, `off` em ancestral, não-botão, `disabled`)
- [ ] 2.2 Testes: `bindUiSounds` (clique toca uma vez; texto dentro do botão; seta que move o foco toca cursor; seta sem mudar foco e `mouseenter` não tocam)
- [ ] 2.3 `src/ui/uiSound.ts` com `uiSoundFor` e `bindUiSounds` (`gain` 0,6, `cooldownMs` 60); chamado em `main.ts`
- [ ] 2.4 Prop `sfx` no `Button` (vira `data-sfx`)

## 3. Telas — `feat/019-telas`

- [ ] 3.1 Testes: `SoundToggle` (ligar toca depois do mudo sair, desligar toca antes do mudo entrar, sem som duplo); Esc e toque fora tocam `ui_back` no `Overlay` e no `GameMenu`
- [ ] 3.2 `SoundToggle`, `FullscreenFab` e item Tela cheia do ☰ com `data-sfx="off"` e ligar/desligar próprios
- [ ] 3.3 `Overlay` e `GameMenu`: `ui_back` ao fechar por Esc/toque fora; ☰ alterna confirmar/voltar
- [ ] 3.4 Marcar `back`, `danger` e `off` conforme a tabela "Botões por tela" (menu, jogar, praça/sala, partida, resultado, ☰, Dex, login/verificação, tela cheia, `MoveButtons`, joystick)

## 4. Release e testes — `release/019-som-botoes`

- [ ] 4.1 Merge das branches `feat/019-*` em `release/019-som-botoes`
- [ ] 4.2 `npm test` e `npm run build` sem erros
- [ ] 4.3 No Chrome (localhost 4200, desktop e celular deitado 844×390): os casos da seção Testes do `context.md`
- [ ] 4.4 Marcar os entregáveis no `context.md` e abrir o PR

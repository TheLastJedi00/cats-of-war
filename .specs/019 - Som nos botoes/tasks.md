# Tasks — Spec 019: Som nos botões dos menus

Referência: [context.md](./context.md) · depende das specs 011, 015, 016 e 018

Uma branch `feat/019-<fase>` por fase e um commit por task. No fim, merge em `release/019-som-botoes`.

## 0. Validação

- [x] 0.1 Respostas: **um som por tipo** (confirmar, voltar, ligar/desligar, perigo); **som de cursor** nas setas do teclado
- [x] 0.2 Revisão deste context.md por você

## 1. Sons — `feat/019-sons`

- [x] 1.1 Testes: os 6 sons `ui_*` existem, nenhum abaixo de 0,1 s, `ui_danger` ≥ 0,4 s
- [x] 1.2 Partituras `ui_cursor`, `ui_confirm`, `ui_back`, `ui_toggle_on`, `ui_toggle_off`, `ui_danger` em `src/audio/sounds.ts`, com prioridade `P.ui = 4`
- [x] 1.3 Grupo "Interface (spec 019)" no banco de sons (`/sons`) e `data-sfx="off"` na tela

## 2. Ouvinte global — `feat/019-ouvinte`

- [x] 2.1 Testes: `uiSoundFor` (padrão, `data-sfx`, `danger`, `off` em ancestral, não-botão, `disabled`)
- [x] 2.2 Testes: `bindUiSounds` (clique toca uma vez; texto dentro do botão; seta que move o foco toca cursor; seta sem mudar foco e `mouseenter` não tocam)
- [x] 2.3 `src/ui/uiSound.ts` com `uiSoundFor` e `bindUiSounds` (`gain` 0,6, `cooldownMs` 60); chamado em `main.ts`
- [x] 2.4 Prop `sfx` no `Button` (vira `data-sfx`)

## 3. Telas — `feat/019-telas`

- [x] 3.1 Testes: `SoundToggle` (ligar toca depois do mudo sair, desligar toca antes do mudo entrar, sem som duplo); Esc e toque fora tocam `ui_back` no `Overlay` e no `GameMenu`
- [x] 3.2 `SoundToggle`, `FullscreenFab` e item Tela cheia do ☰ com `data-sfx="off"` e ligar/desligar próprios
- [x] 3.3 `Overlay` e `GameMenu`: `ui_back` ao fechar por Esc/toque fora; ☰ alterna confirmar/voltar
- [x] 3.4 Marcar `back`, `danger` e `off` conforme a tabela "Botões por tela" (menu, jogar, praça/sala, partida, resultado, ☰, Dex, login/verificação, tela cheia, `MoveButtons`, joystick)

## 4. Release e testes — `release/019-som-botoes`

- [x] 4.1 Merge das branches `feat/019-*` em `release/019-som-botoes`
- [x] 4.2 `npm test` e `npm run build` sem erros
- [x] 4.3 No Chrome (localhost 4200, desktop e celular deitado 844×390): os casos da seção Testes do `context.md`. Feito em dev na 4201 (o Vite do projeto que já estava rodando; a 4200 estava ocupada), com os emuladores e o `gato1`. Como o Chrome automatizado não deixa ouvir, uma sonda no Web Audio registrou cada som tocado. Conferidos: cursor nas setas do menu e da escolha de gato (passar o mouse não toca); Jogar e Dex confirmam; Cancelar, Voltar e Esc tocam voltar; Sair da conta e Sair do treino tocam perigo; ☰ confirma ao abrir e volta ao fechar (pelo ☰, Continuar, Esc e toque fora); Som: Off toca desligar e depois nada toca; Som: On toca ligar; no treino as setas andam com o gato sem cursor e o botão de golpe não toca som de menu; `/sons` toca só o som testado e tem o grupo Interface. O celular deitado não foi testado à parte: o som não depende do layout
- [x] 4.4 Marcar os entregáveis no `context.md` e abrir o PR (#22)

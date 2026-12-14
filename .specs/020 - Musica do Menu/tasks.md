# Tasks — Spec 020: Música do menu

Referência: [context.md](./context.md) · depende das specs 011, 013 e 018

Uma branch `feat/020-<fase>` por fase e um commit por task. No fim, merge em `release/020-musica-do-menu`.

## 0. Validação

- [x] 0.1 Respostas: treino **sem música**; ao voltar da partida a faixa **recomeça do início**; botão de som **no menu principal** (item da lista) e no login
- [x] 0.2 Revisão deste context.md por você

## 1. Motor — `feat/020-motor`

- [x] 1.1 Testes de `LoopMusic` (`setWanted`, fade in/out, `restartOnPlay`); os testes da `BattleMusic` continuam passando
- [x] 1.2 `src/audio/music.ts`: extrair `LoopMusic` da `BattleMusic`, que passa a usá-la por dentro

## 2. Música do menu — `feat/020-menu`

- [x] 2.1 Faixa em `src/audio/menu.m4a`
- [x] 2.2 Testes de `src/audio/menuMusic.ts` (rotas, troca entre menus sem recomeço, saída para partida/treino, volta, mudo, autoplay recusado)
- [x] 2.3 `src/audio/menuMusic.ts`: `menuMusicWanted` e `bindMenuMusic` (volume 0,25, fade out 1 s, fade in 0,6 s); chamado em `main.ts`
- [x] 2.4 Testes: item Som do menu principal (rótulo segue o mudo, setas passam por ele, toca ligar/desligar sem som duplo)
- [x] 2.5 Item "Som: On/Off" no menu principal, abaixo de Tela cheia; `SoundToggle` no login abaixo do formulário

## 3. Release e testes — `release/020-musica-do-menu`

- [x] 3.1 Merge das branches `feat/020-*` em `release/020-musica-do-menu`
- [x] 3.2 `npm test` e `npm run build` sem erros
- [x] 3.3 No Chrome (localhost 4200, com os emuladores): os casos da seção Testes do `context.md`. Feito em dev na 4201 (o Vite do projeto; a 4200 é outro projeto), com os emuladores e o `gato1`, e uma sonda no `HTMLMediaElement` (o Chrome automatizado não deixa ouvir). Conferidos: no login a música começa no primeiro toque a 25%; Som do login desliga e religa continuando de onde parou; login → menu sem recomeçar; setas do menu chegam ao "Som: On" com a dica e Enter desliga/religa; menu → Dex → Dex gatos/mobs → Jogar → praça sem nenhum `play()` novo; praça → partida solo: fade out até pausar em 1 s, silêncio no Anoitecendo e a música de batalha na 00:00; partida → menu: recomeça do 0:00 com fade in; treino em silêncio e ao sair volta; sem erros no console. O segundo plano não foi testado à parte no navegador: a lógica é a da spec 013, coberta pelos testes
- [x] 3.4 Marcar os entregáveis no `context.md` e abrir o PR (#23)

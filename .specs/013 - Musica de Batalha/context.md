# Spec 013 — Música de batalha

Depende das specs 009 (partida) e 011 (efeitos sonoros e botão de som).

## Objetivo

Tocar a música de batalha (`Battle_Cats_Of_War.m4a`) **só durante a batalha**: da 00:00 até o amanhecer (04:00) da partida. Fica muda no menu, no lobby, no treino e no "Anoitecendo".

## A faixa

| Item | Valor |
| --- | --- |
| Arquivo | `src/audio/battle.m4a` (veio desta pasta) |
| Formato | AAC em M4A, 44,1 kHz, estéreo, ~193 kbps, **4 MB** |
| Duração | 2 min 45 s (a noite dura 4 min, por isso toca em loop) |
| Volume da faixa | média −17,6 dB, pico −1,3 dB: master alto, por isso toca a 35% para ficar abaixo dos golpes |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Quando toca | Na fase `night` da partida (00:00 a 04:00), solo e multiplayer | É a batalha: as hordas entram nessa fase. No "Anoitecendo" (10 s) os gatos só se posicionam |
| Fim | **Fade out de 2 s** no amanhecer (04:00) ou quando a partida acaba antes (todos desmaiados) | Termina junto com a batalha sem corte seco, antes da tela de resultado |
| Começo | Fade in de 0,6 s na 00:00, do início da faixa | Entrada clara junto com a 1ª hora da noite |
| Quem entra atrasado | Começa a faixa do início (não sincroniza entre jogadores) | Cada um ouve a própria música; sincronizar não muda nada no jogo |
| Treino | **Sem música** | Não é a batalha; fica para outra spec se quiser |
| Reprodução | `HTMLAudioElement` com `loop` | Tocar a faixa decodificada no Web Audio ocuparia ~58 MB de memória; o elemento de áudio faz streaming. O loop pode ter uma pausa curtíssima na emenda |
| Carregamento | O arquivo começa a baixar quando a partida abre (`preload="auto"`), durante o "Anoitecendo" | Os 4 MB não pesam no menu nem no lobby, e chegam a tempo da 00:00 |
| URL | Importado pelo Vite (`battle.m4a?url`), com hash no nome | Cache longo sem servir arquivo velho quando a faixa mudar |
| Mudo | O mesmo botão **Som: On/Off** da spec 011 silencia efeitos e música; ao reativar no meio da batalha, a música volta | Um controle só, já salvo no `localStorage` |
| Segundo plano | Pausa quando a aba ou o app sai de vista e continua ao voltar, se ainda for batalha | Não tocar com o celular bloqueado ou em outro app (APK da spec 004) |
| Autoplay | O jogador já clicou várias vezes antes da batalha (menu, lobby); se o navegador recusar o `play()`, tenta de novo no próximo toque ou tecla | Sem erro no console e sem botão extra |

## Estrutura nova

```
src/audio/
├─ battle.m4a
├─ music.ts        # musicWanted(fase, acabou) e BattleMusic (fade, loop, mudo, segundo plano)
└─ music.test.ts
```

`src/screens/match.ts` cria a `BattleMusic` ao abrir a partida, chama `update()` a cada quadro com a fase do HUD e destrói ao sair.

## Testes

- **Vitest (`music.test.ts`)**, com um elemento de áudio falso:
  - `musicWanted`: só `night` sem partida encerrada;
  - começa no `night` com fade in e para com fade out no `dawn` ou no fim;
  - mudo: não toca; reativar no meio da batalha volta a tocar;
  - aba escondida pausa e ao voltar continua;
  - `play()` recusado tenta de novo no próximo gesto;
  - `destroy()` para e solta o arquivo.
- **No navegador:** noite solo (`#/match?solo=1`): silêncio no "Anoitecendo", música na 00:00, botão Som desliga e religa, fade no fim.

## Fora de escopo

- Música no menu, lobby e treino
- Controle de volume separado para música e efeitos
- Faixas diferentes por horda ou intensidade dinâmica

## Entregáveis

- [x] Música tocando só na batalha, em loop, com fade in e fade out
- [x] Botão de som controlando efeitos e música
- [x] Pausa em segundo plano

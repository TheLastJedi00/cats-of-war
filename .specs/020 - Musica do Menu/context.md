# Spec 020 — Música do menu

Depende das specs 011 (motor de som e mudo), 013 (música de batalha) e 018 (menu ☰).

## Objetivo

Tocar a música do menu (`Menu_Cats_of_War.m4a`) **desde o login, em todos os menus e no lobby**, sem recomeçar a cada troca de tela. Ela para quando o jogo começa (partida e treino) e volta quando o jogador sai do jogo para os menus.

## A faixa

| Item | Valor |
| --- | --- |
| Arquivo | `src/audio/menu.m4a` (veio desta pasta) |
| Formato | AAC em M4A, 44,1 kHz, estéreo, 192 kbps, **1,9 MB** |
| Duração | 1 min 21 s (toca em loop) |
| Volume da faixa | média −14,5 dB, pico −1,1 dB: cerca de **3 dB mais alta** que a de batalha (−17,6 dB), por isso toca a **25%** (a de batalha toca a 35%) para as duas soarem iguais |

## Onde toca

| Tela | Rota | Música do menu |
| --- | --- | --- |
| Login, verificação, retorno do login | `/login`, `/verify`, `/auth/callback` | Toca |
| Menu principal | `/menu` | Toca |
| Jogar (escolha de modo e gato) | `/play` | Toca |
| Praça e sala (lobby) | `/lobby` | Toca |
| Dex | `/dex`, `/dex/gatos`, `/dex/mobs` | Toca |
| Partida (Anoitecendo, noite, resultado) | `/match` | **Não toca**: Anoitecendo e resultado ficam em silêncio e a noite tem a música de batalha (spec 013) |
| Treino | `/training` | **Não toca** (validado): treino fica em silêncio, como hoje |
| Telas de desenvolvimento | `/ui`, `/og`, `/sons` | **Não toca**: o banco de sons precisa de silêncio para ouvir cada som |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Uma instância só | A música é criada **uma vez em `main.ts`** e escuta a troca de rota (`hashchange`), não é montada por tela | Trocar de menu não recomeça a faixa nem tem emenda; as telas não precisam saber dela |
| Quem decide | Função pura `menuMusicWanted(path)`: `true` para as rotas de "Toca" da tabela acima, `false` para as outras | Testável; rota nova fica fora até ser marcada |
| Motor | O motor da spec 013 vira uma classe genérica **`LoopMusic`** (`<audio>` em loop, fade, mudo, segundo plano, autoplay recusado) com `setWanted(boolean)`. A `BattleMusic` passa a usar a `LoopMusic` por dentro, com o mesmo comportamento de hoje | Um código só para as duas músicas; os testes da spec 013 continuam valendo |
| Entrar no jogo | **Fade out de 1 s** ao ir para a partida ou o treino | Sai sem corte seco; termina antes da 00:00, quando entra a de batalha |
| Voltar aos menus | Fade in de 0,6 s, **do início da faixa** (validado) | Volta "nova" depois de uma partida, como nos jogos de Game Boy |
| Entre menus | Continua de onde estava, sem fade | É a mesma "área" do jogo |
| Autoplay | O navegador não deixa tocar antes do primeiro toque ou tecla: no login a música **começa no primeiro toque/tecla** (o motor já espera o gesto, spec 013). Quem já está logado e abre o app no menu também ouve a partir do primeiro toque | Limite do navegador e do WebView do APK; sem botão extra e sem erro no console |
| Mudo | O mesmo **Som: On/Off** (spec 011) silencia efeitos, música de batalha e música do menu | Um controle só, já salvo no `localStorage` |
| Onde fica o botão de som | Hoje o **Som** só aparece no ☰ (praça, partida, treino). Passa a aparecer também (validado): **no menu principal**, como item da lista logo abaixo de "Tela cheia" ("Som: On"/"Som: Off", com dica "Liga ou desliga efeitos e música."), e **no login**, como o `SoundToggle` discreto abaixo do formulário. Os dois tocam ligar/desligar eles mesmos (`data-sfx="off"`, spec 019) | Com música desde o login, o jogador precisa poder desligar antes de entrar na praça. No menu, item da lista entra nas setas ↑/↓ como os outros |
| Segundo plano | Pausa quando a aba ou o app sai de vista e continua ao voltar | Igual à spec 013 |
| Carregamento | Importado pelo Vite (`menu.m4a?url`, com hash no nome) e com `preload="auto"` desde a abertura do app | 1,9 MB; chega antes do primeiro toque na maioria das conexões. A de batalha continua baixando só na partida |
| Volume e prioridade | 25%, abaixo dos sons da interface (spec 019) e dos golpes | Fundo, não pode cobrir os "plins" dos botões |

## Estrutura nova

```
src/audio/
├─ menu.m4a
├─ music.ts        # LoopMusic (genérica), BattleMusic (usa LoopMusic), musicWanted
├─ menuMusic.ts    # menuMusicWanted(path) e bindMenuMusic() (ouve hashchange)
└─ menuMusic.test.ts
```

`src/main.ts` chama `bindMenuMusic()` junto do `bindAudioUnlock()`.

## Testes

- **Vitest (`music.test.ts`)**: os testes da spec 013 passam sem mudança; novos para `LoopMusic.setWanted` (liga com fade in, desliga com fade out, `restartOnPlay` volta ao início).
- **Vitest (`menuMusic.test.ts`)**, com elemento de áudio falso:
  - `menuMusicWanted`: `true` em login, verify, callback, menu, play, lobby, dex e subpáginas; `false` em match, training, `/ui`, `/og`, `/sons` e rota desconhecida;
  - trocar entre dois menus não chama `play()` de novo nem mexe no `currentTime`;
  - ir para `/match` faz fade out e pausa; voltar para `/menu` volta do início com fade in;
  - mudo não toca; reativar no menu volta a tocar;
  - `play()` recusado (login sem gesto) toca no primeiro toque ou tecla.
- **No Chrome** (sonda no `HTMLMediaElement`, porque o Chrome automatizado não deixa ouvir, como na spec 019):
  - login: começa no primeiro toque; entra e segue no menu sem recomeçar;
  - menu → Dex → Jogar → praça: mesma faixa, sem recomeço;
  - praça → partida: fade out; Anoitecendo em silêncio; 00:00 com a música de batalha; resultado → menu: música do menu volta do início;
  - treino: silêncio; sair do treino: volta;
  - Som: Off no ☰ da praça desliga a música do menu; On religa;
  - Som no menu principal (item da lista, setas passam por ele) e no login: desliga e religa a música, com o som de ligar/desligar;
  - aba em segundo plano pausa e volta.

## Fora de escopo

- Controle de volume separado para música e efeitos
- Música própria para o treino, a Dex ou o resultado
- Botão de som nas telas Jogar e Dex (ficam com o do menu principal)
- Transição cruzada (crossfade) entre a música do menu e a de batalha

## Entregáveis

- [ ] Música do menu do login até a praça, sem recomeçar entre menus
- [ ] Para na partida e no treino, volta ao sair
- [ ] Botão de som controlando a música do menu, também no menu principal e no login
- [ ] Pausa em segundo plano

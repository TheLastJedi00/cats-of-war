# Spec 019 — Som nos botões dos menus

Depende das specs 011 (motor de som 8-bit), 015 (menu em uma coluna), 016 (tela cheia), 018 (menu ☰ e Sair da conta).

## Objetivo

1. **Todo botão de todo menu toca um efeito sonoro** ao ser apertado (clique, toque, Enter ou Espaço), no mesmo estilo chip 8-bit de Game Boy dos golpes (spec 011).
2. **Um som por tipo de ação**, como nos menus de Pokémon: confirmar, voltar, ligar/desligar e perigo.
3. **Som de cursor** ao mover a seleção com as setas do teclado (menu principal, Dex, escolha de gato, abas).
4. **Botões novos ganham som sozinhos**: o som fica num ponto só (um ouvinte global), não em cada tela.

## Como está hoje

| Item | Hoje | Problema |
| --- | --- | --- |
| Botões dos menus | Nenhum som ao apertar | A interface parece "muda" perto dos golpes e da música, que já têm som |
| Setas do teclado | Movem o foco no menu (`menu.ts`), Dex (`dex.ts`, `DexList.ts`), escolha de gato (`play.ts`) e abas (`Tabs.ts`), sem som | O jogador não "sente" o cursor andar |
| Motor de som | `playSfx(id)` em `src/audio/sounds.ts`, chip de 4 canais, respeita o mudo (`Som: Off`) | Pronto para receber os sons novos; só falta o catálogo da interface |
| Botões | `Button()` (`src/ui/Button.ts`) na maioria; alguns `h("button")` soltos (cartas da Dex, cartas de gato, `DexList`, abas, banco de sons) | Som por tela seria repetido em ~25 lugares |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Onde mora | Módulo novo `src/ui/uiSound.ts` com `bindUiSounds(doc)`: **um ouvinte de `click` no `document`, na fase de captura**, chamado uma vez em `main.ts` (junto do `bindAudioUnlock`) | Um ponto só; botão novo já nasce com som; captura pega o clique mesmo se a tela trocar ou o handler parar a propagação |
| Qual elemento toca | O mais próximo de `button, [role="button"], a[href]` a partir do alvo do clique. Botão `disabled` não toca | Cobre `Button()`, os `h("button")` soltos e links |
| Qual som | Função pura `uiSoundFor(el): UiSoundId \| null`: lê `data-sfx` do botão; sem `data-sfx`, variante `danger` → perigo; qualquer outro → confirmar. `data-sfx="off"` no botão **ou num ancestral** → sem som | Explícito e testável; não depende do texto do botão |
| `Button()` | Ganha a prop `sfx?: "confirm" \| "back" \| "danger" \| "off"`, que vira `data-sfx` | Cada tela marca só os botões que não são "confirmar". Ligar/desligar não é um valor: esses botões usam `off` e tocam o próprio som (`playToggleSound`) |
| Tipos de som | `ui_cursor`, `ui_confirm`, `ui_back`, `ui_toggle_on`, `ui_toggle_off`, `ui_danger` (tabela abaixo) | Resposta da validação: um som por tipo |
| Cursor | Ouvinte de `keydown` (setas ↑↓←→) no `document`: guarda o foco antes e, depois que os handlers da tela rodam, toca `ui_cursor` **só se o foco mudou para outro botão** que não esteja em `data-sfx="off"` | Resposta da validação. Nas telas de jogo as setas andam com o gato e o foco não muda, então não toca. O foco por `mouseenter` do menu principal (`menu.ts:105`) **não** toca: só as setas |
| Ligar/desligar | `SoundToggle` e o botão de tela cheia (`FullscreenFab` e o item do menu ☰) marcam `data-sfx="off"` e tocam o som eles mesmos: **Som: On** toca `ui_toggle_on` **depois** de tirar o mudo; **Som: Off** toca `ui_toggle_off` **antes** de pôr o mudo, e o motor **poupa essa voz** ao cortar os outros sons (`setMuted(true, voz)`). Tela cheia: `ui_toggle_on` ao entrar, `ui_toggle_off` ao sair | O ouvinte global rodaria antes da troca do mudo: ao ligar o som não tocaria nada |
| Mudo | Os sons da interface passam pelo mesmo `sfx` e **respeitam o mudo** | O botão já diz "Silenciar efeitos sonoros e música" |
| Volume e prioridade | `gain` 0,6 e prioridade nova `P.ui = 4` (acima da sala, abaixo dos golpes); `cooldownMs` 60 por som | Não pode cobrir o jogo nem cortar um golpe; o cooldown evita som dobrado num toque duplo |
| Fechar sem botão | `Overlay` e `GameMenu` tocam `ui_back` quando fecham por **Esc** ou **toque fora** | É a mesma ação do "Cancelar"/"Continuar" |
| Sem som (`data-sfx="off"`) | Botões de golpe e salto (`MoveButtons`), joystick, botões do banco de sons (`/sons`, que já tocam o próprio som) | Já têm som próprio ou não são menu |
| Primeiro toque | O áudio é destravado no `pointerdown` (`bindAudioUnlock`), antes do `click`. Se o WebView do Android demorar a retomar o `AudioContext`, o **primeiro** som pode não sair; os seguintes saem | Limite do navegador; não vale segurar o clique por isso |
| Banco de sons | `/sons` ganha o grupo **Interface (spec 019)** com os 6 sons | Para ouvir e ajustar como os outros |

### Catálogo — sons da interface (8-bit, estilo Game Boy)

Partituras no `RECIPES` de `src/audio/sounds.ts`, no mesmo formato da spec 011. Mais curtos que os golpes porque repetem a cada toque, mas **nada abaixo de 0,1 s**, para o som "contar".

| Som | `SoundId` | Duração | Desenho (8-bit) |
| --- | --- | --- | --- |
| Cursor | `ui_cursor` | ~0,1 s | Um "tic" de pulso 50% agudo (B5) com volume caindo em 2 degraus |
| Confirmar | `ui_confirm` | ~0,2 s | Duas notas subindo rápidas (E6 → B6) em pulso 25%: o "plim" de seleção do Pokémon |
| Voltar | `ui_back` | ~0,25 s | Duas notas descendo (B5 → E5) em pulso 50%, mais baixo que o confirmar |
| Ligar | `ui_toggle_on` | ~0,25 s | Arpejo subindo Dó–Mi–Sol (C5 E5 G5) em pulso 25%, um quadro de eco no pulso 2 |
| Desligar | `ui_toggle_off` | ~0,25 s | O mesmo arpejo descendo (G5 E5 C5), terminando com volume em degraus até 0 |
| Perigo | `ui_danger` | ~0,5 s | Alerta grave: duas batidas "bu-bum" de pulso 50% (E4 → D#4) com o canal de onda dobrando uma oitava abaixo |

### Botões por tela

Tudo que não está na tabela toca **confirmar** (padrão).

| Tela | Voltar (`back`) | Ligar/desligar | Perigo (`danger`) | Sem som |
| --- | --- | --- | --- | --- |
| Menu principal (`menu.ts`) | Cancelar, Entendi | Tela cheia | Sair da conta (botão e confirmação) | — |
| Jogar (`play.ts`) | Cancelar (×2), Voltar | — | — | — |
| Praça/sala (`lobby.ts`, `lobbyRoom.ts`) | Escolher outra partida, Voltar para a sala, Ir para o menu, Cancelar | — | — | — |
| Partida e resultado (`match.ts`, `result.ts`, `matchHud.ts`) | Voltar ao menu, Fechar (hordas) | — | — | Botões de golpe |
| Treino (`training.ts`) | — | — | — | Botões de golpe |
| Menu ☰ (`GameMenu.ts`) | Continuar; ☰ quando fecha | Som, Tela cheia | Sair da partida / noite / treino / sala / lobby | — |
| Dex (`dex.ts`, `dexCats.ts`, `dexMobs.ts`) | Voltar | — | — | — |
| Login e verificação (`login.ts`, `verify.ts`, `callback.ts`) | — | — | Usar outra conta | — |
| Tela cheia (`FullscreenFab`, `FullscreenInvite`) | Recusar | Tela cheia | — | — |
| Banco de sons (`sounds.ts`) | — | — | — | Todos |

O ☰ toca **confirmar** ao abrir e **voltar** ao fechar (o `GameMenu` troca o `data-sfx` conforme o estado).

## Testes

- **Automáticos:**
  - `uiSoundFor`: padrão confirmar; `data-sfx` vence; variante `danger` → perigo; `data-sfx="off"` no botão ou num ancestral → nada; elemento que não é botão → nada; `disabled` → nada;
  - `bindUiSounds` (com `playSfx` falso): clique em botão toca o som certo uma vez; clique no texto dentro do botão também; botão de golpe não toca; seta que move o foco entre botões toca `ui_cursor`; seta sem mudar o foco não toca; `mouseenter` + `focus()` não toca;
  - `SoundToggle`: ligar toca `ui_toggle_on` já sem mudo; desligar toca `ui_toggle_off` antes do mudo; o ouvinte global não toca junto;
  - `Overlay`/`GameMenu`: Esc e toque fora tocam `ui_back`;
  - `sounds.test.ts`: os 6 sons existem, nenhum abaixo de 0,1 s, `ui_danger` ≥ 0,4 s.
- **No Chrome** (desktop e celular deitado 844×390), com o som ligado:
  - menu principal: ↑↓ toca cursor; Jogar/Dex confirmam; Sair da conta toca perigo; Cancelar toca voltar;
  - Jogar: setas nas cartas de gato tocam cursor; Voltar/Cancelar tocam voltar;
  - partida/treino: ☰ abre (confirmar) e fecha (voltar); Som: Off toca desligar e silencia; Som: On toca ligar; botões de golpe não tocam som de menu; setas andam com o gato sem som de cursor;
  - Dex e banco de sons: Dex com som; `/sons` sem som de menu por cima dos sons testados;
  - com Som: Off, nenhum botão toca.

## Fora de escopo

- Som ao passar o mouse por cima (hover).
- Som de "não pode" em botão desabilitado.
- Volume separado para interface, efeitos e música.
- Sons ao digitar nos campos de texto.

## Entregáveis

- [x] Seis sons de interface no catálogo e no banco de sons
- [x] Ouvinte global de clique e de cursor, com `data-sfx` e a prop `sfx` no `Button`
- [x] Todos os botões das telas marcados conforme a tabela "Botões por tela"
- [x] Som e tela cheia tocando ligar/desligar na ordem certa
- [x] Esc e toque fora tocando voltar nos modais e no menu ☰

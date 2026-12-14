# Spec 018 — HUD compacto e Sair da conta

Depende das specs 009 (partida), 011 (som), 014 (celular), 015 (menu em uma coluna) e 016 (botão Tela cheia flutuante).

## Objetivo

1. **HUD compacto:** os botões do topo das telas de jogo viram **um ícone ☰** pequeno no canto, que abre um menu com as opções, como na maioria dos jogos de celular.
2. **Sair sem ambiguidade:** no menu principal, o "Sair" vira **Sair da conta**, em **vermelho**, com **ícone**, separado das outras opções. Nas telas de jogo, sair continua sendo "Sair da partida/noite/treino/sala", agora dentro do menu ☰.

## Como está hoje

| Item | Hoje | Problema |
| --- | --- | --- |
| Topo da partida (`match.ts`) | `.lobby__hud-actions` com **Hordas** (só em tela baixa), **Som: On/Off** e **Sair da partida/noite**, botões com texto | Ocupam uma faixa larga no alto, em cima do jogo, principalmente no celular deitado |
| Topo do treino (`training.ts`) | **Som** e **Sair do treino** | Idem |
| Topo da praça/sala (`lobby.ts`) | **Som** e **Sair do lobby/sala** | Idem |
| Tela cheia nas telas de jogo | `FullscreenFab` (spec 016) flutua logo abaixo dos botões do HUD quando a tela cheia está desligada | Mais um botão por cima do jogo |
| Esc | Treino e praça: **sai direto** para o menu. Partida: nada | Um Esc sem querer derruba o jogador do treino |
| Menu principal (`menu.ts`) | Último item da lista: **Sair** (encerra a sessão), igual aos outros | "Sair" se confunde com sair da partida; uma ação destrutiva fica no mesmo peso de Jogar e Dex |

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Botão ☰ | Nas três telas de jogo (partida, treino, praça/sala), `.lobby__hud-actions` vira **um botão de ícone** (☰ em pixel, 44×44 px, mesma cor dos botões secundários), no canto superior direito. `aria-label="Menu"`, `aria-expanded` | Resposta da validação: um botão só, nada mais no topo |
| Menu ☰ | Componente novo `GameMenu` em `src/ui/` (usa o `Overlay`). Itens, um por linha: **Continuar**, **Hordas** (só na partida), **Som: On/Off**, **Tela cheia / Sair da tela cheia** (só quando `fullscreenOffered()`), e por último, separado, **Sair da partida / Sair da noite / Sair do treino / Sair da sala / Sair do lobby** | Um componente só para as três telas; cada tela passa os itens dela |
| Rótulo de sair no jogo | Mantém os textos de hoje ("Sair da partida", "Sair da noite", "Sair do treino", "Sair da sala", "Sair do lobby"), no estilo secundário, **não** vermelho | Sair do jogo não é destrutivo para a conta; o vermelho fica reservado para "Sair da conta" |
| Hordas | Sai do HUD e vira item do menu ☰ em **todas** as alturas de tela. O item abre o painel de hordas (`setHordesOpen(true)`) e fecha o menu; o painel ganha um botão "Fechar". Em tela alta o painel lateral continua visível como hoje | Resposta da validação (tudo no ☰). Em tela alta não muda nada |
| Som | Item do menu, com o mesmo `SoundToggle` (texto "Som: On/Off"). Trocar o som **não** fecha o menu | Reaproveita o componente; o jogador vê o estado mudar |
| Tela cheia nas telas de jogo | O `FullscreenFab` **não aparece** nas telas com HUD (`body:has(.lobby__hud)`); a tela cheia fica como item do menu ☰. No menu principal e nas outras telas o botão flutuante segue como na spec 016 | Tira mais um botão de cima do jogo. O convite da spec 015 continua oferecendo a tela cheia na abertura |
| Pausa | **Partida solo e treino pausam** enquanto o menu está aberto (cena Phaser em pausa, relógio da noite parado, joystick e golpes ignorados). **Multiplayer e praça não pausam**; na partida multiplayer o menu mostra "A partida continua enquanto o menu está aberto." | Resposta da validação. Não dá para pausar os outros jogadores |
| Relógio solo | O relógio da noite solo (`clock = () => Date.now()` em `match.ts`) passa a descontar o tempo em pausa (função pura `pausableClock` testável) | Sem isso a noite avançaria durante a pausa |
| Fechar o menu | Continuar, Esc, toque fora do painel ou o próprio ☰ fecham e despausam. O `Overlay` hoje só fecha por Esc: o `GameMenu` trata o toque fora (no fundo `.overlay`, não no painel) sem mudar os outros modais | Padrão dos jogos de celular; os outros modais ficam como estão |
| Esc | Nas telas de jogo, Esc **abre/fecha o menu ☰** (no lugar de sair direto). Só sai pelo item de sair | Padrão dos jogos; evita sair sem querer |
| Item sem par | No celular deitado as opções ficam em pares; um item que sobra sozinho (Som, onde não há Tela cheia: iPhone, app instalado, computador) ocupa a linha toda. Tela cheia só entra no menu onde é oferecida | Achado no teste do Chrome: o Som ficava com meia largura |
| Foco da confirmação | O modal de Sair da conta abre com o foco no **Cancelar** | Achado no teste do Chrome: um Enter sem querer encerrava a sessão |
| Tela de resultado | Quando a noite acaba, o botão ☰ some (a tela de resultado já tem a saída) | Evita dois caminhos de saída ao mesmo tempo |
| Menu principal | A lista fica: Jogar, Dex, Instalar app, Tela cheia. **Sair da conta** sai da lista e vai para baixo dela, separado por espaço, como botão **vermelho** (`--color-danger`) com **ícone de porta/seta para fora** em pixel. Continua alcançável pelo teclado (↓ no último item vai até ele; ↑ volta) | Pedido. Ação destrutiva separada e diferente das outras |
| Confirmação | "Sair da conta" pede confirmação num modal: "Sair da conta? Você vai precisar entrar de novo neste aparelho." com **Sair da conta** (vermelho) e **Cancelar** | Evita sair por engano; no celular o botão fica perto dos outros |
| Variante de botão | `Button` ganha a variante `danger` (fundo `--color-danger`, mesmo formato pixel dos outros) | Reaproveitada no modal de confirmação e em telas futuras |
| Ícones | Desenhados em CSS pixel, como o ícone da tela cheia (`.fs-fab__icon`): `.icon--menu` (três barras) e `.icon--logout` (porta com seta) | Mantém o visual pixel sem arquivos de imagem |

## Testes

- **Automáticos:**
  - `pausableClock`: parado não avança; ao retomar continua de onde parou; várias pausas somam;
  - `GameMenu`: abre e fecha (☰, Continuar, Esc); chama `onOpen`/`onClose` (usados para pausar); mostra só os itens passados; item de sair chama a ação;
  - `shouldShowFullscreenFab` (ou a regra de CSS equivalente) não mostra o botão flutuante nas telas com HUD;
  - menu principal: "Sair da conta" fora da lista, com a variante `danger`; confirmar chama `signOut` e vai ao login; cancelar não sai.
- **No Chrome** (desktop e modo celular deitado, 844×390):
  - partida solo, multiplayer, treino e praça: só o ☰ no topo; cada item do menu funciona; Esc abre/fecha;
  - solo e treino: relógio e inimigos parados com o menu aberto; multiplayer: segue rodando e mostra o aviso;
  - Hordas pelo menu em tela baixa, com o botão Fechar;
  - tela cheia pelo menu; o botão flutuante não aparece por cima do jogo;
  - menu principal: Sair da conta vermelho, com ícone, separado; confirmação; teclado chega até ele.

## Fora de escopo

- Configurações novas no menu ☰ (volume separado de música e efeitos, sensibilidade do joystick).
- Pausar o multiplayer ou a praça.
- Mudar o HUD da esquerda (HP, Energia, painel do treino) ou o relógio/placar do centro.

## Entregáveis

- [x] Botão ☰ no lugar dos botões do topo na partida, no treino e na praça/sala
- [x] Menu ☰ com Continuar, Hordas, Som, Tela cheia e Sair (por tela)
- [x] Pausa no solo e no treino; aviso no multiplayer
- [x] Botão flutuante de tela cheia fora das telas de jogo
- [x] "Sair da conta" vermelho, com ícone, separado no menu principal, com confirmação

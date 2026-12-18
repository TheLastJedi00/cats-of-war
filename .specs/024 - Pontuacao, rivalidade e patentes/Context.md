# Spec 024 — Pontuação, rivalidade e patentes

Depende das specs 008 (mapa e bagunça), 009 (partida: uma noite na sala), 022 (amigos e seleção de gatos) e 023 (API Express na Vercel).

> **Foco desta spec:** definir as regras de **pontuação**, a **rivalidade saudável no multiplayer** (Guizo Dourado, Caprichos de Gato e Prêmios Surpresa) e a **nomenclatura/faixas das patentes**, com **Solo e Multiplayer separados**. A persistência em servidor (API serverless na Vercel / Firestore) e a tela de leaderboard global/amigos ficam para a próxima spec.

## Objetivo

1. **Pontuar sempre:** toda noite concluída (4 minutos) rende **Pontos de Patente**, motivando jogar uma partida atrás da outra.
2. **Separar Solo e Multiplayer:** cada modo tem sua própria trilha de patentes e critérios coerentes com o desafio de jogar sozinho vs. em grupo.
3. **Criar rivalidade divertida no Multiplayer** sem se resumir a matar baratas ou quebrar a casa — usando o **Guizo Dourado**, **Caprichos de Gato** equilibrados para as 3 classes e **Prêmios Surpresa** no fim da noite.
4. **Dar identidade felina às patentes:** 7 patentes temáticas, começando em **Filhote de Caixa** e culminando em **Faraó Felino**.

## Decisões para validar

| Item | Proposta | Motivo |
| --- | --- | --- |
| Filas separadas | **Ranking Solo** e **Ranking Multiplayer** independentes | Sobreviver às 105 baratas sozinho é um desafio diferente de jogar em 2 ou 3 |
| Pontuar sempre | Toda noite concluída soma pontos na patente (nunca perde pontos) | Combina com sessões curtas de 4 min estilo arcade/Swamp Attack e incentiva o "só mais uma" |
| Base cooperativa | No Multi, a nota da casa (0★ a 3★) dá a maior fatia de pontos **para todos** | Impede sabotagem: ninguém ganha bem se a casa cair |
| Rivalidade justa | **Guizo Dourado + Caprichos + Prêmios Surpresa** definem o pódio da noite (1º, 2º, 3º) | Permite que Chico, Nezuko ou Neskau vençam a noite sem virar disputa de "roubar kill" |
| Equilíbrio entre classes | Nenhum evento premia pura velocidade de corrida (ex.: laser descartado) | Evita vantagem automática da Neskau (Speedster) sobre Chico e Nezuko |
| Persistência | Fora desta spec (fica para a spec seguinte com API serverless na Vercel) | Primeiro fechamos e testamos a mecânica de jogo e as fórmulas |

---

## Patentes (Solo e Multiplayer)

As mesmas 7 patentes valem tanto para a trilha **Solo** quanto para a trilha **Multiplayer**, porém os pontos e o emblema de cada trilha são independentes (um jogador pode ser *Malhado de Quintal* no Multi e *Gato de Apartamento* no Solo).

| # | Patente | Pontos acumulados | Ideia de ícone (pixel art) |
| --- | --- | --- | --- |
| 1 | **Filhote de Caixa** | 0 | Caixa de papelão |
| 2 | **Gato de Apartamento** | 300 | Almofada / novelo |
| 3 | **Sentinela da Janela** | 800 | Janela com lua |
| 4 | **Malhado de Quintal** | 1.600 | Coleira com plaquinha |
| 5 | **Terror das 3 da Manhã** | 2.800 | Relógio marcando 03:00 |
| 6 | **Soberano do Telhado** | 4.500 | Silhueta de telhado com coroa |
| 7 | **Faraó Felino** | 7.000 | Coroa egípcia / olho de gato dourado |

> Ritmo estimado: uma boa noite (2★–3★) rende entre **120 e 250 pontos**; em 2–3 partidas o jogador já sai de *Filhote de Caixa* e sente a barra avançando a cada rodada.

---

## Pontuação da noite

### 1. Pontuação da Casa (Cooperativa — exibida no HUD)

Mantém o placar coletivo da spec 009, agora com bônus de eficiência e estilo para quebrar o teto fixo de 1.350:

| Evento | Pontos | Observação |
| --- | --- | --- |
| Barata derrotada | **+10** | Base da missão (até 1.050) |
| Chinelada (barata esmagada) | **+25** extras | Recompensa uso do mapa (sapateira) |
| Limpeza rápida de horda | **+2 por segundo** restante | Quando todas as baratas da horda caem antes da hora seguinte |
| Esquiva perfeita (salto) | **+5** | Quando o salto desvia da Investida ("Esquiva!") |
| Noite intacta (0 desmaios no grupo, **noite com 1★ ou mais**) | **+150** | Dá peso real ao HP, à toca e à proteção do Tank; com 0★ não vale, para não premiar quem fica parado (ver `fix.md`) |
| Bônus da Bagunça (risco × recompensa) | **até +300** (`% × 3`) | Quebrar TV e espalhar cacos dificulta a noite e rende pontos no fim |

As **estrelas da noite** continuam ligadas à missão principal (derrotadas de 105):
- **★★★ Casa limpa:** 95 a 105
- **★★ Quase:** 70 a 94
- **★ Infestada:** 40 a 69
- **0★ Perderam a casa:** menos de 40

---

### 2. Rivalidade no Multiplayer (Gato Alfa da Noite)

No multiplayer (2 ou 3 jogadores), além da pontuação coletiva da casa, cada jogador acumula **Pontos de Destaque** durante a noite para disputar o pódio (**1º = Gato Alfa**, 2º e 3º):

#### A. O Guizo Dourado (disputa ao vivo)

Inspirado na coroa de *Super Mario 3D World*, cria rivalidade constante no meio da ação — com regras desenhadas para **não favorecer uma única classe**:

- **Surgimento:** aparece sobre a mesa (ponto central e alto da sala) aos **00:15** da noite.
- **Pontuação:** quem segura o Guizo ganha **+3 Pontos de Destaque por segundo**; terminar a noite (04:00) com ele dá **+40** extras (*Dono do Guizo*).
- **Efeito do tilintar (equilíbrio entre classes):**
  - O Guizo faz barulho: quem segura **não pode ficar Escondido nem Camuflado** e tem o **raio de detecção das baratas aumentado (+40 px)**, atraindo atenção.
  - A velocidade máxima de quem segura é **limitada a 145 px/s** (evita que a Neskau dispare inalcançável pela sala, mas preserva a agilidade para esquivar).
  - *Por que é justo:* **Chico** aguenta segurar sob pressão das baratas; **Nezuko** consegue emboscar quem está com o Guizo; **Neskau** alcança rápido para roubar, mas precisa esquivar bem para não perder o Embalo.
- **Como o Guizo muda de dono:**
  - **Desmaio:** se o portador desmaiar, o Guizo cai no chão e fica livre para quem encostar primeiro.
  - **Tapa de gato (sem dano):** acertar uma Patada ou golpe físico de perto no portador **toma o Guizo** (sem causar dano, apenas um leve empurrão visual).
  - **Chinelada:** acertar o portador com um chinelo da sapateira derruba o Guizo no chão (além do atordoamento normal de 0,5 s).
  - **Proteção curta:** quem acabou de pegar o Guizo tem **4 s de imunidade a roubo** por tapa de gato, evitando ping-pong instantâneo.

#### B. Caprichos de Gato (eventos relâmpago equilibrados)

Ocorrem **2 vezes por noite**, **junto com a 2ª e a 4ª horda** (**01:00** e **03:00**; era 00:45 e 02:15 até o [fix-3](./fix-3.md)), com aviso de 5 s e duração de **20 s**. O vencedor leva **+60 Pontos de Destaque** (em caso de empate, ambos levam +40). Nenhum evento depende exclusivamente de velocidade de corrida ou dano bruto:

| Capricho | Como funciona | Por que é justo para os 3 gatos |
| --- | --- | --- |
| **Guizo Quente** *(só Multi)* | O Guizo Dourado entra em contagem regressiva de 20 s. Quem estiver **segurando o Guizo quando o relógio zerar** vence o Capricho. | Usa o equilíbrio do próprio Guizo (limite de 145 px/s, sem camuflagem e 4 s de proteção ao roubar): vira um jogo de timing nos segundos finais, sem empate possível. |
| **Hora do Chinelo** | A sapateira libera chinelos temporários por 20 s. Vence quem **esmagar mais baratas com chinelada** no período. | Dano e velocidade não decidem; vence quem atrai baratas para frente da sapateira no timing certo. |
| **Gato Arisco** | Durante 20 s fora da toca e de esconderijos, vence quem fizer mais **esquivas perfeitas** no salto (desempate: menos dano sofrido no período). | Premia leitura da investida da barata e timing de salto. |
| **Anjo da Guarda** | Durante 20 s, cada ação de **controle/proteção** soma 1 ponto: atordoar, provocar ou cegar baratas, ou derrubar uma barata que estava perseguindo um aliado. | Chico pontua com Barrigada/Miado Trovão, Nezuko com Tempestade de Pelos/abate rápido e Neskau com Arranque/interceptação. |

> No modo **Solo**, os Caprichos sorteáveis são *Hora do Chinelo*, *Gato Arisco* e *Controle de Horda* (versão solo do *Anjo da Guarda*, sem depender de aliado), com meta fixa (ex.: 2 esquivas ou 2 chineladas em 20 s) valendo bônus direto de Pontos de Patente Solo.

#### C. Prêmios Surpresa (fim da noite, estilo Mario Party)

Antes de fechar o pódio na tela de resultado (multiplayer), o jogo sorteia **2 Prêmios Surpresa** distintos dentre os elegíveis na partida. Cada prêmio concede **+50 Pontos de Destaque** e pode virar o 1º lugar na hora final:

| Prêmio | Critério | Perfil valorizado |
| --- | --- | --- |
| **Muralha da Casa** | Mais dano absorvido (ou baratas provocadas) com menos de 2 desmaios | Tank / linha de frente |
| **Acrobata da Sala** | Mais esquivas perfeitas no salto | Timing / mobilidade |
| **Mestre do Chinelo** | Mais baratas esmagadas com chinelo | Uso do cenário |
| **Intocável** | Menos dano recebido (mínimo de participação ativa) e 0 desmaios | Stealth / posicionamento |
| **Golpe de Mestre** | Mais acertos críticos na noite | Stealth / Speedster |
| **Agente do Caos** | Maior % de bagunça causada na sala | Identidade felina |

> Um prêmio só é sorteado se pelo menos um jogador tiver valor > 0 nele. Em caso de empate no critério, todos os empatados recebem o prêmio.

---

### 3. Conversão para Pontos de Patente (sempre pontua)

#### Fila Multiplayer

Ao final da noite, cada jogador recebe **Pontos de Patente (Multi)** somando:

| Componente | Pontos | Regra |
| --- | --- | --- |
| **Base da Casa** (igual para todos) | 0★ **+25** · 1★ **+60** · 2★ **+100** · 3★ **+150** | Mantém o foco cooperativo |
| **Pódio da Noite** (pelos Pontos de Destaque) | 1º **+50** · 2º **+25** · 3º **+10** | Cria rivalidade sem punir quem ficou em 3º |
| **Bônus de participação limpa** | **+15** | Para quem terminou a noite sem desmaiar, **com 1★ ou mais** (ver `fix.md`) |

*Exemplo:* numa noite 3★, o 1º lugar (Gato Alfa) ganha `150 + 50 + 15 = 215 pts`, o 2º ganha `190 pts` e o 3º ganha `175 pts`. Mesmo numa noite difícil (1★), todos avançam entre `70` e `125 pts`.

#### Fila Solo

No modo Solo não há Guizo Dourado nem pódio entre jogadores. Os **Pontos de Patente (Solo)** vêm de:

| Componente | Pontos | Regra |
| --- | --- | --- |
| **Base da Casa** | 0★ **+20** · 1★ **+55** · 2★ **+95** · 3★ **+145** | Escala com o resultado da noite |
| **Desafios da Noite** (Caprichos solo) | **+25** cada (até 2 por noite) | Metas individuais equilibradas |
| **Estilo & Sobrevivência** | **+20** (0 desmaios, **com 1★ ou mais**) + **+10** por chinelada (máx. +30) | Premia domínio do mapa; com 0★ o "sem desmaios" não vale (ver `fix.md`) |
| **Bagunça** (faixas da spec 008) | Arrumada **+0** · Bagunçada (20%+) **+10** · Zoneada (45%+) **+20** · Destruída (75%+) **+30** | Mantém o risco × recompensa de destruir a sala sozinho |

*Teto por partida Solo:* `145 + 50 + 50 + 30 = 275 pts`.

---

## Sincronização necessária (RTDB, multiplayer)

Como o anfitrião (`host`) já controla `roomMatch/{roomId}` (spec 009), a rivalidade entra no mesmo nó com baixo custo de banda:

- **`bell`:** `{ holder: uid | null, x, y, immuneUntil, heldSec: { [uid]: number } }` — atualizado apenas quando o Guizo muda de dono ou cai.
- **`whim`:** `{ id, kind, target, startsAt, endsAt, scores: { [uid]: number }, winner: uid | null }` — estado do Capricho ativo (2 por noite).
- **`score.byCat[cat]`** (amplia `CatStats`): adiciona `dodges`, `damageTaken`, `taunts`, `crits`, `messPct`, `whimsWon`, `bellSec` para calcular os Prêmios Surpresa de forma determinística no fim da noite.
- **`actions`:** ganha evento `tag` (tapa de gato para roubar o Guizo) validado pelo anfitrião (distância + `immuneUntil`).

## Tela de resultado (fluxo proposto)

1. **Resultado da Casa:** estrelas (`★` a `★★★`), derrotadas `X / 105`, bônus da bagunça e pontuação total da noite.
2. **Revelação dos 2 Prêmios Surpresa** (multiplayer): animação curta revelando quem ganhou cada prêmio (+50 pts de destaque).
3. **Pódio da Noite** (multiplayer): destaque para o **Gato Alfa** (1º) com a linha de cada gato e seus ícones de conquista.
4. **Barra de Patente (Solo ou Multi):** mostra os pontos ganhos na partida enchendo a barra da patente atual (ex.: *Filhote de Caixa* → *Gato de Apartamento*), com celebração ao subir de patente.

## Sugestões de front (do `preview.html`, a validar)

Protótipo visual em `preview.html` nesta pasta (dados fictícios; abrir por um servidor local para carregar as fontes e sprites de `public/assets`).

### HUD da partida (Multiplayer)

- **Painel "Destaque da noite"** no canto superior direito: posição (1º/2º/3º), jogador · gato na cor da classe e Pontos de Destaque ao vivo; ícone do Guizo ao lado de quem o segura. **No celular o painel some**, ficando só o Guizo sobre a cabeça do gato.
- **Guizo sobre a cabeça** de quem segura, balançando (tilintar), com um **anel tracejado** mostrando o raio de detecção aumentado (+40 px) e o texto **"imune X s"** durante os 4 s de proteção.
- **Aviso curto (toast) na parte de baixo** quando o Guizo troca de dono (ex.: "Bia roubou o Guizo de Davi com um tapa de gato!").
- **Faixa do Capricho** abaixo do placar do topo (mesma posição do aviso de horda):
  - Aviso de 5 s junto com o da horda (fix-3: dentro do card "Vem horda!"), com nome e regra resumida.
  - Durante os 20 s: nome, regra em uma linha, placar parcial de cada jogador, barra de tempo e segundos restantes. No *Guizo Quente*, mostra quem está com o Guizo em vez do placar.
- **Textos flutuantes** na cena para os pontos de estilo: "CHINELADA! +25", "ESQUIVA! +5" e "+3/s" sobre quem segura o Guizo.

### Tela de resultado

- Linhas de bônus novas desta spec (chineladas, limpeza rápida, esquivas, noite intacta) marcadas com o selo **NOVO** no primeiro lançamento; bônus zerado aparece apagado (ex.: "Noite intacta (1 desmaio) +0").
- **Prêmios Surpresa como 2 cartas viradas** ("?") que giram uma de cada vez, mostrando ícone, nome do prêmio, critério, vencedor e "+50 DESTAQUE".
- **Pódio em degraus** na cor da classe (1º no centro, mais alto, com coroa e "Gato Alfa"); 3º lugar com o sprite sentado. Abaixo, **tabela de detalhamento** por gato: Guizo (segundos · pontos), Caprichos, Prêmios, total de Destaque e Pontos de Patente ganhos, com a linha do jogador local destacada e os ícones de conquista ao lado do nome.
- Linha de legenda explicando a soma dos Pontos de Patente (Base da Casa + Pódio + Sem desmaio).
- **Barra de patente** com o ícone e o nome da patente atual, "pontos / próxima faixa", ganho em verde ("+215"), etiqueta da fila (**SOLO** ou **MULTIPLAYER**) e a parte antiga da barra em dourado escuro e o ganho em dourado claro. Ao cruzar a faixa, troca o ícone e mostra o quadro **"SUBIU DE PATENTE!"** com o ícone grande da nova patente.
- **Solo:** bloco "Desafios da Noite" com cada desafio sorteado, a meta e o resultado (✓ +25 ou ✗ 1/2), seguido do detalhamento dos Pontos de Patente Solo.
- **Celular deitado:** o resultado fica longo demais para um cartão só; dividir os 4 passos em etapas com botão "Próximo".

### Patentes

- Ícones em pixel art 12×12 seguindo a tabela: caixa de papelão, novelo, janela com lua, coleira com plaquinha, relógio 03:00, telhado com coroa e olho de gato dourado com coroa.
- Grade das 7 patentes com a atual contornada em dourado e as ainda não alcançadas apagadas; trilhas Solo e Multi mostradas lado a lado. Onde essa tela fica (perfil, menu) é decidido na spec de leaderboard.

## Fora de escopo (vai para a spec seguinte)

- Persistência oficial dos pontos de patente e histórico no Firestore / API serverless na Vercel
- Telas de Ranking Global e Ranking entre Amigos (Solo e Multiplayer)
- Temporadas / reset periódico de pontos e medalhas de fim de temporada
- Recompensas cosméticas por patente (skins, acessórios, molduras)
- Modo PvP entre gatos

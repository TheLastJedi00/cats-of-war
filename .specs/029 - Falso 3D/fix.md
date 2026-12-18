# Fix 029 — Iluminação e aberrações gráficas residuais

Ajustes depois do teste da spec 029 no navegador (Treino de dia, Alto, desktop 1450×750): toca, luz do dia, holofote, paredes e porta. Não muda gameplay, hitboxes, rede nem regras. O PR da spec (#35, `release/029-falso-3d`) ainda está aberto: as correções entram em commits nessa branch, um por item.

## Execução (o que mudou em relação ao plano abaixo)

| Item | Como ficou | Por quê |
| --- | --- | --- |
| **Bug novo: altura das luzes** | `HdLighting` fazia `setZ(zNormal · raio · zoom)`, mas o shader do Phaser já escala altura e raio pelo zoom. Com zoom 2, toda luz ficava com o dobro da altura (mais fraca que a conta de `lightAt`) e o holofote com `zNormal` 0,6 ficava acima do próprio raio e **não acendia**. Agora `setZ(zNormal · raio)`: o shader dá a mesma luz de `lightAt`, e o teste de "não estourar" vale para o jogo | Achado ao testar o item 3 no Chrome |
| 2. Luz do dia | Valores finais (medidos no Chrome, abaixo do teto no teste): ambiente `0xd8d2de`, preenchimento 0,06, sol 0,15, janela 0,03, cozinha/corredor 0,08, TV 0,06; contraste do dia 0 | Os valores do plano (ambiente `0xbcb6c8`, sol 0,45) ainda passavam do teto perto da janela e da porta do corredor; baixando só a ambiente, a sala ficava apagada |
| 3. Holofote e noite | Próprio: raio 200, intensidade 0,72, `zNormal` 0,6. Aliado: raio 120, 0,45, 0,6. Ambiente da noite `0x5c64a2`; vinheta `0.9 / 0.32` | Com a altura corrigida, um foco largo e suave sem estourar o centro (teste ≤ 1) |
| 4/5. Paredes | Como planejado: `stack/RoomWalls.ts` (peças `quad3d` na câmera principal) no lugar de `BackWall.ts`. Sem ruído nas listras nem no rodapé | — |
| 6. Porta | Folha em pé com frente, verso (escurecido) e espessura; o transformer ganhou `cull` (peça de costas para a câmera some). **Sem a sombra da folha** | A sombra exigiria regerar a textura a cada quadro da abertura; fica para depois se fizer falta |
| 7. Laterais | 96 px (decidido). Com a perspectiva de DS (`k = 0.3`) e a câmera fixa, a face lateral aparece **estreita** (de ~10 px perto do centro a ~60 px na borda da tela): janela e vão da cozinha aparecem, mas de lado. Não chegou a tapar o gato no teste | É a geometria da câmera aprovada; mais largura pediria mais perspectiva |
| 8. Blur | `hd/FocusBlur.ts` + `hd/focus.ts`: círculo (não elipse) com raio nítido de 38% do menor lado, rampa de 25% e blur máximo de **3 px** (2 px quase não aparecia). Centro no gato do jogador (`hooks.self`), ou no alvo da câmera (Lobby) | — |
| 1. Toca | Como planejado. A entrada redonda não mostrou linhas repetidas | — |

## 1. Linhas empilhadas na frente da toca

**Problema:** no canto da frente da toca, ao lado da entrada, aparece uma pilha de listras horizontais deitada no tampo.

**Causa:** o **poste de sisal** de `house.js` (`toca()`: `hr(ctx, w - 18, h - 40, 12, 40, …)` com uma listra a cada 4 px) é pintado **dentro da área do tampo** do sprite. No 2D ele parecia em pé sobre a borda sul; na 029 o tampo inteiro (`crop(0, 0, w, h)` em `boxesOf("toca")`) vira uma peça deitada em `z = 30`, e o poste deitado vira as listras empilhadas.

**Correção:**

| Parte | Como fica | Arquivos |
| --- | --- | --- |
| Tampo da toca | O recorte do tampo deixa de ter o poste: a região `w - 18, h - 40, 12, 40` é repintada com o carpete (cor dominante do tampo) ao montar o quadro do tampo. `house.js` não muda (o Baixo continua com o poste 2D de hoje) | `src/game/stack/model.ts` (`Box.top` com áreas a cobrir), `src/game/stack/HouseStacks.ts` |
| Poste de sisal | Vira uma **caixa própria** em pé sobre o tampo: `w - 18, h - 6, 12, 6, 30 → 70` (40 px de altura, como no 2D), frente = recorte do poste (`crop(w - 18, h - 40, 12, 40)`), tampo em cor sólida `#d8c08a` | `src/game/stack/model.ts` (`boxesOf("toca")`) |
| Sombra | O poste entra nas pegadas de `stackShadows` sozinho (é mais uma caixa) | — |

**Testes:** `model.test.ts` — a toca tem 2 caixas; o poste fica dentro do `rect`, em `z 30 → 70`; o tampo marca a área do poste para cobrir.

> Conferir no Chrome se a **entrada redonda** (`HC.hole`, na frente) também mostra linhas repetidas com a câmera longe da toca (a toca fica no fundo da sala, onde a perspectiva encolhe mais). Se mostrar, é a amostragem *nearest* do `PerspectiveFilter` em cima de uma frente já esticada: tratar no mesmo commit arredondando a altura projetada da frente para px inteiros da tela.

## 2. Luz estourada no piso branco (dia)

**Problema:** de dia o piso claro perto da janela e no raio de sol vira branco chapado: os ladrilhos claros e escuros ficam iguais e o relevo some.

**Causa:** a soma das luzes passa de 1 e o shader corta em 1 por canal. Só a ambiente de dia (`AMBIENT.day = 0xefe9f2`, ≈ 0,93) já está perto do teto; o preenchimento (0,22), o sol (1,0) e a janela (0,55) somam por cima. Depois a gradação de cor ainda aplica `contrast(0.06)`.

**Correção** (valores iniciais, ajustar no Chrome mantendo a regra do teste):

| Item | Antes | Agora |
| --- | --- | --- |
| `AMBIENT.day` | `0xefe9f2` | `0xbcb6c8` (≈ 0,74) |
| `preenchimento` (dia) | 0,22 | 0,15 |
| `sol` (feixe) | 1,0 | 0,45 |
| `janela` (dia) | 0,55 | 0,35 |
| Cozinha e corredor (dia) | 0,4 | 0,3 |
| Contraste da gradação (dia) | 0,06 | 0 (só a saturação) |

A sala de dia fica um pouco mais baixa no geral; o sol continua visível como faixa quente, mas sem cortar o branco.

**Regra nova (teste):** nenhum ponto do chão de dia passa do teto. `lights.ts` ganha `lightAtRaw()` (mesma conta de `lightAt`, sem o `min(1)`), e `lights.test.ts` varre o chão em grade de 16 px com o sol em vários `sunT`: **todo canal ≤ 0,98**. A noite não muda neste item.

**Arquivos:** `src/game/hd/lights.ts`, `src/game/hd/lights.test.ts`, `src/game/hd/HdLighting.ts` (contraste).

## 3. Holofote estreito e noite escura demais

**Problema:** à noite o foco do próprio gato é um círculo pequeno (raio 112) com borda dura, e o resto da sala fica muito escuro, sobretudo nas bordas da tela.

**Causa:** raio pequeno, `zNormal = 0.25` (luz baixa, queda rápida), ambiente da noite baixo (`0x5a62a0`, ≈ 0,4) e vinheta forte (`strength 0.5`, `radius 0.8`).

**Correção** (valores iniciais):

| Item | Antes | Agora |
| --- | --- | --- |
| Holofote do próprio gato | raio 112, intensidade 0,9, `zNormal` 0,25 | raio **200**, intensidade **0,7**, `zNormal` **0,5** (mais largo, queda suave, sem estourar o centro) |
| Holofote do aliado | raio 64, intensidade 0,5, `zNormal` 0,25 | raio **120**, intensidade **0,4**, `zNormal` **0,5** |
| `AMBIENT.night` | `0x5a62a0` | `0x6e76b4` (≈ 0,47) |
| Vinheta da noite | `radius 0.8`, `strength 0.5` | `radius 0.9`, `strength 0.32` |

O clima de noite (azul, TV e luar como as luzes fortes) continua; o foco do gato passa a ser uma área de leitura confortável, e não um "buraco" de luz.

**Testes:** `lights.test.ts` — o holofote próprio continua maior que o do aliado; a 120 px do gato a luz do holofote ainda é > 0 (antes zerava em 112); no centro do holofote a soma fica ≤ 1 (sem estourar). `actorTint` e o piso de 55% (`ACTOR_FLOOR`) não mudam.

**Arquivos:** `src/game/hd/lights.ts`, `src/game/hd/HdLighting.ts` (vinheta), `src/game/hd/lights.test.ts`.

## 4. Paredes do fundo e laterais dentro da cena (decisão de arquitetura)

Os itens 5, 6 e 7 têm a mesma base: **a parede deixa a câmera de fundo e passa a ser peça `quad3d` na câmera principal**, como as frentes dos móveis. Isso **revê duas decisões da spec 029**: "Parede do fundo numa câmera de fundo sem filtro" e "Paredes laterais e de baixo continuam cortadas" (a de baixo continua cortada).

| Antes | Agora | Por quê |
| --- | --- | --- |
| `BackWall`: câmera própria atrás da principal, faixas de `house:room` posicionadas pelo pé projetado, luz por `setTint` | Faixas de 64 px da face da parede como peças `quad3d` (`x0, 96, 0 → x1, 96, 96`) na câmera principal, com profundidade abaixo do chão e normal virada para o sul | Os filtros da 028 passam a valer para a imagem inteira (item 5); a luz vem do `setLighting` como no resto da sala (sem o `setTint` por faixa); a porta e as laterais viram peças da mesma cena |
| Câmera `fake3d:wall` e `Fake3D.wall` | Removidas | Menos uma câmera e menos uma conta de luz paralela |

**Risco:** a spec trocou as linhas de 1 px da parede pela câmera própria porque cada linha arredondava para um lado (ruído nas listras e na porta). Aqui são **peças inteiras** projetadas pelo `Fake3DTransformer`, como a frente da toca, que sai limpa. Se ainda aparecer linha repetida no rodapé ou no batente, a saída é manter a câmera de fundo e levar cor, tilt-shift e vinheta para **um passo único depois das duas câmeras** (render texture de tela cheia).

## 5. Parede do fundo aparece por cima do sofá, da toca e do que encosta nela

**Problema:** uma faixa clara e translúcida (o rodapé e a parte de baixo da parede) aparece **por cima** do encosto do sofá, do tampo da toca e de tudo que encosta na parede do fundo.

**Causa (medida no Chrome):** a parede está numa câmera desenhada **antes** da principal, e a principal tem fundo transparente. O **tilt-shift da 028** (`Bokeh`, filtro externo da câmera principal) borra também o **alfa** da imagem: na faixa de cima da tela, onde o tilt-shift borra mais, os móveis viram semitransparentes e a parede atrás aparece através deles. Com a câmera da parede escondida, a faixa some; com o tilt-shift desligado (cor e vinheta ligadas), também some.

**Correção:** item 4 (parede na câmera principal). O tilt-shift passa a borrar uma imagem opaca, e os móveis tapam a parede pela ordem de desenho.

**Teste no Chrome:** Alto (tilt-shift ligado), com o sofá, a toca e a sapateira encostados na parede: nenhum traço da parede por cima deles.

## 6. Porta da entrada abre em 2D

**Problema:** fechada, a porta está em pé na parede; abrindo, ela vira uma régua de 7 px vista de cima, girando no chão (`drawDoor` com `a > 0`), destoando da parede em pé.

**Correção:** a folha vira uma **peça `quad3d` em pé que gira na dobradiça**.

| Parte | Como fica |
| --- | --- |
| Folha | Plano vertical da dobradiça `(hx, 96)` até `(hx + w·cos θ, 96 + w·sin θ)`, de `z = 0` a `z = 82`, `θ = a · 90°`. Face: o recorte da porta fechada (`drawDoor(ctx, 0)`, linhas 14–96). O verso, visto quando a folha passa de ~60°, usa o mesmo recorte espelhado e 18% mais escuro (`SIDE_SHADE`) |
| Espessura | Uma tira de 4 px na borda livre, na cor `HC.woodD` |
| Vão | A parede mostra o vão escuro (`#3b3555` e o lado de fora) sempre que `a > 0`, como hoje; a régua vista de cima deixa de ser desenhada nos níveis Alto e Médio |
| Ordem | Profundidade = `96 + w·sin θ` (o pé mais ao sul da folha): o gato na frente da folha fica por cima dela |
| Sombra | Uma pegada fina da folha deslocada pela luz, como as das pilhas (atualizada só quando `a` muda) |
| Baixo | Continua com `drawDoor` de hoje |

Funções puras novas em `src/game/stack/model.ts` (ou `door.ts`): `doorLeaf(a)` → os 4 cantos e a profundidade. **Testes:** `a = 0` fica no plano da parede; `a = 1` fica perpendicular, rente à sapateira, sem atravessar o `rect` dela; a profundidade cresce com `a`.

**Arquivos:** `src/game/HouseMap.ts` (troca da textura plana pela peça no falso 3D), `src/game/stack/` (peça da porta), `scripts/sprites/house.js` só se for preciso expor o recorte da folha.

## 7. Paredes laterais planas

**Problema:** as paredes da esquerda e da direita são só a espessura vista de cima (`sideWall` em `house.js`), enquanto a do fundo está em pé. A da direita tem a janela, que fica deitada no chão.

**Correção:** as duas laterais ganham **face em pé**, com a mesma altura e o mesmo acabamento da parede do fundo.

| Parte | Como fica |
| --- | --- |
| Face | Plano vertical na borda interna (`x = 32` e `x = ROOM_W - 32`), de `y = 96` até a parede de baixo, `z 0 → 96`. Com a perspectiva, a da esquerda mostra a face leste e a da direita a face oeste, como os móveis |
| Arte | Gerada em tempo de carga numa função nova `drawSideWall(ctx, side)` em `house.js`: as listras e o rodapé da parede do fundo, na horizontal da face. **Direita:** a janela (`janela`, tiles 12–20) com batente, vidro, travessa e cortinas, em pé na face. **Esquerda:** o vão da cozinha (tiles 19–25) aberto até o batente de cima, mostrando o piso da cozinha |
| Topo | A espessura de hoje vira o topo da parede (peça deitada em `z = 96`) |
| Ordem | A face é cortada em pedaços de 1 tile (32 px) ao longo de `y`, cada um com profundidade = `y` do fim: gato ou barata ao sul do pedaço fica por cima dele, ao norte fica atrás |
| Luz | Normal virada para dentro (leste na esquerda, oeste na direita). A luz da janela de dia e o luar continuam saindo do mesmo ponto; o raio de sol continua no chão |
| Parede de baixo | **Continua cortada** (em pé, esconderia o jogo) |
| Baixo | Visual de hoje (`sideWall` plana) |

**Altura (decidido):** implementar com **96 px** e testar no Chrome com o gato colado nas duas laterais, nos cantos de cima da tela. Se a face tapar o gato ou as baratas, baixar para **48 px** (subindo até 96 só no encontro com a parede do fundo) e testar de novo. Registrar no PR qual altura ficou.

**Testes:** pedaços da face cobrindo de `y = 96` à parede de baixo sem buraco; janela e vão da cozinha nas posições de `house.json`; normais certas por lado.

**Arquivos:** `scripts/sprites/house.js` (`drawSideWall`), `src/game/stack/` (peças das paredes, substituindo `BackWall.ts`), `src/game/stack/Fake3D.ts`, `src/game/HouseMap.ts` (corte da textura do chão nas laterais), `.specs/029 - Falso 3D/context.md` (atualizar as duas decisões revistas).

## 8. Blur em cima do gato em vez de em volta dele

**Problema:** o desfoque do Alto (tilt-shift da 028) cai em cima do gato do jogador. A ideia era o contrário: o gato e a área em volta nítidos, e o blur só a uma distância aceitável, como uma **vinheta de blur**.

**Causa:** o tilt-shift (`addTiltShift(0.22, 1, 0.2, 1, 1, 0.5)` em `HdLighting.applyPost`) é uma **faixa horizontal fixa da tela**. Ele não sabe onde o gato está. Com a folga acima da câmera principal (spec 029), a faixa ainda é calculada sobre o framebuffer maior, e não sobre a área visível. Confirmar no Chrome qual das duas pesa mais. A correção abaixo resolve as duas.

**Correção:** trocar o tilt-shift por um **blur radial em volta do gato** (`FocusBlur`), filtro próprio (controlador, *render node* e shader), no mesmo molde do `PerspectiveFilter`.

| Parte | Como fica |
| --- | --- |
| Centro | Posição na tela do gato do jogador, **depois da perspectiva** (`toScreen` do pé, subido até o meio do corpo). No Lobby, o próprio gato. Sem gato (desmaiado ou espectador), o centro da área visível |
| Área nítida | Círculo com raio de **38% do menor lado da tela**. Nada dentro dele é borrado |
| Transição | Rampa suave (*smoothstep*) de mais **25%** do menor lado, até o blur máximo |
| Blur máximo | **2 px** de tela nas bordas e nos cantos (sutil: dá profundidade sem esconder barata chegando). Formato elíptico, seguindo a proporção da tela, como a vinheta |
| Ordem dos filtros | Perspectiva → cor → **FocusBlur** → vinheta. O filtro lê uma imagem opaca (item 4) e grava alfa 1 |
| Nível | Só no **Alto** (a flag `tilt` de `features()` passa a ligar o `FocusBlur`). Médio e Baixo sem blur, como hoje |
| Movimento | O centro acompanha o gato a cada quadro, sem atraso (o gato fica sempre no foco, mesmo correndo ou saltando) |

Funções puras em `src/game/hd/focusBlur.ts`: `focusAmount(dist, minSide)` → 0 a 1. **Testes:** 0 dentro do raio nítido; 1 a partir do fim da rampa; cresce sem saltos; o gato no canto da sala (câmera presa no limite, fora do centro da tela) continua com blur 0.

**Arquivos:** `src/game/hd/FocusBlur.ts` (filtro), `src/game/hd/focusBlur.ts` e `.test.ts`, `src/game/hd/HdLighting.ts` (troca do `addTiltShift` e posição do gato por quadro), `src/game/hd/quality.ts` (comentário da flag).

## 9. Verificação

- `npm test` e `npm run build` sem erros.
- No Chrome (`localhost:4200`): Treino de dia (piso perto da janela e no raio de sol, Alto e Médio) e Partida à noite (holofote parado e andando, com aliado se der).
- Toca vista de perto e de longe: poste em pé, sem listras no tampo, entrada limpa.
- Parede do fundo atrás do sofá, da toca e da sapateira no Alto (tilt-shift ligado).
- Porta abrindo e fechando (Treino: botão "Porta"): a folha gira em pé, com gato na frente e atrás dela.
- Laterais: janela em pé na direita, vão da cozinha na esquerda, gato andando colado nas duas (96 px; se tapar, 48 px e testar de novo).
- Blur no Alto: gato sempre nítido, parado, correndo, saltando e encostado nos cantos da sala; blur só nas bordas.
- O Baixo continua igual ao de antes (poste 2D, porta e laterais planas, sem luz).

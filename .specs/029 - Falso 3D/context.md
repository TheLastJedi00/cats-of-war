# Spec 029 — Falso 3D

Depende das specs 008 (mapa e sala), 014 (mobile/joystick) e 028 (visual HD-2D). Não altera gameplay, rede nem regras.

> **Foco desta spec:** dar à sala um **falso 3D no estilo Nintendo DS**, mantendo a pixel art. Os móveis viram **pilhas de fatias de 1 px** (*sprite stacking*) recortadas da arte atual, e a cena ganha **perspectiva de DS**: o fundo da sala encolhe e as laterais dos móveis aparecem. A câmera continua **fixa em 0°**. Gatos, baratas, planta e itens continuam sprites 2D em pé. Tudo no **Phaser 4.3**, sem engine 3D e sem asset novo.

## Objetivo

1. **Volume sem 3D:** sofá, mesa, cadeiras, sapateira, toca, rack e TV viram pilhas de fatias. Com a perspectiva, quem está à esquerda do centro mostra a lateral direita e vice-versa, e as quinas sobem retas.
2. **Mesma arte:** as fatias são recortadas, em tempo de carga, do tampo e da frente que `scripts/sprites/house.js` já desenha. Sem perspectiva, o resultado é praticamente o visual de hoje (≈99% dos pixels iguais no preview).
3. **Cara de DS:** a perspectiva amostra *nearest*: o fundo serrilha como no DS em vez de borrar, e **nenhum pixel é ampliado**.
4. **Nada muda no jogo:** coordenadas, hitboxes, `house.json`, `MatchSim`, rede e `database.rules.json` continuam iguais. A perspectiva existe só na tela.

## Visual aprovado

**Câmera fixa em 0° + perspectiva "DS" (`k = 0.3`)**, com sprites em pé e verticais retas (preview, padrão ao abrir).

**Implementação: plano B** (filtro de perspectiva na tela, seção 3). A cena continua sendo desenhada e **iluminada exatamente como na spec 028**, sem perspectiva; a perspectiva vem depois, por cima da imagem pronta. Assim a iluminação da 028 não precisa ser refeita (seção 4).

## Ajustes na execução

Decisões tomadas ao implementar, mantendo o visual aprovado:

| Item | Como ficou | Por quê |
| --- | --- | --- |
| Peças dos móveis | Em vez de uma fatia (ou três tiras) por px de altura, cada caixa vira **tampo, frente e duas laterais**, cortados nas alturas em que alguma caixa da pilha começa ou termina, e desenhados faixa a faixa de baixo para cima (`stack/HouseStacks.ts`). Os 4 cantos de cada peça são projetados pelo *render node* `Fake3DTransformer` (modo `quad3d`) | Mesma imagem das fatias (a frente é o recorte da arte; as laterais, a cor dominante de cada altura), com ~210 imagens na sala em vez de ~2000 e sem o custo da luz por pixel em fatias sobrepostas |
| Médio | Mesmo volume do Alto (sem fatias de 2 px); o Médio continua sem bloom, poeira e tilt-shift da 028 | Com peças inteiras, fatias de 2 px não economizam nada |
| Moldura da câmera | Viewport com folga **acima e dos lados** (para fora do canvas), `followOffset` e limites ajustados (`stack/Fake3DCamera.ts`) | O topo da tela lê linhas da cena acima da área visível |
| Filtros da 028 | Cor, tilt-shift e vinheta (filtros externos) **sem mudança**: já trabalham sobre a área visível | Medido no jogo |
| Luzes da 028 | Posição das luzes do Phaser somada à folga da câmera (`Fake3D.lightOffset`) | O shader de luz usa a matriz da câmera com a posição da viewport, mas o pixel vem do framebuffer dela, que começa em (0, 0) |
| Direção das sombras | A de `shadowDir` da 028 (dia `(-0.75, -0.2)`; noite para longe da TV), uma sombra por pilha | Móveis e personagens com sombra na mesma direção; a pilha que tomba leva a sombra junto |
| `screenToWorld` | Pronta e testada, mas sem uso hoje | O jogo não lê ponto do mundo pelo ponteiro (o joystick de toque é DOM) |
| Parede do fundo | Faixas de 64 px de `house:room` e a parte de cima da porta numa câmera própria, com `setTint` por borda de faixa | Com a câmera fixa, o pé da parede é uma linha só: basta escalar pelo `s` dele |
| Paredes e porta (revisto no [fix](./fix.md)) | Parede do fundo, laterais (com janela e vão da cozinha) e folha da porta viram peças `quad3d` da **câmera principal** (`stack/RoomWalls.ts`, `stack/DoorLeaf.ts`); a câmera de fundo saiu | Na câmera de fundo, o tilt-shift borrava o alfa dos móveis e a parede aparecia por cima deles |

## Decisões definidas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Técnica | **Sprite stacking**: cada móvel é um conjunto de caixas; cada caixa vira uma fatia por px de altura e um tampo | Volume só com `Image` do Phaser, sem malha 3D |
| Origem das fatias | **Recortadas do sprite atual**: tampo = região do tampo; fatia `k` = linha da frente na altura `k` na borda sul, cor dominante dessa linha no resto, laterais 18% mais escuras e cantos com a cor da borda (`HC.out`) | Sem asset novo e sem mexer em `house.js`. Mudou a arte de um móvel, mudam as fatias |
| Modelo dos móveis | Caixas `{ x, y, w, h, z0, z1 }` por móvel em `src/game/stack/model.ts` (seção 2) | A geometria fica num lugar só e é testável sem Phaser |
| Câmera | **Fixa em 0°**, como hoje (`startFollow`, zoom inteiro de 2 a 4, `setBounds`) | Visual aprovado. Sem rotação, a ordenação, o controle e o toque de hoje continuam valendo |
| Perspectiva | **Filtro de câmera** `PerspectiveFilter` (plano B, seção 3). Na linha `y` da tela, `y' = y - altura` (0 na **base**), `s = 1 + y'/F`, `F = altura / k`, **`k = 0.3`**. A linha lê a cena em `piv + y'/s` e escala na horizontal por `s`, em volta do centro da tela | A escala é **1 na base** e só o fundo encolhe (até `1 - k` no topo). Com o centro da tela em escala 1, a base era ampliada e a imagem parecia olho de peixe |
| Altura sob perspectiva | Cada fatia é posta na cena já compensada: sobe até a linha que o filtro vai mostrar `z · s(chão)` acima do pé e recebe `scaleX = s(chão) / s(altura)` em volta do centro da tela | Depois do filtro, as verticais ficam retas e a altura encolhe com a distância. Sem isso, as quinas abriam em leque |
| O que continua 2D | Gatos, baratas, filhotes, planta (folhagem), itens (copos, controles, chinelos), arranhadores, efeitos e nomes: **pré-distorcidos** na cena (quad com os 4 cantos calculados pela inversa do filtro) para saírem **em pé e no tamanho original** | A arte dos personagens fica intacta e legível; distorcidos junto com a tela, eles entortavam |
| Parede do fundo | A face pintada (linhas 0–95 de `house:room`, com a porta) fica **em pé**, em **colunas de 2 px** da textura `house:wall`, numa **câmera de fundo sem filtro** (a principal tem fundo transparente): cada coluna fica no pé da parede projetado e sobe `96 · s` | Desenhada em linhas de 1 px, cada linha arredondava para uma posição diferente e as listras e a porta viravam ruído |
| Paredes laterais e de baixo | Continuam **cortadas** (só a espessura no chão, como hoje). **Revisto no [fix](./fix.md):** as laterais ficam em pé (96 px); a de baixo continua cortada | Parede alta na frente esconderia o jogo |
| Ordenação | **A de hoje**: `setDepth(footBottom)` dos móveis, pé dos gatos, `pot` da planta, `footBottom(rack) + 2` da TV. Fatias de uma pilha: `depth + k·1e-4` | Câmera fixa: nada muda |
| Toque e mira | `screenToWorld(sx, sy)` desfaz o filtro (função pura); usada onde hoje se usa `getWorldPoint` | O Phaser não sabe do filtro |
| Teclado e joystick | **Sem mudança** | Câmera fixa: o cima da tela continua sendo o norte da sala |
| Pixel art | `pixelArt: true` mantido; amostragem *nearest* | Serrilhado de DS no fundo, em vez de borrão |
| Sombras | Ver seção 4.3 | — |
| Iluminação (spec 028) | **Continua igual**, calculada na cena antes da perspectiva. Os ajustes estão na seção 4 | Plano B: a luz não sabe que a perspectiva existe |
| Fatias do meio como tiras | Uma fatia que não é tampo vira **três tiras**: a borda sul (`w × 1`) e as duas laterais (`1 × h`). Só os tampos são imagens cheias | O miolo de uma fatia nunca aparece (fica embaixo da de cima). Com fatias cheias, cada pixel do sofá passaria ~30 vezes pela luz por pixel da 028; com tiras, o custo volta a ficar perto do da 028 |
| Estados quebrados | Cadeira tombada, TV caída e jarro quebrado continuam **sprites planos no chão** (projetados junto com o chão) | Fica para uma spec própria se fizer falta |
| Porta | Abrir ou fechar a porta redesenha a textura `house:wall` | A porta anima pouco; não vale pilha própria |
| Nível de gráficos (spec 028) | **Alto**: fatias de 1 px + perspectiva. **Médio**: fatias de **2 px** (pares colados, metade das imagens) + perspectiva. **Baixo**: visual atual (sem fatias, sem perspectiva). Mesma chave `cats-of-war:graphics` | Um seletor só para as duas specs |
| Download | **Nenhum asset novo**: fatias e sombras geradas em tempo de carga | Bundle igual; importante para o wrapper Android (spec 004) |

---

## 1. Pipeline de renderização

| Etapa | O que faz | Nível |
| --- | --- | --- |
| Câmera de fundo (sem filtro) | Colunas da parede do fundo, já projetadas e com a luz da parede (seção 4.4) | Médio+ |
| Câmera principal (fundo transparente) | Como na 028: chão com relevo → sombras (seção 4.3) → pilhas → sprites 2D, tudo com `setLighting(true)`, ordenado por `setDepth(footBottom)` | todos |
| Pilhas | Para cada móvel e cada altura `k` de 0 a `zMax`: primeiro os tampos das caixas com `z1 = k`, depois as tiras das caixas com `z0 ≤ k < z1`, já compensadas (decisão "Altura sob perspectiva") | Médio+ |
| Sprites 2D | Pré-distorcidos; olhos, piso de luz e holofote como na 028 | todos |
| Filtros da câmera principal | **Perspectiva** → cor e glow → tilt-shift → vinheta (a ordem da 028, com a perspectiva na frente) | Perspectiva: Médio+ |

Medido no preview, com toda a iluminação da 028 ligada: **640 fatias** na sala (mais ~512 colunas da parede), ~100 fps em Canvas 2D no desktop. No Phaser as fatias e tiras ficam num atlas só (`house:stack`).

## 2. Modelo dos móveis (`src/game/stack/model.ts`)

Px locais do móvel (origem no canto do `rect`). `Z` = altura do sprite (`-spr.oy`). "Recorte" = região do canvas de `furnitureSprite`.

| Móvel | Caixas (`x, y, w, h, z0 → z1`) | Tampo / frente |
| --- | --- | --- |
| Sapateira, toca, rack | Um bloco `0, 0, w, h, 0 → Z` | Recortes do `block()` de `house.js` |
| Mesa | 4 pernas `8×8` (`0 → 23`) nos cantos + tampo `0, 0, w, h, 23 → 30` | Pernas: frente recortada da perna sul; tampo: recorte |
| Cadeira | Assento `4, 4, w-8, h-8, 0 → 16` + encosto (2 postes `6×4`, `16 → 40`; travessa de cima `33 → 40`; do meio `24 → 28`) no lado `n` ou `s` | Recortes; tampo dos postes e da travessa em cor sólida (`HC.woodD`, `HC.wood`) |
| Sofá | Encosto `0, 0, w, 48, 0 → 30`; assento `0, 48, w, 144, 0 → 16`; braços `30 × 150` (`0 → 22`) | Recortes do `block()` |
| TV | `0, 0, 480, 38, 16 → 70` na posição `RACK.tv`, ordenada em `footBottom(rack) + 2` | Recortes do canvas da TV |
| Planta | — (sprite 2D) | Sprite atual |

```ts
export interface Box { x: number; y: number; w: number; h: number; z0: number; z1: number }
/** Caixas de um móvel (puro, sem Phaser). */
export function boxesOf(f: Furniture, back?: "n" | "s" | null): Box[] | null;
/** Cor dominante, sombreada e cantos de cada fatia a partir dos pixels da frente (puro, testável). */
export function sliceSpec(front: Uint8ClampedArray, w: number, rows: number): { side: number; edge: number }[];
```

## 3. Projeção (`src/game/stack/perspective.ts`)

Funções puras, testadas no Vitest. `cam` = alvo da câmera, zoom e tamanho da tela; `(x, y)` no mundo, `z` em px de altura.

```ts
export interface PerspCam { x: number; y: number; zoom: number; w: number; h: number; k: number }
export function sAt(cam: PerspCam, screenY: number): number;                        // escala na linha da tela
export function project(cam: PerspCam, x: number, y: number, z: number): { x: number; y: number; s: number };
export function screenToWorld(cam: PerspCam, sx: number, sy: number): { x: number; y: number }; // inversa no chão (z = 0)
```

Casos de teste mínimos: `k = 0` é a identidade da câmera de hoje; a base da tela tem `s = 1`; o topo tem `s = 1 - k`; `screenToWorld(project(p))` devolve `p`; um ponto subido fica na mesma coluna do pé.

Funções que o filtro e o posicionamento usam (mesmas contas, também puras):

```ts
export function sceneRow(cam: PerspCam, screenY: number): number;                 // linha da cena que a linha da tela lê
export function screenOf(cam: PerspCam, sceneY: number): { y: number; s: number }; // inversa: posiciona fatias e sprites
export function liftOnScene(cam: PerspCam, x: number, y: number, z: number): { x: number; y: number; scaleX: number }; // fatia compensada
```

**Como aplicar no Phaser: plano B (decidido).**

- A câmera principal desenha a cena **sem perspectiva**, com a iluminação da 028 intacta. Fatias e sprites 2D já vêm compensados (`liftOnScene`, `screenOf`), e as posições são refeitas quando a câmera anda.
- O `PerspectiveFilter` é o primeiro filtro da câmera principal: cada linha da tela lê a linha `sceneRow` da cena e escala na horizontal por `s`, com amostragem *nearest*.
- Os sprites 2D são quads com os 4 cantos calculados pela inversa do filtro (trapézio): depois do filtro, saem em pé e sem escala.
- A parede vai numa câmera de fundo sem filtro, atrás da principal.
- O plano A (projeção por vértice, sem filtro) foi descartado: exigiria reposicionar as 12 luzes, a poeira e o brilho da TV a cada quadro e refazer parte da 028.

## 4. Integração com a spec 028

Com o plano B, a luz é calculada na cena antes da perspectiva. O que muda é só o que a 029 cria ou move.

| Parte da 028 | Na 029 |
| --- | --- |
| Luz ambiente, as 12 luzes, cores de dia e noite, holofote, flash de golpe, piso de luz | **Sem mudança.** Coordenadas do mundo, como hoje |
| Olhos emissivos e halo | **Sem mudança**; os olhos seguem o sprite pré-distorcido |
| Cor, glow, tilt-shift, vinheta | **Sem mudança**; ficam depois do `PerspectiveFilter` |
| Janela e raio de sol no chão | **Sem mudança**; fazem parte do chão e ganham a perspectiva com ele |
| Poeira (até 60) | **Sem mudança** de lógica; a altura `z` de cada partícula usa `liftOnScene` para subir na mesma coluna |

### 4.1 Relevo (normal map)

- **Tampos:** recorte do normal map que a 028 já gera para o sprite do móvel (mesma região do tampo).
- **Tiras:** normal plana virada para fora: borda sul `(0, 1, 0)`, lateral oeste `(-1, 0, 0)`, leste `(1, 0, 0)`. A luz da janela (leste) clareia a lateral leste de dia; à noite, a TV clareia as bordas sul de quem está ao norte dela. No preview: fator `0.85 + 0.35 · (n · dirLuz)`, entre `0.6` e `1.2`.

### 4.2 Custo da luz por pixel

As tiras (decisão "Fatias do meio como tiras") deixam a área iluminada perto da de hoje. A queda automática da 028 (abaixo de 45 fps por 5 s) continua valendo; o Médio corta as tiras pela metade (fatias de 2 px).

### 4.3 Sombras

- As **silhuetas cisalhadas da 028 deixam de valer para os móveis** e passam a sair das fatias: para cada caixa e cada `k`, a pegada deslocada `k · dirLuz`, numa textura do tamanho da sala gerada **uma vez**.
- **Duas texturas:** `house:stack-shadow-dia` (luz da janela, `dirLuz = (-0.55, 0.22)`) e `house:stack-shadow-noite` (para longe da TV, `0.85 · direção`, só até 700 px; o rack e a TV não projetam).
- **Desfoque de 1,5 px** aplicado ao gerar (no lugar do `addBlur` da 028, que era por quadro). Alfa `0.28` de dia e `0.35` à noite (os da 028).
- Gatos, baratas e arranhadores continuam com a sombra de contato e o `Layer` de silhuetas da 028.

### 4.4 Parede do fundo

A parede fica na câmera de fundo, fora da cena iluminada. Ela recebe a mesma luz por `setTint` em cada coluna: ambiente + luzes pontuais medidas no pé da parede, a cada 8 px. Assim ela escurece à noite e clareia perto da janela, sem `setLighting`.

### 4.5 Brilho da TV

A tela da TV fica virada para o sofá, longe da câmera: **só a borda de cima, do lado da tela, brilha** (o `tvGlow` de 2 px de hoje), posta no topo da pilha (`z = 70`, borda norte) pela mesma conta das fatias. A traseira e a frente da pilha não brilham; a luz da TV no chão continua sendo o cone da 028.

## 5. Riscos a validar primeiro (tarefa de *spike*)

1. **Filtro próprio no Phaser 4.3:** registrar o `PerspectiveFilter` como filtro de câmera com shader próprio, antes dos filtros da 028. Se a API não permitir, desenhar a câmera numa `RenderTexture` e exibi-la com um `Shader` de tela cheia (mesmo resultado).
2. **Sprites pré-distorcidos (quad com 4 cantos):** confirmar como trocar os vértices de um sprite no Phaser 4 (*render node* próprio). Se não der, usar `scaleX = 1/s` e `scaleY = 1/s²` no pé, sem corrigir a inclinação (até ~8 px no canto da tela).
3. **Desempenho no celular (Médio):** meta de 45 fps num Android de entrada; senão, a queda automática da 028 desce para Baixo.

## 6. Fora do escopo

- Girar a câmera (balanço, rotação livre, abertura da noite). Foram testados no preview e ficaram de fora do visual aprovado.
- Câmera 3D de verdade, malhas, troca de engine ou modelos novos.
- Volume para planta, itens, estados quebrados e personagens.
- Mudar mapa, hitboxes, regras ou rede.

## Preview

[`preview.html`](./preview.html), gerado por `build-preview.mjs` com a arte real (`scripts/sprites/house.js`, sprites da spec 001 e `mobs.js`). Mostra a **arena de treino** em falso 3D e abre no visual aprovado (câmera fixa 0°, perspectiva DS). Tem a **iluminação completa da 028** (dia e noite, TV, camadas ligáveis), os níveis de gráficos, a comparação com **Sem falso 3D** (a 028 de hoje), um **Raio-X** que separa as fatias e, só para comparação, os modos de câmera que ficaram fora do escopo. É uma aproximação em Canvas 2D do plano B (as fatias são cheias, não tiras).

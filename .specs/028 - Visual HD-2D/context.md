# Spec 028 — Visual HD-2D

Depende das specs 008 (mapa e sala), 009 (partida à noite), 021 (menu de opções) e 027 (5 gatos). Não altera gameplay, rede nem regras.

> **Foco desta spec:** dar ao cenário do *Cats of War* uma aparência **HD-2D**: a pixel art da sala e dos personagens fica como está, e por cima entram **iluminação dinâmica, relevo por normal map, sombras projetadas, bloom, tilt-shift, vinheta e gradação de cor**. Tudo usa o **Phaser 4.3** que já está no projeto, sem trocar de engine e sem asset novo para baixar.

## Objetivo

1. **Profundidade sem 3D:** a sala de cima em 3/4 (spec 008) ganha volume com luz por pixel (normal map) e sombras projetadas no chão, sem mudar a perspectiva nem a ordenação por pé (`setDepth(footBottom)`).
2. **Luz como linguagem de jogo:** cada luz nasce de uma área que **já tem regra** em `house.json`: o raio de sol (cura), o cone da TV, a luz do corredor e a porta da cozinha. O jogador passa a **ver** essas áreas, não só o polígono chapado de hoje.
3. **Noite de verdade na partida:** o véu azul fixo (`0x0b1030` a `0.32` em `HouseMap`) é trocado por luz ambiente escura, TV e corredor iluminando e olhos dos gatos brilhando, sem perder a leitura de gatos e baratas.
4. **Escalável e barato:** um **nível de gráficos** (`Alto` / `Médio` / `Baixo`) no menu de opções. `Baixo` mantém o visual atual (celular fraco, renderer Canvas).

## Decisões definidas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Estilo | **HD-2D**: pixel art mantida + luz e pós-processamento modernos | Combina com os sprites 32×32 atuais. Arte pintada em HD exigiria redesenhar sala, móveis, 5 gatos e baratas |
| Engine | Continua **Phaser 4.3** (WebGL) | Já traz `LightsManager` (luz pontual e em cone), `setLighting`, `selfShadow`, normal maps e filtros de câmera (`addTiltShift`, `addVignette`, `addGlow`, `addColorMatrix`, `addBlur`) |
| Gameplay | **Nada muda**: coordenadas, hitboxes, `house.json`, `MatchSim`, rede e `database.rules.json` intactos | Mudança só de renderização; o host-authoritative (spec 009) não sabe do visual |
| Câmera | Zoom **inteiro de 2 a 4** e `pixelArt: true` mantidos | A luz é calculada por fragmento, então fica suave mesmo com textura *nearest* |
| Normal maps | **Gerados por código ao carregar**, a partir de cada textura (altura = alfa borrado + luminância → Sobel). Uma função pura em `src/game/hd/normals.ts` | Sem asset novo e sem mexer nos geradores de arte (`house.js`, sprites da spec 001, `mobs.js`). Funciona para qualquer gato ou móvel futuro |
| Fontes de luz | Derivadas dos dados: **sol** = `sunPoly()` do evento `sol`; **TV** = `rack.mechanic.cone` (luz em cone, só ligada); **corredor** = vão `corredor`; **cozinha** = vão `cozinha`; **janela** = vão `janela` | O que brilha é exatamente a área que tem regra: luz é informação, não enfeite |
| Limite de luzes | No máximo **12 luzes** visíveis por câmera (`render.maxLights: MAX_LIGHTS`) | 7 fixas da sala (preenchimento, 2 do sol/luar, janela, TV, corredor, cozinha) + até 3 holofotes à noite + flashes de golpe no que sobrar; o flash mais antigo cede a vez |
| Sombras projetadas | Silhueta de cada móvel, arranhador, gato e barata, **cisalhada para longe da luz principal** (dia: janela → esquerda; noite: TV → para cima), num `Layer` próprio abaixo dos objetos, com `addBlur` | Leitura clara de altura. A sombra de contato (elipse) continua |
| Dia × noite | Treino e Lobby = **dia** (ambiente `#efe9f2`). Partida = **noite** (ambiente `#5a62a0` + TV, corredor e luar) | Segue a regra atual (`night` em `HouseMapOptions`) |
| Legibilidade à noite | **Piso de luz** nos personagens: gatos e baratas nunca ficam abaixo de 55% de luminância (contorno de luz fria) | O escuro não pode esconder barata do jogador; *Escondido* continua sendo só a regra da spec 008 |
| Holofote à noite | Foco de luz de **borda curta** preso ao pé do **próprio gato** (raio `112`, `#ffe8c8`, intensidade `0.9`, luz baixa `zNormal 0.25`, "respira" ±3%) e foco menor nos **aliados** (raio `64`, tom da classe, `0.5`). Fica **fora do bloom**. Cada cliente desenha o seu; **some quando o gato está Escondido** | Destaca o jogador no escuro e mantém o time localizável, sem revelar quem se escondeu |
| Olhos à noite | Pixels de olho (`pal.e`) dos gatos viram **emissivos na cor de cada gato** (sem luz por cima) e, no Alto, ganham halo borrado da mesma cor. Escondido (spec 008) **desliga** o brilho | Charme de gato no escuro sem entregar quem está escondido |
| Golpes | Golpe que acerta gera **luz pontual de 120 ms** na cor da classe (`#4a90e2`, `#9b6bdf`, `#f5a623`, `#e86f2c`, `#34c78a`) | Impacto visível sem efeito novo de gameplay |
| Partículas | **Poeira** flutuando no raio de sol (dia) e no cone da TV (noite), no máximo **60** | Mostra o volume da luz; barato |
| Tilt-shift | `addTiltShift` na câmera, foco na faixa central (topo e base levemente desfocados) | Assinatura visual do HD-2D (efeito miniatura) |
| Gradação de cor | `addColorMatrix`: dia quente (`saturate 1.15`, `contrast 1.06`), noite fria (`saturate 1.1`, `contrast 1.1`) + vinheta | Unifica a paleta da sala com a luz |
| Nível de gráficos | **Alto**: tudo. **Médio**: luz + relevo + sombras, sem tilt-shift, bloom e partículas. **Baixo**: visual atual (sem luz). Fica em `localStorage` (`cats-of-war:graphics`) | Mesma persistência das outras opções da spec 021 |
| Padrão e queda automática | Desktop = **Alto**, celular/touch = **Médio**, renderer Canvas = **Baixo**. Se a média ficar **abaixo de 45 fps por 5 s**, desce um nível uma vez por sessão e avisa no registro | Ninguém fica preso num jogo travando; respeita a escolha manual depois do aviso |
| Interface | HUD, menus e resultado continuam em DOM. **Nada de filtro na UI** | A câmera do Phaser só pinta o canvas do jogo |
| Download | **Nenhum asset novo**: normal maps e silhuetas gerados em tempo de carga | Bundle igual ao atual; importante para o wrapper Android (spec 004) |

---

## 1. Pipeline de renderização

Ordem de desenho de cada câmera de jogo (`MatchScene`, `TrainingScene`, `LobbyScene`):

| Camada | Profundidade | Conteúdo | Nível |
| --- | --- | --- | --- |
| Sala | `0` | `house:room` com `setLighting(true)` e normal map gerado | Médio+ |
| Sombras projetadas | `1.8` | `Layer` com silhuetas cisalhadas + `addBlur(…, 2)`, alfa `0.28` (dia) / `0.35` (noite) | Médio+ |
| Chão (poças, sujeira, pegadas) | `2` | Igual hoje | todos |
| Objetos ordenados pelo pé | `footBottom` | Móveis, TV, itens, arranhadores, gatos, baratas, filhotes. Todos com `setLighting(true)` | Médio+ |
| Partículas de poeira | `9040` | Emissor do Phaser com `blendMode: ADD` dentro do polígono da luz | Alto |
| Nomes, números, `!` | `≥ 10000` | **Sem** luz (`setLighting(false)`) para sempre lerem bem | todos |
| Filtros da câmera | — | `addColorMatrix` → glow dos emissivos → `addTiltShift` → `addVignette` | Alto (cor e vinheta também no Médio) |

O véu da noite (`rectangle … 0x0b1030, 0.32` em `HouseMap.build`) só existe no nível **Baixo**.

## 2. Luzes da sala

Coordenadas em tiles (`TILE = 32`) de `house.json`. A intensidade é de `0` a `1` e o raio em px.

| Luz | Tipo Phaser | Dia (Treino/Lobby) | Noite (Partida) |
| --- | --- | --- | --- |
| Ambiente | `lights.setAmbientColor` | `#efe9f2` | `#5a62a0` |
| Preenchimento | `addLight` larga na janela | `#ffeccd`, raio `1700`, `0.22` | `#5a6ec8`, raio `1100`, `0.16` |
| Sol / luar | Luzes ao longo do polígono `sunPoly()` (acompanham o balanço de 60 s) | `#ffcd82`, `1.0`, acompanha o sol | `#7896ff`, `0.55`, parado (sem balanço) |
| Janela | `addLight` na abertura `janela` | `#fff4e0`, raio `260` | `#8aa4ff`, raio `180` |
| TV (ligada) | `addLight(...).setCone(...)` alinhada a `rack.mechanic.cone`, saindo da tela (cortada na borda do rack) + cintilação | `#8cc8ff`, `0.22` | `#6eaaf0`, `0.45–0.55` (cintila) |
| Cozinha e corredor | Uma `addLight` em cada vão (`cozinha` e `corredor`), **com os mesmos valores** | `#ffdcaa`, raio `140`, `0.4` | `#b4dcff`, raio `120`, `0.45` |
| Holofote | `addLight` presa ao gato (borda curta, achatada em 3/4) | — | próprio: `#ffe8c8`, raio `112`, `0.9` · aliado: tom da classe, raio `64`, `0.5` (no shader do Phaser a atenuação é suave: precisa de luz baixa e forte) |
| Golpe | `addPointLight` por `120 ms` | cor da classe, raio `48` | cor da classe, raio `64` |

A TV quebrada ou desligada (spec 008) **apaga** a luz da TV. O sol só existe de dia (`night: false`).

## 3. Normal maps gerados (`src/game/hd/normals.ts`)

Função pura, sem Phaser e sem DOM, testada no Vitest:

```ts
/** Normal map RGBA a partir de RGBA: altura = blur(alfa, r) * wA + luminância * wL; normal por Sobel. */
export function normalMap(src: Uint8ClampedArray, w: number, h: number, o?: { blur?: number; wA?: number; wL?: number; strength?: number }): Uint8ClampedArray;
```

- **Sala** (opaca): `wA = 0`, `wL = 1`, `strength = 2.5` → rejunte e bordas de móveis ganham relevo.
- **Sprites** (gatos, baratas, móveis, itens): `blur = 2`, `wA = 1`, `wL = 0.3` → volume arredondado com borda iluminada do lado da luz.
- Gerado **uma vez por textura** ao criar (`houseArt`, `preloadCats`, `preloadMob`), guardado como textura `<chave>:n` e ligado com `setDataSource`.

## 4. Nível de gráficos (`src/game/hd/quality.ts`)

| Campo | Valor |
| --- | --- |
| Tipo | `type Gfx = "alto" \| "medio" \| "baixo"` |
| Chave | `localStorage["cats-of-war:graphics"]` |
| Padrão | `baixo` se `renderer.type !== WEBGL`; `medio` se `matchMedia("(pointer: coarse)")`; senão `alto` |
| Queda automática | Média móvel de fps `< 45` por `5 s` → um nível abaixo, **uma vez por sessão**, linha no registro: *"Gráficos ajustados para Médio para manter o jogo fluido."* |
| Menu de opções (spec 021) | Linha **Gráficos** com 3 botões (`Alto`, `Médio`, `Baixo`). A troca vale na hora (a cena relê o nível) |

## 5. Fora do escopo

- Arte nova pintada em alta resolução, troca de engine ou câmera 3D.
- Mudar a geometria da sala, as áreas de regra ou o balanceamento.
- Luz que afete a jogabilidade (ex.: barata que foge da luz). Pode virar uma spec própria.

## Preview

[`preview.html`](./preview.html) (gerado por `build-preview.mjs`): a **arena de treino** com a arte real (`scripts/sprites/house.js`, sprites da spec 001 e `mobs.js`) e o resultado planejado, lado a lado com o visual atual (divisória arrastável), de dia e de noite, com cada camada ligável. É uma aproximação em Canvas 2D; no jogo, o mesmo resultado sai dos recursos WebGL do Phaser citados acima.

# Spec 005 — Moveset e habilidades

## Objetivo

1. **Moveset de 4 golpes por gato, no estilo Pokémon Unite:**
   - **Padrão:** a Patada, igual para todos;
   - **Golpe 1 e Golpe 2:** exclusivos de cada gato;
   - **Especial:** exclusivo, carregado por Energia.
2. **Cada golpe com o próprio carregamento:** recarga simples, segurar para carregar, cargas, recarga que só começa quando o efeito acaba, e Energia.
3. **Golpes nascem das habilidades da spec 001:** Golpe 1, Golpe 2 e Especial são as três habilidades ativas de cada gato, agora com alcance, área, dano e recarga definidos. A passiva continua passiva.
4. **Salto** para todos, com animação própria no sprite (5 quadros).
5. **Campo de treino** para sentir os golpes: arranhadores com o HP e a Pelagem de cada gato.

```
Menu ─► Treino ─► escolhe o gato ─► Campo de treino (3 arranhadores, golpes, salto, números de dano)
Lobby multi ─► salto sincronizado entre os jogadores (golpes ficam para a spec da partida)
```

**Preview para validar antes de executar:** [preview.html](./preview.html), gerado por `node build-preview.mjs` a partir de [moves.json](./moves.json) e do gerador de sprites da spec 001. Ele traz:
- **Campo de treino jogável**, com as mesmas teclas do jogo;
- **Botões no estilo Unite**, com a recarga correndo em volta;
- **Cartas dos golpes**, com o formato da área e uma tabela de dano contra cada gato;
- **Salto**, quadro a quadro, com o arco e a sombra;
- **Comparação** entre os 3 gatos.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Golpe padrão | **Patada** para todos, sem recarga; o intervalo vem da Agilidade. A cada 3 patadas, a terceira sai potencializada com um efeito da classe | No Unite, o ataque básico é o mesmo tipo para todos e o "básico potencializado" mostra a identidade de cada um |
| Golpes 1 e 2 | As duas habilidades ativas da spec 001 de cada gato | Pedido: os golpes têm de vir da lista de habilidades |
| Especial | A habilidade Especial da spec 001, carregada por **Energia** (0 a 100) em vez de recarga por tempo | Igual ao Unite: o especial é um momento, não um botão de recarga |
| Fonte de Energia | +1 por segundo para todos e mais pela **classe**: Tank apanhando, Stealth com críticos e Camuflagem, Speedster correndo | Cada classe enche o especial fazendo o que faz de melhor |
| Mira | A Patada mira sozinha o alvo mais próximo. Golpes de direção saem para onde o gato está virado; golpes com alvo pegam o inimigo mais próximo no alcance | Funciona igual no teclado e no toque (spec 004), sem precisar de mouse |
| Teclas | `J` Patada · `K` Golpe 1 · `L` Golpe 2 · `I` Especial · `Espaço` Salto | A mão direita nos golpes e a esquerda no WASD |
| Botões na tela | Grupo no canto inferior direito, como no Unite: Patada grande e os outros em volta, com a recarga girando | O mesmo layout serve para mouse agora e para toque no APK |
| Salto | Esquiva de todos: passa por cima de obstáculos baixos e de golpes de área no chão. **Recarga = 5 − Agilidade × 0,03 s** | A spec 001 já dizia que a Agilidade acelera a esquiva |
| Salto na rede | Sincronizado no lobby multi: a posição passa a levar a altura `z` e a animação `jump_*` | Barato (2 campos a mais na mensagem) e já mostra o salto entre jogadores |
| Golpes na rede | **Fora**: só no campo de treino, sem sincronizar | Golpes precisam de dano, vida e autoridade entre jogadores: é a spec da partida |
| Animação de golpe | Efeitos desenhados em código (arco da patada, onda do miado, nuvem, cone) sobre os sprites atuais | O pedido de sprite novo é o salto; quadros de ataque podem vir depois sem mudar a lógica |
| Lógica de combate | Funções puras em `src/combat/` (dano, recargas, Energia, formatos de área, salto), com testes Vitest antes do código | Reaproveitada sem mudança na partida online, e com o servidor autoritativo se vier um |
| Dados | `moves.json` vai para `src/data/` como está no preview | Uma fonte só: o preview valida o mesmo arquivo que o jogo lê |

## Regras de combate

- **Dano** = `DanoBase × (Garra / 60) × (1 − Redução do alvo)`. A redução vem da Pelagem: `Pelagem / (Pelagem + 100)`.
- **Crítico:** chance = `Instinto × 0,3%`, dano ×1,5.
  - Nezuko saindo da Camuflagem: ×2, pela passiva Pelúcia Silenciosa.
- **Embalo (Neskau):** +3% de dano e +4% de velocidade por acúmulo, até 5.

### Tipos de carregamento

| Tipo | Como funciona | Golpes |
| --- | --- | --- |
| Sem recarga | Intervalo entre patadas: `1,0 − Agilidade × 0,004 s` | Patada |
| Recarga simples | Usa e espera | Miado Trovão (10 s), Unhada na Sombra (7 s), Miau-Miau-Miau (6 s) |
| Segurar para carregar | Segura até 0,8 s; mais tempo = mais longe e mais forte; soltar dispara | Barrigada (6 s) |
| Cargas | Guarda mais de um uso; cada carga volta sozinha | Arranque (2 cargas, 4 s cada) |
| Recarga após o efeito | A recarga só começa quando o efeito acaba | Sumiço (8 s depois de reaparecer) |
| Energia | Enche a barra; cheia, o especial fica pronto | Os 3 especiais |

## Moveset

Os números estão em [moves.json](./moves.json). O preview calcula o dano contra cada gato.

### Patada (padrão, todos)

- **Alcance e dano:** corpo a corpo, 28 px, dano base 30.
- **Intervalo entre patadas:** Chico 0,86 s · Nezuko 0,76 s · Neskau 0,62 s.
- **A cada 3 patadas, a terceira sai com +50% de dano e um efeito da classe:**
  - **Chico — Patada Pesada:** empurra o alvo 24 px;
  - **Nezuko — Arranhão:** o alvo sangra 30 de dano em 2 s;
  - **Neskau — Patada Elétrica:** ganha +1 acúmulo de Embalo.

### Chico — Tank

| Slot | Golpe | Formato | Carregamento | Efeito |
| --- | --- | --- | --- | --- |
| Golpe 1 | **Barrigada** | Linha de 64 a 128 px | Segurar (até 0,8 s), 6 s | Dano 60 a 100, empurra e atordoa por 0,8 s |
| Golpe 2 | **Miado Trovão** | Área em volta, raio 96 px | 10 s | Dano 30, provoca por 3 s, escudo de 15% do HP |
| Especial | **Muralha de Pelos** | Em si mesmo | Energia: **apanhando** (+1 a cada 10 de dano recebido) | 4 s imune a empurrão, devolve 30% do dano |

### Nezuko — Stealth

| Slot | Golpe | Formato | Carregamento | Efeito |
| --- | --- | --- | --- | --- |
| Golpe 1 | **Sumiço** | Em si mesma | 8 s, contados depois de reaparecer | 3 s invisível, +20% de velocidade, entra em Camuflagem |
| Golpe 2 | **Unhada na Sombra** | Alvo à distância, até 128 px | 7 s; zera se derrotar o alvo | Aparece atrás do alvo, dano 70, sempre crítico saindo da Camuflagem |
| Especial | **Tempestade de Pelos** | Área à distância, até 140 px, raio 72 px | Energia: **críticos e sombra** (+6 por crítico, +2/s camuflada) | 3 s: cega, 20 de dano por segundo, Nezuko invisível dentro da nuvem |

### Neskau — Speedster

| Slot | Golpe | Formato | Carregamento | Efeito |
| --- | --- | --- | --- | --- |
| Golpe 1 | **Arranque** | Linha de 112 px, atravessando | 2 cargas, 4 s cada | Dano 45 em todos no caminho, revela camuflados |
| Golpe 2 | **Miau-Miau-Miau** | Cone de 40 px, 70° | 6 s | 5 patadas de 14 em 0,6 s; cada acerto adianta 0,4 s o Arranque |
| Especial | **Três da Manhã** | Em si mesma | Energia: **correndo** (+1 a cada 40 px) | 5 s: Embalo no máximo, recargas 50% mais rápidas, imagens residuais causam 8 de dano |

**Ligações com a spec 001:**
- **Triângulo de vantagens:** o Arranque revela a Nezuko, a Unhada crítica ignora a Pelagem alta do Chico e a Barrigada do Chico interrompe a Neskau.
- **Passivas que continuam valendo:** Couro de Rua, Pelúcia Silenciosa e Zoomies.

## Salto

- **Controle:** `Espaço` ou o botão Salto.
- **Direção:** pula para onde o gato está andando; parado, pula no lugar.
- **Animação:**
  - nova, `jump_right` e `jump_left` (espelho), com 5 quadros: agacha, impulso, subindo, descendo e pouso;
  - os quadros seguem o tempo do pulo, não um fps fixo;
  - a altura `z` sobe o sprite e a sombra fica no chão, encolhendo no alto.
- **No ar:**
  - golpes de área no chão e empurrões não acertam; golpes com alvo acertam;
  - passa por cima de obstáculos baixos (bancos, caixotes, arbustos), mas não de barracas, postes e mureta;
  - não ataca: o golpe apertado sai no pouso.

| Gato | Altura | Tempo no ar | Distância | Recarga | Detalhe |
| --- | --- | --- | --- | --- | --- |
| Chico | 10 px | 0,42 s | 40 px | 3,95 s | Pouso pesado com nuvem de poeira |
| Nezuko | 14 px | 0,48 s | 56 px | 3,2 s | Pouso silencioso: não quebra a Camuflagem |
| Neskau | 16 px | 0,44 s | 72 px | 2,15 s | Não perde Embalo no ar |

- **Sprites:** os quadros são gerados pelo mesmo gerador da spec 001 (`preview.template.html`), que ganha a pose `poseJump`. O `scripts/export-sprites.mjs` passa a exportar `<gato>_jump_right.png` e `<gato>_jump_left.png`.

## Campo de treino

- **Entrada:** item `Treino` no menu, com a escolha de gato da tela `#/play`.
- **Tela:** `#/training`, cena Phaser própria, na praça do lobby.
- **Arranhadores:**
  - três postes com o HP e a Pelagem de Chico, Nezuko e Neskau, para ver o dano contra cada um;
  - voltam ao lugar depois de empurrados e reaparecem 1,5 s depois de derrubados;
  - não atacam.
- **HUD:**
  - HP com escudo, barra de Energia, Embalo da Neskau e estado da Camuflagem da Nezuko;
  - grupo de botões com recarga e cargas;
  - números de dano flutuando, com críticos em dourado.
- **Estados nos alvos:** ícones para atordoado, provocado, cego, revelado e sangrando. Sem IA, provocar e cegar são só visuais por enquanto.
- **Para testar o especial do Chico:** botão `Tomar golpe` (60 de dano), que enche a Energia, testa a Muralha e tira Embalo da Neskau.

## Rede (lobby multi)

- **`PosUpdate` ganha dois campos:**
  - `z` (altura do salto);
  - `anim` passa a aceitar `jump_right` e `jump_left`.
- **Regras do Realtime Database:** validam os campos novos (`z` entre 0 e 32), com testes antes da mudança.
- **`RemoteTrack`:** interpola o `z` como interpola x e y.

## Estrutura nova

```
src/data/moves.json                 # vindo do preview desta spec
src/combat/
├─ formulas.ts (+ test)             # dano, crítico, Embalo, intervalo, recarga do salto
├─ recharge.ts (+ test)             # recarga simples, cargas, segurar, após o efeito, Energia
├─ shapes.ts (+ test)               # corpo a corpo, linha, área, cone, alvo à distância
├─ jump.ts (+ test)                 # fases, altura z, quadro da animação
└─ CatFighter.ts (+ test)           # estado do gato em combate (passivas, escudo, Camuflagem)
src/game/
├─ TrainingScene.ts                 # campo de treino
├─ ScratchPost.ts                   # arranhador (alvo)
└─ effects.ts                       # efeitos dos golpes desenhados em código
src/ui/MoveButtons.ts               # grupo de botões estilo Unite
src/screens/training.ts
public/assets/sprites/*_jump_{right,left}.png
```

## Fora de escopo

- Golpes entre jogadores, vida e derrota na partida online
- IA dos arranhadores
- Sprites de ataque dedicados
- Sons
- Níveis e evolução dos golpes (no Unite, o gato escolhe upgrades ao subir de nível)
- Itens
- Balanceamento final: os números são o ponto de partida

## Mudanças durante a execução

- **Estrutura:** além do previsto, `src/data/moves.ts` (tipos), `src/game/plaza.ts` (praça montada igual no lobby e no treino), `src/game/PlayerCat.ts` (física nas patas, sprite `z` px acima, sombra) e `src/game/input.ts`.
- **Sombra:** fica sempre sob os gatos (não só no salto), inclusive os remotos.
- **Espaço com um botão em foco:** o salto tira o foco do botão, para não apertá-lo junto.
- **Sangramento:** 15 por segundo por 2 s, com a redução da Pelagem do alvo (igual ao preview); no Chico fica abaixo de 30 no total.
- **`z` nas regras:** opcional, para versões antigas continuarem gravando a posição.
- **Gerador de sprites:** `poseJump` passou para o preview da spec 001; o preview desta spec usa o de lá.
- **Escolha de gato:** a tela `#/play` ganhou o modo `training`, com o botão `Treinar`.

## Entregáveis

- [x] `moves.json` com os 12 golpes, o salto e as regras de carregamento
- [x] Lógica de combate em `src/combat/` com testes
- [x] Animação de salto nos 3 gatos, exportada como spritesheet
- [x] Salto no lobby, solo e multi, sincronizado entre os jogadores
- [x] Campo de treino com os 4 golpes, os botões estilo Unite e números de dano
- [x] Preview ([preview.html](./preview.html)) validado antes de executar

# Spec 011 — Efeitos sonoros

Depende das specs 003 (salas em tempo real), 005 (moveset e salto), 007 (barata), 008 (mapa e bagunça) e 009 (partida).

## Objetivo

1. **Adicionar efeitos sonoros simples (SFX)** para ações físicas da sala e dos gatos: colisão, salto, escorregão, itens caindo, copo quebrando, planta caindo e quebrando e televisão caindo.
2. **Garantir um som exclusivo dedicado para cada ataque** de personagem ou mob, organizado por identificador de ataque para escalar com novos personagens e mobs.
3. **Sincronizar sons de outros gatos no multiplayer** para que todos na sala ouçam ataques, saltos e ações dos aliados em tempo real.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Geração de áudio | **Web Audio API (síntese procedural retrô)** em módulo dedicado (`src/audio/`) | Sem dependência de arquivos `.wav`/`.mp3` externos, zero tempo de download, leve para web e APK Capacitor, combina com a estética pixel art |
| Estilo sonoro (revisão 1) | **Chip de 4 canais no estilo Game Boy** (2 pulsos com duty, 1 canal de onda, 1 ruído LFSR), com pitch e volume **em degraus de 1/60 s** | A 1ª versão soava como "bipes" curtos e lisos; os golpes de Pokémon (Red/Blue/Gold) soam assim por causa dos degraus, do ruído de LFSR e da duração maior |
| Duração (revisão 1) | Golpes de **0,35 s a 1,6 s** conforme o peso do golpe; patada básica fica curta porque repete no combo | Os sons de 0,05–0,15 s não davam tempo de "contar" o golpe |
| Autoplay do navegador | `AudioContext` inicializado/retomado sob demanda no primeiro gesto do usuário (tecla ou clique) | Cumpre políticas de autoplay de navegadores e WebView Android sem gerar erros |
| Ambiente de teste | Fallback silencioso (`no-op`) quando `AudioContext` não existe (Node/jsdom) | Mantém a suíte Vitest rápida e sem mocks obrigatórios em cada teste |
| Controle do jogador | Botão simples de **mudo/som** acessível no HUD das cenas de jogo, salvo em `localStorage` | Permite silenciar rapidamente sem exigir tela de configurações |
| Anti-spam (cooldown) | Cooldown curto por tipo de som contínuo (ex.: colisão `250 ms`) e limite de polifonia simultânea | Evita estourar o áudio ao segurar uma tecla contra a parede ou em hordas grandes de baratas |
| Sincronização multiplayer | Sons da sala (`mess`) e baratas (`bites`/estado) tocam localmente ao receber o evento já existente; **ataques e sons dos outros gatos** trafegam num canal leve `/roomMatch/{roomId}/sfx/{pushId}` (e saltos no lobby via mudança de `z`/animação em `roomPos`) | Todos ouvem golpes e ações dos aliados com consumo mínimo de banda no plano Spark |

---

## Revisão 1 — Estilo sonoro 8-bit (Game Boy)

A primeira versão (já mesclada) foi considerada **pouco impressionante**: sons de 50–150 ms, uma rampa lisa de pitch por voz, osciladores `sine`/`sawtooth` e ruído branco filtrado. Isso soa como "bipe de interface", não como golpe de jogo 8-bit. A revisão troca o **motor** e **todas as receitas**, mantendo a API pública (`playSfx`, `SoundId`, `NET_SFX_IDS`), os pontos de disparo nas cenas e o canal de rede.

### O que faz soar como Pokémon de Game Boy

| Elemento | Hoje | Revisão |
| --- | --- | --- |
| Canais | Qualquer número de osciladores por som | **4 canais por som, como no chip do Game Boy**: `pulse1`, `pulse2`, `wave`, `noise` |
| Timbre dos pulsos | `square` (duty fixo 50%), `sawtooth`, `sine` | **Onda de pulso com duty 12,5%, 25%, 50% e 75%** (via `PeriodicWave`); trocar o duty no meio do som dá o "brilho" típico |
| Canal de onda | — | **Tabela de 32 amostras de 4 bits** (tom "gordo" dos graves e dos rugidos) |
| Ruído | Ruído branco filtrado | **Ruído LFSR** gerado como no Game Boy: modo longo (15 bits, chiado/explosão) e modo curto (7 bits, ruído "metálico" com tom). O "pitch" do ruído muda em degraus |
| Pitch | Uma rampa lisa (`exponentialRamp`) | **Degraus a cada 1/60 s** (sweep do Game Boy), com **arpejo**, **vibrato** e saltos de nota |
| Volume | Rampa lisa até zero | **Envelope em 16 níveis**, decaindo em degraus; pode subir de novo (golpes em duas batidas) |
| Saída | Direto no `destination` | Mixer → **passa-baixa ~9 kHz** e **compressor** suave, para não estourar quando vários golpes tocam juntos |
| Duração | 0,05–0,46 s | **0,2–1,6 s** (ver tabelas) |

### Formato das receitas

As receitas deixam de chamar `tone()`/`noise()` soltos e passam a ser **partituras curtas por canal**, em quadros de 1/60 s, para ficarem fáceis de ler e ajustar:

```ts
atk_miado_trovao: {
  durationMs: 1300,
  pulse1: { duty: 0.5, steps: [["C4", 15, 4], ["G3", 15, 6], ...], vibrato: { depth: 0.03, rate: 8 } },
  wave:   { table: "growl", steps: [["C2", 15, 20], ...] },
  noise:  { mode: "long", steps: [[30, 15, 6], [40, 12, 10], ...] }, // [período, volume 0–15, quadros]
}
```

- Cada passo é `[nota ou Hz, volume 0–15, quadros]`. Notas em nome (`"C4"`, `"G#5"`) para dar para pensar em música.
- Opções por canal: `duty` (ou lista de duty por passo), `sweep` (Hz por quadro), `arp` (semitons alternados a cada quadro), `vibrato`, `envelope` (degraus de volume).
- O motor transforma tudo em `setValueAtTime` agendados de uma vez no `AudioContext` (sem timers do JS), então o som não engasga se o quadro do jogo cair.
- `stop()` devolvido por `playSfx` para sons que acompanham uma ação (carga da Barrigada).

### Polifonia e prioridade

- Até **8 sons** simultâneos; quando passa disso, **o som mais velho de menor prioridade é cortado** (em vez de o novo ser ignorado, como hoje).
- Prioridade: golpes do próprio gato > golpes dos aliados > quebras de móveis > baratas > movimento.
- Sons de barata em horda (mordida/investida) com cooldown **por tipo** de 120 ms e volume 0,6×, para 45 baratas não virarem chiado.

### Catálogo revisado — golpes (o som conta o golpe)

| Golpe | `SoundId` | Duração | Desenho (8-bit) |
| --- | --- | --- | --- |
| Patada (1ª e 2ª) | `atk_patada` | ~0,22 s | Pulso 12,5% descendo rápido (whoosh da pata) + "tap" de ruído curto. Curto porque repete no combo; 1ª e 2ª patada sobem 1 semitom entre si para o combo soar como sequência |
| Patada Pesada (Chico, 3ª) | `atk_patada_chico` | ~0,45 s | Whoosh grave + **impacto duplo** no canal de onda (C2 → G1) e ruído longo estourando: "BUM" de golpe pesado |
| Arranhão (Nezuko, 3ª) | `atk_patada_nezuko` | ~0,4 s | **Três riscos** de ruído curto (7 bits, metálico) descendo em degraus, um por garra, com pulso 12,5% agudo cortando |
| Patada Elétrica (Neskau, 3ª) | `atk_patada_neskau` | ~0,4 s | Arpejo rapidíssimo de pulso 25% (zap) alternando oitavas + crepitar de ruído curto |
| Barrigada (Chico, segurar) | `atk_barrigada_carga` + `atk_barrigada` | carga até 0,8 s + ~0,6 s | **Enquanto segura**: pulso subindo em degraus (enchendo o fôlego), mais rápido no fim da carga. **Ao soltar**: corrida grave em pulsos 50% + estrondo de ruído longo no fim. A carga é um som novo (`atk_barrigada_carga`), interrompido com `stop()` |
| Miado Trovão (Chico) | `atk_miado_trovao` | ~1,3 s | **Miado de verdade em chip**: pulso deslizando C4 → G4 → E4 com vibrato (o "miaaau"), canal de onda dobrando uma oitava abaixo; no meio, **trovão** de ruído longo rolando e um "ding" de escudo no fim |
| Muralha de Pelos (Chico) | `atk_muralha_de_pelos` | ~1,0 s | Pelo arrepiando: ruído curto subindo em degraus + **acorde que se fecha** (pulso 1 e 2 em quinta) e trava num tom firme — soa como "levantar barreira" |
| Sumiço (Nezuko) | `atk_sumico` | ~0,8 s | "Puf" de ruído longo + pulso descendo em glissando até sumir (volume caindo em degraus até 0), duty mudando 50% → 12,5% para o som "afinar" e desaparecer |
| Unhada na Sombra (Nezuko) | `atk_unhada_na_sombra` | ~0,7 s | **Teleporte** (arpejo descendo-subindo de pulso, o "warp" clássico) → silêncio de 2 quadros → **corte** agudo de ruído curto + pulso 12,5% caindo. No crítico, acrescenta um "ting" agudo |
| Tempestade de Pelos (Nezuko) | `atk_tempestade_de_pelos` | ~1,5 s | Vento rodando: ruído longo com período subindo e descendo (redemoinho) + pulso fazendo vibrato largo; os dois canais alternam volume para soar como giro |
| Arranque (Neskau) | `atk_arranque` | ~0,5 s | **Zip**: pulso 25% subindo duas oitavas em degraus rápidos + ruído chiando que corta seco; a 2ª carga seguida sobe 2 semitons |
| Miau-Miau-Miau (Neskau) | `atk_miau_miau_miau` | ~0,7 s | **Cinco mini-miados** (cada um um "mi-au" de 2 notas em pulso 25%), subindo de tom a cada um, com estalo de ruído em cada patada — encaixa nas 5 patadas em 0,6 s |
| Três da Manhã (Neskau) | `atk_tres_da_manha` | ~1,6 s | **Fanfarra hiperativa**: arpejo maior subindo 2 oitavas no pulso 1, eco atrasado 3 quadros no pulso 2 (efeito "rastro"), canal de onda batendo o baixo; termina num trinado |
| Mordidinha (Barata) | `atk_barata_mordida` | ~0,25 s | Dois "nhac" de ruído curto metálico (mandíbulas) com pulso 12,5% agudo |
| Investida (Barata) | `atk_barata_investida` | ~0,55 s | **Zumbido de asas** (pulso com arpejo rápido de 1 semitom, o "bzzz") subindo + batida de ruído no fim |

### Catálogo revisado — movimento e sala

| Evento | `SoundId` | Duração | Desenho (8-bit) |
| --- | --- | --- | --- |
| Colisão | `collision` | ~0,12 s | Ruído longo grave em 2 degraus ("tum") — continua curto por ser repetitivo |
| Salto | `jump` | ~0,25 s | Pulso 50% subindo em degraus (o "pulo" clássico de plataforma) |
| Salto no sofá | `jump_bounce` | ~0,5 s | "Boing": pulso com vibrato largo e pitch subindo e voltando duas vezes |
| Pouso | `land` | ~0,1 s | "Tup" de ruído longo grave |
| Escorregão | `slip` | ~0,6 s | Pulso deslizando para cima e para baixo (escorregada de desenho) + "splash" de ruído |
| Item caindo | `item_fall` | ~0,45 s | Pulso 12,5% descendo em degraus (o "fiiiu" de queda) |
| Controle / TV | `remote_click` | ~0,15 s | Dois cliques de pulso agudo + "bip" de TV |
| Chinelo / chinelada | `slipper_hit` | ~0,3 s | "Plaft": ruído longo estourando + pulso grave curto |
| Cadeira tombando | `chair_fall` | ~0,7 s | Madeira: dois impactos no canal de onda (cadeira quica) + ruído |
| Copo quebrando | `glass_break` | ~0,8 s | Estilhaço: ruído curto metálico em vários degraus agudos + "tilintos" de pulso aleatórios + respingo de ruído longo |
| Planta caindo | `plant_fall` | ~0,6 s | Folhas (ruído longo suave) + pulso descendo devagar (o vaso inclinando) |
| Planta quebrando | `plant_break` | ~0,9 s | "CRASH" de cerâmica: ruído longo forte + cacos em ruído curto + terra espalhando no fim |
| TV caindo | `tv_fall` | ~0,7 s | Pulso grave descendo + chiado de estática (ruído curto) aumentando |
| TV quebrando | `tv_break` | ~1,4 s | Explosão de ruído longo + estática + **faíscas** (arpejos aleatórios curtos) + o "pííí" da TV desligando descendo até zero |

### Pontos de disparo que mudam

- `atk_barrigada_carga` começa quando o Chico segura a Barrigada e para ao soltar (ou se a carga for cancelada). Não vai pela rede (os aliados ouvem só a barrigada ao soltar).
- Patada: o motor recebe o índice do combo (1ª, 2ª) para subir um semitom na 2ª.
- Arranque: a 2ª carga seguida (em menos de 1 s) toca 2 semitons acima.
- Unhada na Sombra crítica toca a variação com "ting".
- Nenhum dado novo na rede: o `NET_SFX_IDS` e as regras do RTDB não mudam.

---

## Sistema de efeitos sonoros (`src/audio/`)

### Arquitetura

- `src/audio/sfx.ts`: motor leve sobre Web Audio API (osciladores, ruído branco filtrado, envelopes ADSR simples, controle de volume mestre, mute persistido em `localStorage`, cooldown por chave e limite de vozes simultâneas).
- `src/audio/sounds.ts`: catálogo tipado com as receitas de cada efeito sonoro (`SoundId`), separando:
  - sons de movimento, colisão e ambiente;
  - sons de itens e móveis;
  - sons dedicados de ataques (personagens e mobs).
- Interface pública enxuta (`playSfx(id, opts?)`, `setMuted(bool)`, `isMuted()`, `unlockAudio()`), consumida pelas cenas e módulos de jogo sem acoplar a lógica pura (`src/combat/`, `src/game/terrain.ts`, `src/game/houseProps.ts`) ao navegador.

### Catálogo de efeitos sonoros

#### 1. Movimento, colisão e ambiente

| Evento | `SoundId` | Quando dispara | Característica sonora |
| --- | --- | --- | --- |
| Colisão (parede/móvel/aperto) | `collision` | `PlayerCat.update` quando `terrain.walk` retorna `"blocked"` (com cooldown de `250 ms`), `onTight` (Chico na fresta) ou empurrão da porta (`doorPush`) | Batida curta e grave (thud abafado) |
| Salto | `jump` | `PlayerCat.jump` ao iniciar o salto (e gatos remotos ao iniciar salto) | Subida rápida de pitch (sweep ascendente) |
| Salto no sofá (trampolim) | `jump_bounce` | `HouseMap.jumpScale` ao saltar de cima do sofá ("Boing!") | Mola/boing elástico |
| Pouso | `land` | `PlayerCat.onLand` / `onFall` ao tocar o chão ou móvel | Toque seco leve (mais grave para Chico, mais suave para Nezuko) |
| Escorregão na poça | `slip` | `CatRoom.velocity` ao entrar na poça (`!inPuddle && onPuddle`, "Escorregando!") | Deslize rápido com variação de pitch + leve splash |

#### 2. Itens caindo e móveis quebrando

| Evento | `SoundId` | Quando dispara | Característica sonora |
| --- | --- | --- | --- |
| Item caindo (início) | `item_fall` | `HouseMap` ao iniciar animação `fall` (copo ou controle saindo do móvel) ou `chinelada` (chinelo caindo da sapateira) | Queda rápida (sweep descendente leve) |
| Controle no chão / botão da TV | `remote_click` | `HouseMap.landItem` (`kind === "controle"`, "clic!") ou `toggleTv` | Estalo plástico + clique eletrônico curto |
| Chinelo chutado / impacto da chinelada | `slipper_hit` | `HouseMap` em `kick` (chute leve) e `chinelada_land` (impacto mais forte) | Tapa/borracha seca |
| Cadeira tombando | `chair_fall` | `HouseMap.finishTip` (`kind === "cadeira"`) | Madeira batendo no chão (impacto grave) |
| Copo quebrando | `glass_break` | `HouseMap.landItem` (`kind === "copo"`, "Splash!") | Vidro estilhaçando (ruído filtrado agudo + tinidos curtos) seguido de respingo d'água |
| Planta caindo | `plant_fall` | `HouseMap` ao iniciar `tip` com `id === "planta"` | Tombamento de folhagem + peso inclinando |
| Planta quebrando (jarro) | `plant_break` | `HouseMap.finishTip` com `id === "planta"` ("CRASH!") | Cerâmica/barro quebrando + terra espalhando |
| Televisão caindo | `tv_fall` | `HouseMap` ao iniciar `tip` com `id === "rack"` | Peso eletrônico tombando do rack |
| Televisão quebrando | `tv_break` | `HouseMap.finishTip` com `id === "rack"` ("CRASH!") | Impacto pesado + estilhaço de vidro + estalo elétrico |

> **Nota sobre o copo:** na spec 008 o copo caído gera poça ("Splash!") sem cacos de dano; nesta spec o impacto no chão toca o som de **copo quebrando com respingo** (`glass_break`), sem alterar a mecânica de poça já existente.

> As tabelas abaixo são da 1ª versão. As características sonoras e durações valem **como na Revisão 1** acima.

#### 3. Ataques — som exclusivo dedicado por ataque

Cada ataque de personagem (`src/data/moves.json`) e de mob (`src/data/mobs.json`) possui um `SoundId` exclusivo, sem reutilização entre golpes:

| Origem | Ataque | `SoundId` | Característica sonora |
| --- | --- | --- | --- |
| Todos os gatos (básico) | Patada (1ª e 2ª) | `atk_patada` | Golpe curto e seco de pata no ar |
| Chico (3ª patada) | Patada Pesada | `atk_patada_chico` | Pancada grave e pesada com impacto |
| Nezuko (3ª patada) | Arranhão | `atk_patada_nezuko` | Rasgo agudo e cortante |
| Neskau (3ª patada) | Patada Elétrica | `atk_patada_neskau` | Estalo rápido e agudo |
| Chico (`golpe1`) | Barrigada | `atk_barrigada` | Impulso pesado + impacto grave em linha |
| Chico (`golpe2`) | Miado Trovão | `atk_miado_trovao` | Onda sonora grave/retumbante + ressonância de escudo |
| Chico (`especial`) | Muralha de Pelos | `atk_muralha_de_pelos` | Ativação densa/firme de barreira |
| Nezuko (`golpe1`) | Sumiço | `atk_sumico` | Puf suave e abafado de fumaça/pelos |
| Nezuko (`golpe2`) | Unhada na Sombra | `atk_unhada_na_sombra` | Teleporte curto + corte crítico agudo |
| Nezuko (`especial`) | Tempestade de Pelos | `atk_tempestade_de_pelos` | Rajada giratória de vento/pelos em área |
| Neskau (`golpe1`) | Arranque | `atk_arranque` | Disparo veloz (whoosh/zip agudo) |
| Neskau (`golpe2`) | Miau-Miau-Miau | `atk_miau_miau_miau` | Sequência rápida de 5 estalos curtos em rajada |
| Neskau (`especial`) | Três da Manhã | `atk_tres_da_manha` | Arpejo/energia hiperativa ascendente |
| Barata (`mordida`) | Mordidinha | `atk_barata_mordida` | Estalo seco e rápido de mandíbulas |
| Barata (`investida`) | Investida | `atk_barata_investida` | Aviso rápido/zumbido ao disparar em linha |

---

## Sincronização de sons no multiplayer (Rede)

### O que já vem sincronizado (sem tráfico extra)

- **Bagunça da sala (`roomMatch/{roomId}/mess`):** quando outro jogador derruba um copo, controle, chinelo, cadeira, planta ou TV, `HouseMap.applyNet` já dispara a mesma animação e impacto localmente — logo todos ouvem `item_fall`, `glass_break`, `plant_fall`, `plant_break`, `tv_fall`, `tv_break`, `chair_fall`, `remote_click` e `slipper_hit`.
- **Baratas (`roomMatch/{roomId}/roaches` e `bites`):** transições para `charge` (`atk_barata_investida`) e `bite_windup` / `bites` (`atk_barata_mordida`) já existem no estado recebido pelos clientes.
- **Saltos no Lobby (`roomPos/{roomId}/{uid}`):** `RemoteCat` já recebe `anim` (`jump_right` / `jump_left`) e `z`; ao detectar transição do chão para salto, toca `jump` (com ganho levemente atenuado para gatos remotos).

### Canal novo para sons de outros gatos na partida

```
/roomMatch/{roomId}/sfx/{pushId}: { uid: "<uid>", s: "<SoundId>", t: <tempo_s> }
```

- **Contrato `MatchChannel` (`src/net/MatchChannel.ts`, `RtdbMatchChannel.ts`, `LocalMatchChannel.ts`):**
  - `sendSfx(sound: NetSfxId, t: number): void`
  - `onSfx(cb: (e: NetSfx) => void): () => void` (ignora eventos do próprio `uid`, já tocados localmente sem latência).
- **Quais sons vão para `sfx`:** ataques dos gatos (`atk_patada*`, habilidades e especiais), `jump`, `jump_bounce` e `slip`. (Colisão contínua contra parede fica local para evitar ruído e banda desnecessária.)
- **Atenuação para aliados:** sons recebidos de outros jogadores tocam com volume reduzido (ex.: `0.65×`), mantendo destaque para o próprio gato sem poluição sonora.
- **Regras RTDB (`scripts/build-database-rules.mjs` → `database.rules.json`):**
  - Somente integrantes da sala (`MEMBER`) leem e escrevem em `roomMatch/$roomId/sfx/$pushId`.
  - Validação: `uid == auth.uid`, `s` pertencente à lista fechada de `NET_SFX_IDS`, `t` numérico, e `$other: deny`.
  - Testado no emulador em `tests/rules/rtdb-match.test.ts`.

---

## Cenas e pontos de integração

- **`src/game/LobbyScene.ts`:** colisão, salto, salto no sofá, pouso, escorregão, salto de gatos remotos (`RemoteCat`) e eventos da sala (`HouseMap`).
- **`src/game/TrainingScene.ts`:** tudo do lobby + todos os ataques dos personagens + ataques da barata local (`Roach`).
- **`src/game/MatchScene.ts`:** tudo do treino + envio/recebimento de `MatchChannel.sendSfx` / `onSfx`, eventos de bagunça (`applyNet`) e ataques das baratas (`NetRoach` / `bites`).
- **HUD (`src/screens/lobby.ts`, `src/screens/training.ts`, `src/screens/match.ts`):** botão discreto de som/mudo compartilhado.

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
| Autoplay do navegador | `AudioContext` inicializado/retomado sob demanda no primeiro gesto do usuário (tecla ou clique) | Cumpre políticas de autoplay de navegadores e WebView Android sem gerar erros |
| Ambiente de teste | Fallback silencioso (`no-op`) quando `AudioContext` não existe (Node/jsdom) | Mantém a suíte Vitest rápida e sem mocks obrigatórios em cada teste |
| Controle do jogador | Botão simples de **mudo/som** acessível no HUD das cenas de jogo, salvo em `localStorage` | Permite silenciar rapidamente sem exigir tela de configurações |
| Anti-spam (cooldown) | Cooldown curto por tipo de som contínuo (ex.: colisão `250 ms`) e limite de polifonia simultânea | Evita estourar o áudio ao segurar uma tecla contra a parede ou em hordas grandes de baratas |
| Sincronização multiplayer | Sons da sala (`mess`) e baratas (`bites`/estado) tocam localmente ao receber o evento já existente; **ataques e sons dos outros gatos** trafegam num canal leve `/roomMatch/{roomId}/sfx/{pushId}` (e saltos no lobby via mudança de `z`/animação em `roomPos`) | Todos ouvem golpes e ações dos aliados com consumo mínimo de banda no plano Spark |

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

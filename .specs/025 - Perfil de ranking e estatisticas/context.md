# Spec 025 — Perfil de ranking e estatísticas

Depende das specs 010 (username), 022 (amigos) e 024 (pontuação, rivalidade e patentes).

> **Foco desta spec:** trazer a presença do **Ranking** já para a **tela inicial** (transformando o cumprimento com o nome do jogador em um botão/card clicável em grid com patente e barra de pontuação), **persistir no Firestore** as patentes, abates, desmaios e medalhas de destaque, e exibir um **modal de detalhes do jogador** acessível tanto pelo botão da tela inicial quanto pelo **card de cada amigo**.

## Objetivo

1. **Destaque imediato do ranking no menu:** substituir o texto estático `"Olá, <nome>."` abaixo do logo por um botão alongado em grid mostrando nome do jogador, patente atual e barra de pontuação.
2. **Detalhes de carreira e medalhas:** ao clicar no próprio perfil ou em um amigo, abrir um modal com as duas trilhas de patente (**Multiplayer** e **Solo**), total de **kills (abates)**, **vezes que desmaiou** e a coleção de **medalhas de destaque** recebidas com contador.
3. **Persistência compartilhável entre amigos:** migrar a fonte oficial de pontuação da spec 024 (hoje apenas em `localStorage`) para o **Firestore**, permitindo que amigos confirmados consultem o resumo de patente e estatísticas uns dos outros.
4. **Card de amigo mais informativo:** exibir no próprio card da lista de amigos o resumo da patente do amigo e tornar o card clicável para abrir o mesmo modal de detalhes.

## Decisões definidas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Persistência | **Firestore** (`users/{uid}/stats/summary`) com regras de segurança | Permite ler estatísticas de amigos confirmados sem depender ainda da API na Vercel e sem alterar o schema fechado de `users/{uid}` |
| Patente no botão do menu e no card do amigo | Exibir a **patente de maior pontuação** entre Solo e Multi (empate → **Multiplayer**); ambas aparecem no modal | Mantém o card enxuto e legível, valorizando o maior progresso do jogador sem esconder a outra fila |
| Medalhas de destaque | **6 Prêmios Surpresa** (spec 024) + **Gato Alfa** (1º lugar Multi), com contador (`×N`) | Reaproveita os ícones pixel art já criados em `RankBadge.ts` e dá peso permanente às conquistas do multiplayer |
| Card de amigo | Mostra **ícone + nome da patente** inline e, ao clicar, abre o **mesmo modal de detalhes** | Dá contexto imediato na lista de amigos e unifica a experiência de visualização de perfil |
| Ícones de kills e desmaios | Novos `PixelGlyph` **`roach`** (barata) e **`faint`** ("zzz") em `RankBadge.ts`, iguais aos do `preview.html` | Mantém o modal no mesmo estilo pixel art 12×12 das patentes e medalhas, sem emoji |

---

## 1. Botão de perfil/ranking na tela inicial (`src/screens/menu.ts`)

Logo abaixo de `<Logo />`, o atual `<p class="menu__hello">Olá, {name}.</p>` é substituído por um botão interativo (`<button type="button" class="menu__profile">`) em formato de **`div` alongada em grid**:

```text
+--------------------------------------------------+
| [Ícone]  nome_do_jogador         MULTI / SOLO    |
| [36x36]  Patente Atual            420 / 800 pts  |
|          [=============>------------]            |
+--------------------------------------------------+
```

### Conteúdo exibido
- **Ícone da patente** (`RankIcon`, pixel art 12×12 escalado para ~32–36 px).
- **Nome do jogador** (`username`).
- **Etiqueta da fila** exibida (`MULTI` ou `SOLO`), discreta, indicando de qual trilha vem a patente em destaque.
- **Nome da patente** na cor da faixa (`RankDef.color`).
- **Barra de pontuação** preenchida conforme `rankProgress(points).pct`, acompanhada do texto compacto `X / Y pts` (ou `X pts · MÁX` em *Faraó Felino*).

### Regra de seleção da patente em destaque
- Compara `multiPoints` e `soloPoints`:
  - Se `soloPoints > multiPoints`, mostra a trilha **Solo**.
  - Caso contrário (incluindo empate `0 × 0`), mostra a trilha **Multiplayer**.

### Comportamento e acessibilidade
- **Clique / Enter / Espaço:** abre o **Modal de Detalhes do Jogador** para o usuário atual.
- **Feedback visual e sonoro:** estilo de botão/painel interativo com estado de `:hover` e `:focus-visible` claros (indicando clicabilidade) e som padrão de clique da UI (spec 019).
- **Navegação por teclado:** permanece focável via `Tab`; as setas `↑`/`↓` na lista principal do menu continuam circulando apenas pelos itens do menu (`Jogar`, `Dex`, `Amigos`, `Opções`).
- **Celular deitado (`max-height: 500px`):** versão compacta (padding e altura reduzidos) para caber confortavelmente acima da lista do menu sem estourar a tela.

---

## 2. Modal de Detalhes do Jogador (componente reutilizável)

Componente único (ex.: `src/ui/PlayerProfileModal.ts`) construído sobre `Overlay` (`src/ui/Overlay.ts`), aberto tanto pelo botão da tela inicial quanto ao clicar em um card na tela de Amigos.

### Estrutura do modal

1. **Cabeçalho**
   - Nome do jogador (`username`).
   - Quando aberto a partir de um amigo, exibe também o indicador de presença (`Online`, `No lobby`, `Em partida`, `Offline`).

2. **Patentes (Multiplayer e Solo)**
   - Bloco com as **duas trilhas** lado a lado (ou empilhadas em telas estreitas):
     - **Multiplayer:** ícone (`RankIcon`), nome da patente, barra de progresso e `X / Y pts` (ou `MÁX`).
     - **Solo:** ícone (`RankIcon`), nome da patente, barra de progresso e `X / Y pts` (ou `MÁX`).

3. **Estatísticas de combate**
   - Dois indicadores em destaque:
     - **Kills (Baratas derrotadas):** total acumulado (`kills`).
     - **Desmaios:** total de vezes que desmaiou (`faints`).

4. **Medalhas de destaque**
   - Grade com as **7 medalhas**, usando os ícones pixel art de `src/ui/RankBadge.ts` (`PixelIcon`):

| ID | Medalha | Ícone (`PixelGlyph`) | Como conquista |
| --- | --- | --- | --- |
| `alpha` | **Gato Alfa** | `crown` | 1º lugar no pódio Multiplayer |
| `muralha` | **Muralha da Casa** | `shield` | Prêmio Surpresa — mais dano absorvido (< 2 desmaios) |
| `acrobata` | **Acrobata da Sala** | `jump` | Prêmio Surpresa — mais esquivas perfeitas no salto |
| `chinelo` | **Mestre do Chinelo** | `slipper` | Prêmio Surpresa — mais baratas esmagadas com chinelo |
| `intocavel` | **Intocável** | `feather` | Prêmio Surpresa — menos dano recebido sem desmaiar |
| `critico` | **Golpe de Mestre** | `spark` | Prêmio Surpresa — mais acertos críticos na noite |
| `caos` | **Agente do Caos** | `chaos` | Prêmio Surpresa — maior % de bagunça causada |

   - Cada item mostra o ícone, o nome da medalha, um subtítulo/tooltip com o critério e o **contador** (`×3`, `×1`, `×0`).
   - Medalhas com `0` ficam visualmente apagadas/acinzentadas (`is-empty`) para destacar as já conquistadas sem ocultar o que existe para desbloquear.

5. **Rodapé e estados**
   - Botão **Fechar** (`sfx: "back"`, `Esc` e clique no backdrop fecham o modal e devolvem o foco ao botão que o abriu).
   - Se os dados do amigo ainda estiverem carregando, mostra um indicador discreto de carregamento; se o amigo ainda não tiver documento de stats no Firestore, exibe o perfil zerado (*Filhote de Caixa*, `0 pts`, `0` kills/desmaios, medalhas `×0`) sem erro.

---

## 3. Card de Amigo (`src/screens/friends.ts`)

Na seção **Amigos** (amigos confirmados), cada linha (`li.friends__row`) passa a integrar o resumo de patente e a abertura do perfil:

- **Área clicável do card:** um `<button type="button" class="friends__card-btn">` com:
  - Ícone pixel art da patente em destaque (`RankIcon`, ~24–28 px).
  - **Nickname** do amigo.
  - **Nome da patente** em destaque (na cor da faixa) + status de presença (`Online`, `No lobby`, `Em partida`, `Offline`).
- **Ação de remover:** o botão **Remover** permanece fora do `<button>` do card (irmão dentro da `li.friends__row`) para não disparar a abertura do modal ao remover um amigo.
- **Ao clicar no card:** abre o **Modal de Detalhes do Jogador** com as informações completas daquele amigo (patentes Solo/Multi, barra de pontuação, kills, desmaios e medalhas).
- **Pedidos recebidos, pedidos enviados e convites:** mantêm o layout atual (apenas amigos confirmados têm permissão de leitura do perfil de stats).

---

## 4. Persistência no Firestore e Regras de Segurança

### Estrutura do documento

Caminho: `users/{uid}/stats/summary`

```ts
export interface PlayerMedals {
  alpha: number;
  muralha: number;
  acrobata: number;
  chinelo: number;
  intocavel: number;
  critico: number;
  caos: number;
}

export interface PlayerStats {
  soloPoints: number;
  multiPoints: number;
  kills: number;
  faints: number;
  medals: PlayerMedals;
  updatedAt?: number;
}
```

### Regras em `firestore.rules`

Dentro de `match /users/{uid}`:

```
match /stats/summary {
  allow read: if signedInAs(uid)
    || (verified() && exists(friendPath(uid, request.auth.uid)));

  allow create: if signedInAs(uid)
    && validStatsDoc(request.resource.data);

  allow update: if signedInAs(uid)
    && validStatsDoc(request.resource.data)
    && monotonicStats(resource.data, request.resource.data);

  allow delete: if false;
}
```

Validações das regras:
- **`validStatsDoc(d)`**: exige exatamente as chaves `['soloPoints', 'multiPoints', 'kills', 'faints', 'medals', 'updatedAt']`; cada número inteiro `>= 0`; `d.medals` contendo exatamente as 7 chaves (`alpha`, `muralha`, `acrobata`, `chinelo`, `intocavel`, `critico`, `caos`), todas inteiras `>= 0`; `d.updatedAt == request.time`.
- **`monotonicStats(old, next)`**: garante que nenhum contador diminua (`next.soloPoints >= old.soloPoints`, `next.multiPoints >= old.multiPoints`, `next.kills >= old.kills`, `next.faints >= old.faints` e cada medalha `>=` ao valor anterior).

### Gravação ao fim da partida

Ao concluir uma noite em `ResultView` (`src/screens/result.ts`):
- Calcula o delta da partida para o jogador local (`myCat`):
  - `soloPoints`: ganho da fila se `solo` (`soloRankPoints(...).total`)
  - `multiPoints`: ganho da fila se `!solo` (`multiRankPoints(...).total`)
  - `kills`: `score.byCat[myCat].killed`
  - `faints`: `score.byCat[myCat].faints`
  - `medals` (apenas no multiplayer): `+1` em `alpha` se `myEntry.isAlpha`, e `+1` em cada `awardId` presente em `myEntry.awardsWon`.
- Atualiza o cache local e envia a gravação para o `PlayerStatsService` (usando transação ou `increment` + validação compatível com as regras do Firestore).
- **Migração suave da spec 024:** se o usuário autenticado ainda não tiver `users/{uid}/stats/summary` no Firestore, a criação inicial aproveita os pontos locais de `cow_rank_points_solo` e `cow_rank_points_multi` como base.
- **Modo sem Firebase / offline:** o serviço usa fallback em `localStorage` sem quebrar a tela inicial nem a tela de resultado.

---

## 5. Arquitetura e arquivos impactados

- **Novo módulo `src/stats/`:**
  - `PlayerStatsService.ts` — tipos (`PlayerStats`, `PlayerMedals`, `MatchStatsDelta`), helpers puros (`emptyStats`, `featuredRank`, `applyMatchDelta`, `MEDAL_DEFS`) e interface do serviço.
  - `FirestorePlayerStatsService.ts` — leitura/assinatura de `users/{uid}/stats/summary` (próprio e amigos) e gravação ao fim da partida.
  - `LocalPlayerStatsService.ts` — fallback em `localStorage` quando Firebase não estiver configurado.
  - `index.ts` — singleton (seguindo o padrão de `src/social/index.ts` e `src/auth/index.ts`).
- **UI e Telas:**
  - `src/ui/PlayerProfileModal.ts` — modal reutilizável de detalhes (patentes Solo/Multi, kills, desmaios e 7 medalhas).
  - `src/screens/menu.ts` — substituição de `.menu__hello` pelo botão alongado em grid `.menu__profile` + abertura do modal.
  - `src/screens/friends.ts` — exibição do resumo de patente no card do amigo + abertura do modal ao clicar no card.
  - `src/screens/result.ts` — persistência via `PlayerStatsService` (pontos, kills, desmaios e medalhas) ao concluir a partida.
  - `src/styles/screens.css` / `src/styles/components.css` — estilos do botão alongado em grid no menu, do card clicável de amigo e do modal de perfil (desktop + mobile landscape).
- **Regras e Testes:**
  - `firestore.rules` — regras para `users/{uid}/stats/summary`.
  - Testes unitários (`src/stats/*.test.ts`, `src/ui/PlayerProfileModal.test.ts`, atualização de `src/screens/result.test.ts`).
  - Testes de emulador em `tests/rules/firestore-stats.test.ts` cobrindo leitura própria, leitura por amigo, bloqueio para não-amigo, validação de schema e monotonicidade.

---

## Fora de escopo

- Tela de Ranking Global (leaderboard de todos os jogadores) e ranking ordenado entre amigos
- Validação server-side de pontuação pela API Express (`server/`)
- Histórico detalhado partida a partida
- Temporadas, reset de pontos ou recompensas cosméticas por patente

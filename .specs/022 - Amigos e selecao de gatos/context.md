# Spec 022 — Amigos e seleção de gatos

Depende das specs 003 (salas no RTDB), 010 (username), 015 (modal Jogar), 017 (sessão), 019 (som dos botões) e 021 (menu com Opções).

## Objetivo

1. **Amigos:** adicionar amigos pelo nickname (com pedido e aceite), copiar o próprio nickname para mandar a alguém e ver quem está online.
2. **Convite:** de dentro de uma sala, convidar um amigo. Ele recebe um aviso em qualquer tela (menos durante a partida) e entra direto na sala.
3. **Seleção de gatos (melhoria):** no multiplayer, o jogador **entra na sala primeiro** e escolhe o gato **depois**, numa tela de seleção ao vivo no estilo Pokémon Unite / Wild Rift. Os gatos já travados por outros aparecem bloqueados e quem confirma primeiro fica com o gato.

## Decisões validadas

| Item | Decisão |
| --- | --- |
| Amizade | **Pedido com aceite.** A envia, B aceita ou recusa, e só depois os dois aparecem na lista um do outro |
| Convite | **Aviso em qualquer tela** (menu, Dex, Amigos, `/play`, seleção, praça, treino), **menos durante a partida**. Também fica guardado na tela Amigos |
| Seleção | **Sala primeiro, gato depois.** Buscar, Criar e Código entram na sala sem gato e abrem a seleção. O `/play` do multiplayer perde os cards |
| Ordem | **Livre: quem confirma leva.** Todos escolhem ao mesmo tempo e a confirmação trava o gato para os outros |

## Amigos

### Menu principal

| Hoje | Depois |
| --- | --- |
| Jogar, Dex, Tela cheia, Opções | Jogar, Dex, **Amigos**, Tela cheia, Opções |

| Item | Dica |
| --- | --- |
| Amigos | "Adicione amigos e convide para a sua sala." |

O item Amigos mostra um contador (`Badge`) com os pedidos recebidos + os convites pendentes. Se não houver nenhum, o contador some.

### Tela Amigos (`/friends`)

Rota nova, protegida pelo guard como o menu.

| Bloco | Conteúdo |
| --- | --- |
| Topo | Voltar (vai para `/menu`) e o título **Amigos** |
| Seu nickname | O próprio username em destaque + botão **Copiar** (mesmo comportamento do Copiar do código da sala: "Copiado" por 1,6 s; se a área de transferência falhar, "Selecione o nickname") |
| Adicionar | Campo **Nickname do amigo** + botão **Enviar pedido** |
| Convites | Convites para salas recebidos e ainda válidos: "**gato2** chamou você para a sala KTZQ" com **Entrar** e **Recusar** |
| Pedidos recebidos | Nickname com **Aceitar** e **Recusar** |
| Pedidos enviados | Nickname com "Aguardando" e **Cancelar** |
| Amigos | Nickname, estado (**Online**, **Na sala**, **Em partida**, **Offline**) e **Remover** (pede confirmação, como o Sair da conta) |

- A lista de amigos vem em ordem: primeiro os online, depois por nickname.
- Os blocos vazios somem, menos Amigos, que mostra "Nenhum amigo ainda. Mande seu nickname para alguém."
- Teclado: ↑/↓ passam pelos itens da lista, como no menu.

### Enviar pedido

| Caso | Resposta |
| --- | --- |
| Nickname não existe | Erro no campo: "Ninguém com esse nickname." |
| O próprio nickname | "Esse é você." |
| Já é amigo | "Vocês já são amigos." |
| Já tem pedido enviado para ele | "Pedido já enviado." |
| Ele já mandou pedido para você | Aceita direto: "Agora vocês são amigos." |
| Ok | "Pedido enviado para gato2." e o pedido aparece em Pedidos enviados |

- **A busca é exata e diferencia maiúsculas** (o índice `usernames/{username}` é case-sensitive, spec 010). O campo segue a mesma validação do username (`^[a-zA-Z0-9_]{3,16}$`).
- Limite de **50 amigos** e **20 pedidos enviados pendentes** por conta, para evitar spam e manter as listas leves.

### Presença (online)

| Item | Decisão |
| --- | --- |
| Onde | RTDB `presence/{uid}`: `{ s, at }`, com `onDisconnect().remove()` (o nome `status` já é usado na sala) |
| Estados | `online` (logado em qualquer tela), `room` (na seleção ou na praça de uma sala), `match` (na partida) |
| Quem escreve | Só o próprio jogador |
| Quem lê | Qualquer usuário verificado, **um por vez** (sem listar `status/`). Não tem id de sala, só o estado |
| Offline | Sem `presence/{uid}` |

## Convite para a sala

### Quem convida

- Qualquer jogador da sala, na **seleção** ou na **praça** (multi), pelo botão **Convidar amigos** no painel da sala.
- O botão abre um `Overlay` com os amigos e o estado de cada um. **Convidar** fica habilitado só para quem está `online` (quem está em `room` ou `match` aparece com o estado e o botão desabilitado).
- Depois de convidar, o botão vira "Convidado" por 30 s (dá para convidar de novo depois).
- Sala cheia (3 jogadores): o botão Convidar amigos fica desabilitado com a dica "Sala cheia".
- Vale para salas **públicas e privadas**: o convite leva o código.

### O que o convidado vê

- Aviso (`InviteToast`) no canto, por cima da tela: "**gato2** chamou você para a sala KTZQ", com **Entrar** e **Recusar**, e um som de chip curto (`ui_invite`, no estilo Game Boy das specs 011 e 019).
- Aparece em todas as telas logadas, **menos na partida** (`/match`). Lá o convite fica guardado e o aviso aparece ao sair da partida, se o convite ainda valer.
- O aviso some sozinho depois de 15 s, mas o convite continua na tela Amigos até expirar.
- **Validade: 2 minutos.** Um convite novo do mesmo amigo substitui o anterior.
- Vários convites ao mesmo tempo: o aviso mostra o mais recente e o contador do item Amigos conta todos.

### Entrar pelo convite

| Situação do convidado | O que acontece |
| --- | --- |
| Menu, Dex, Amigos, `/play`, treino, praça solo | Entra na sala pelo código e vai para a **seleção** |
| Já está em outra sala (seleção ou praça multi) | Pede confirmação: "Sair da sala KTZQ e entrar na sala de gato2?" e, ao confirmar, sai da atual e entra |
| Sala cheia, já começou ou não existe mais | Alerta com a mensagem de hoje (`room_full`, `room_started`, `room_not_found`) e o convite é apagado |

Recusar só apaga o convite. Quem convidou não recebe aviso.

## Seleção de gatos

### Novo fluxo do multiplayer

```
Menu → Jogar → Multiplayer → /play?mode=multi
  ├─ Buscar partida ─┐
  ├─ Criar sala ─────┼─→ entra na sala SEM gato → /pick?room=<id> → confirma → /lobby?mode=multi&room=<id>&cat=<gato>
  └─ Entrar com código ┘
Convite (Entrar) ─────→ mesma entrada sem gato → /pick
```

- **Solo e Treino não mudam:** continuam escolhendo o gato em `/play` com os cards.
- **`/play?mode=multi`:** mostra só as ações (Buscar partida, Criar sala, Entrar com código), sem cards nem detalhe. O título passa a ser **Multiplayer**.
- **Entrar com código:** o botão vira "Entrar" (não diz mais o gato) e os botões "Entrar com <gato livre>" saem, porque o `character_taken` não acontece mais nessa etapa.
- **Buscar partida:** procura a sala pública aberta mais antiga com **vaga** (menos de 3 jogadores), não mais com o gato livre. O texto vira "Procurando uma sala com vaga."

### Tela de seleção (`/pick?room=<id>`)

Inspirada na seleção do Pokémon Unite / Wild Rift: todos escolhem juntos, vendo ao vivo o que os outros pegaram.

| Bloco | Conteúdo |
| --- | --- |
| Topo | **Sair da sala** (som de voltar; sai da sala e volta para `/play?mode=multi`), título **Escolha seu gato**, código da sala e **Convidar amigos** |
| Jogadores | Uma linha por jogador na sala: nickname, "(você)" e o estado: **Escolhendo…** ou o gato travado (nome + `Badge` da classe) |
| Cards | Os 3 gatos (`CharacterCard` + `SpriteAnimator`). Livre: selecionável. **Travado por outro:** desabilitado, em cinza, com "**gato2**" no lugar do "Ocupado" |
| Detalhe | O mesmo painel do `/play` (raça, bio curta, mecânica, atributos) do gato destacado |
| Ação | **Confirmar <gato>** e um relógio de **30 s** |

Regras:

- **Destaque inicial:** o último gato usado (`selectedCharacter`), se estiver livre. Se não, o primeiro livre.
- Destacar um gato é local: os outros **não** veem o destaque, só a confirmação. É assim no Unite/Wild Rift com o time adversário e evita "reserva" sem confirmar.
- **Confirmar** trava o gato no RTDB (`rooms/{id}/slots/{gato}`), e quem grava primeiro leva. Se outro travou antes: alerta "**gato2** pegou o Chico primeiro.", o card fica bloqueado e o destaque passa para o próximo livre.
- Se o gato destacado for travado por outro antes de eu confirmar, o destaque pula para o próximo livre, com o mesmo alerta.
- **Relógio de 30 s:** ao zerar, confirma o gato destacado (ou o primeiro livre). Como a sala tem no máximo 3 jogadores e 3 gatos, sempre sobra um.
- Ao confirmar: o gato vira o `selectedCharacter`, o card faz a animação `stand` e, depois de 0,8 s, vai para a praça (`/lobby?mode=multi&room=…&cat=…`).
- Teclado: ←/→ passam pelos cards livres (os travados são pulados), Enter confirma e Esc é o mesmo que Sair da sala.
- Som: destacar usa o som de foco de hoje (spec 019); confirmar toca `ui_lock` (chip curto de "travar", estilo Game Boy) e o alerta de gato perdido toca o som de erro de hoje.

### Na praça

- O **Trocar gato** (`CatPicker`) continua: só os gatos livres, e trocar tira o Pronto.
- O painel da sala (`RoomPanel`) mostra os jogadores que ainda estão escolhendo como "**gato3** — Escolhendo…" numa linha extra embaixo das 3 vagas.
- **Contagem:** só começa com pelo menos 2 jogadores **com gato**, todos prontos e **ninguém escolhendo**. Enquanto alguém escolhe, o Pronto mostra "Esperando gato3 escolher".

### Recarregar e cair

| Caso | Hoje | Depois |
| --- | --- | --- |
| Recarregar na seleção | — | `/pick` entra de novo na vaga (se ainda houver) e volta a escolher |
| Recarregar na praça | `rejoin` com o gato da URL | Igual. Se o gato tiver sido travado por outro enquanto caía, vai para `/pick` |
| Cair (fechar a aba) | `onDisconnect` libera o gato e o jogador | Libera também a **vaga** (`seats`) |

## Dados

### Firestore (amigos e convites)

```
users/{uid}/friends/{friendUid}          { username, since }
friendRequests/{fromUid}_{toUid}         { from, fromName, to, toName, createdAt }
invites/{toUid}_{fromUid}                { from, fromName, to, roomId, code, createdAt }
```

| Regra | Decisão |
| --- | --- |
| `friendRequests` | Cria quem é o `from` (id do doc = `from_to`, sem pedido para si mesmo, `to` precisa existir em `users`). Lê e apaga quem é `from` ou `to`. Sem update. Lista só com `where('to'|'from', '==', uid)` |
| Aceitar | Um **batch** de quem recebeu: cria `users/{to}/friends/{from}` e `users/{from}/friends/{to}` e apaga o pedido. A regra de `friends` aceita a escrita no amigo só se `getAfter`/`exists` mostrar o pedido `from_to` sendo apagado no mesmo batch, ou se for o próprio dono |
| `friends` | Lê só o dono. Remover apaga os dois lados (dono apaga o seu; o do outro lado só se o doc espelho existir) |
| `invites` | Cria quem é o `from`, só se `users/{to}/friends/{from}` existir. Lê e apaga `from` ou `to`. Sem update (um novo convite substitui o antigo via `set`, permitido por ser delete + create do mesmo `from`) |
| Expiração | Pelo cliente (ignora `createdAt` com mais de 2 min e apaga ao ver). Sem Cloud Functions |

O username dos amigos é copiado no doc (`username`, `fromName`), pois é fixo desde a spec 010.

### RTDB (sala e presença)

| Caminho | Mudança |
| --- | --- |
| `rooms/{id}/seats/{0,1,2}` | **Novo.** Vaga na sala (uid). Entrar na sala é pegar a primeira vaga livre, por transação. É o que limita a sala a 3 |
| `rooms/{id}/slots/{gato}` | Continua (uid), mas agora só se grava com uma **vaga** sua na sala. Escolher o gato é escrevê-lo |
| `roomPlayers/{id}/{uid}/character` | Passa a ser **opcional** (sem gato = escolhendo). Quando existir, segue a regra de hoje (bate com `slots`) |
| `rooms/{id}/status` → `starting` | Exige também que toda vaga ocupada tenha um gato (ninguém escolhendo) |
| `presence/{uid}` | **Novo.** Presença, ver acima |

`MatchService` muda de forma:

```ts
quickMatch(): Promise<JoinedRoom>              // sem gato
createRoom(): Promise<JoinedRoom>
joinByCode(code: string): Promise<JoinedRoom>
pickCharacter(room: JoinedRoom, cat: CatId): Promise<JoinedRoom>  // MatchError('character_taken', freeCats)
// JoinedRoom.character passa a ser CatId | null
```

O `changeCharacter` (praça) virou o próprio `pickCharacter`: travar e trocar são a mesma escrita.

## Estrutura

```
src/net/
├─ MatchService.ts        # contrato sem gato na entrada + pickCharacter
├─ RtdbMatchService.ts    # seats, pickCharacter, onDisconnect das vagas
├─ roomRules.ts           # contagem exige todos com gato
├─ presence.ts            # presence/{uid}: online/room/match + onDisconnect
src/social/
├─ FriendsService.ts      # contrato: pedidos, amigos, convites (ouvintes)
├─ FirestoreFriendsService.ts
├─ friendErrors.ts        # mensagens dos casos de Enviar pedido
└─ invites.ts             # validade de 2 min, ordem e o mais recente
src/screens/
├─ friends.ts             # /friends
├─ pick.ts                # /pick (seleção ao vivo)
├─ play.ts                # multi sem cards
├─ lobbyRoom.ts           # RoomPanel com "Escolhendo…" e Convidar amigos
└─ menu.ts                # item Amigos com contador
src/ui/
├─ InviteToast.ts         # aviso de convite (fora da partida)
├─ InviteFriends.ts       # overlay Convidar amigos
└─ CopyButton.ts          # Copiar (código da sala e nickname)
firestore.rules · database.rules.json
```

## Testes

- **Emulador (regras, TDD):**
  - Firestore: criar pedido só como `from`; não criar para si; aceitar cria os dois `friends` no batch; não escrever no `friends` de outro sem pedido; convite só para amigo; ler e apagar só `from`/`to`;
  - RTDB: entrar pega vaga (a escrita só passa com a vaga vazia) e a 4ª falha; `slots` exige vaga própria; dois jogadores confirmando o mesmo gato, só um grava; `starting` recusado com alguém sem gato; `presence` só o dono escreve, ninguém lista; `onDisconnect` limpa a vaga.
- **Vitest:**
  - `friendErrors`/`FriendsService` com fake: cada caso da tabela Enviar pedido, incluindo o aceite direto quando o outro já pediu;
  - `invites`: expira em 2 min, novo do mesmo amigo substitui, o mais recente primeiro;
  - `pick`: destaque inicial (último gato ou primeiro livre), pula travados com ←/→, gato perdido move o destaque, relógio de 30 s confirma;
  - `roomRules`: contagem bloqueada com alguém escolhendo; texto "Esperando gato3 escolher";
  - `InviteToast`: não aparece em `/match` e aparece ao sair; some em 15 s;
  - `CopyButton`: "Copiado" e o recurso para quando a área de transferência falha;
  - `menu`: item Amigos com contador.
- **No Chrome (emuladores, `gato1`/`gato2`/`gato3` em abas):**
  - `gato1` copia o nickname, `gato2` envia o pedido, `gato1` aceita; os dois se veem online; remover tira dos dois lados;
  - erros de Enviar pedido (não existe, você mesmo, já amigos, já enviado);
  - `gato1` cria a sala e convida `gato2`; o aviso aparece no menu de `gato2`, que entra e cai na seleção;
  - convite durante a partida só aparece depois dela; o convite expira em 2 min;
  - seleção: `gato1` e `gato2` destacam o Chico e confirmam quase juntos; só um leva e o outro recebe o alerta e muda o destaque;
  - o relógio de 30 s escolhe sozinho; a praça não deixa contar com alguém escolhendo;
  - recarregar na seleção e na praça; fechar a aba libera vaga e gato;
  - Buscar partida acha sala com vaga mesmo com o meu último gato ocupado.

## Fora de escopo

- Chat entre amigos
- Bloquear jogadores
- Busca parcial ou sem diferenciar maiúsculas de nickname
- Notificação push (fora do app aberto)
- Convite pela tela Amigos sem estar numa sala (criar sala automaticamente)
- Ordem de escolha por turnos e "banir" gato
- Ver o destaque dos outros antes da confirmação
- Party/grupo que busca partida junto

## Entregáveis

- [x] Tela Amigos com Copiar nickname, pedidos com aceite, lista com presença e Remover
- [x] Item Amigos no menu com contador
- [x] Convidar amigos da seleção e da praça; aviso de convite fora da partida, com Entrar/Recusar e validade de 2 min
- [x] Multiplayer entra na sala sem gato e abre a seleção ao vivo (quem confirma leva, 30 s)
- [x] Regras do Firestore e do RTDB com testes no emulador

# Tasks — Spec 022: Amigos e seleção de gatos

Referência: [context.md](./context.md) · depende das specs 003, 010, 015, 017, 019 e 021

Uma branch `feat/022-<fase>` por fase e um commit por task. No fim, merge em `release/022-amigos-e-selecao`.

## 0. Validação

- [x] 0.1 Respostas: amizade **com aceite**; convite com **aviso em qualquer tela, menos na partida**; **sala primeiro, gato depois**; escolha **livre, quem confirma leva**
- [ ] 0.2 Revisão deste context.md por você (pontos que propus sem perguntar: relógio de 30 s na seleção, convite válido por 2 min, limite de 50 amigos e 20 pedidos, `/play` multi sem cards, busca de nickname exata)

## 1. Sala sem gato — `feat/022-vagas`

- [ ] 1.1 Testes de regra RTDB: `seats` por transação (4º falha), `slots` exige vaga, corrida no mesmo gato, `starting` com alguém sem gato, `onDisconnect` da vaga
- [ ] 1.2 `database.rules.json`: `seats`, `character` opcional, `slots` com vaga, `starting` exige todos com gato
- [ ] 1.3 Testes de `roomRules` (contagem bloqueada com alguém escolhendo e o texto "Esperando … escolher")
- [ ] 1.4 `MatchService`/`RtdbMatchService`: entrada sem gato, `pickCharacter`, `quickMatch` por vaga, `rejoin` sem gato, limpeza das vagas

## 2. Seleção — `feat/022-selecao`

- [ ] 2.1 Testes da seleção (destaque inicial, ←/→ pulando travados, gato perdido, relógio de 30 s)
- [ ] 2.2 `src/screens/pick.ts` e rota `/pick`, com os sons `ui_lock` (chip, estilo Game Boy)
- [ ] 2.3 `/play?mode=multi` sem cards; Entrar com código sem "Entrar com <gato>"; Buscar partida por vaga
- [ ] 2.4 `RoomPanel` com "Escolhendo…" e praça indo para `/pick` quando o gato foi perdido no reload

## 3. Amigos — `feat/022-amigos`

- [ ] 3.1 Testes de regra do Firestore: `friendRequests`, aceite em batch, `friends`, `invites` só para amigo
- [ ] 3.2 `firestore.rules`
- [ ] 3.3 Testes de `FriendsService` (casos de Enviar pedido, aceite direto, remover dos dois lados, limites)
- [ ] 3.4 `FriendsService` + `FirestoreFriendsService`
- [ ] 3.5 `src/net/presence.ts` + regra `status/{uid}` (teste + código)
- [ ] 3.6 `CopyButton` (teste + código) usado no código da sala e no nickname
- [ ] 3.7 `src/screens/friends.ts` e rota `/friends`; item Amigos no menu com contador

## 4. Convites — `feat/022-convites`

- [ ] 4.1 Testes de `invites` (2 min, substituição, ordem) e do `InviteToast` (fora de `/match`, 15 s)
- [ ] 4.2 `InviteFriends` (overlay na seleção e na praça) e `InviteToast` com o som `ui_invite`
- [ ] 4.3 Entrar pelo convite: entra na sala e vai para `/pick`; confirmação quando já está em outra sala; erros de sala cheia, começada ou inexistente

## 5. Release e testes — `release/022-amigos-e-selecao`

- [ ] 5.1 Merge das branches `feat/022-*` em `release/022-amigos-e-selecao`
- [ ] 5.2 `npm test`, testes do emulador e `npm run build` sem erros
- [ ] 5.3 No Chrome (com os emuladores e `gato1`/`gato2`/`gato3`): os casos da seção Testes do `context.md`
- [ ] 5.4 Marcar os entregáveis no `context.md` e abrir o PR

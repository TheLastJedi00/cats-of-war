# Tasks — Spec 022: Amigos e seleção de gatos

Referência: [context.md](./context.md) · depende das specs 003, 010, 015, 017, 019 e 021

Uma branch `feat/022-<fase>` por fase e um commit por task. No fim, merge em `release/022-amigos-e-selecao`.

## 0. Validação

- [x] 0.1 Respostas: amizade **com aceite**; convite com **aviso em qualquer tela, menos na partida**; **sala primeiro, gato depois**; escolha **livre, quem confirma leva**
- [x] 0.2 Revisão deste context.md por você (pontos que propus sem perguntar: relógio de 30 s na seleção, convite válido por 2 min, limite de 50 amigos e 20 pedidos, `/play` multi sem cards, busca de nickname exata)

## 1. Sala sem gato — `feat/022-vagas`

- [x] 1.1 Testes de regra RTDB: `seats` por transação (4º falha), `slots` exige vaga, corrida no mesmo gato, `starting` com alguém sem gato, `onDisconnect` da vaga
- [x] 1.2 `database.rules.json`: `seats`, `character` opcional, `slots` com vaga, `starting` exige todos com gato
- [x] 1.3 Testes de `roomRules` (contagem bloqueada com alguém escolhendo e o texto "Esperando … escolher")
- [x] 1.4 `MatchService`/`RtdbMatchService`: entrada sem gato, `pickCharacter`, `quickMatch` por vaga, `rejoin` sem gato, limpeza das vagas

## 2. Seleção — `feat/022-selecao`

- [x] 2.1 Testes da seleção (destaque inicial, ←/→ pulando travados, gato perdido, relógio de 30 s)
- [x] 2.2 `src/screens/pick.ts` e rota `/pick`, com os sons `ui_lock` (chip, estilo Game Boy)
- [x] 2.3 `/play?mode=multi` sem cards; Entrar com código sem "Entrar com <gato>"; Buscar partida por vaga
- [x] 2.4 `RoomPanel` com "Escolhendo…" e praça indo para `/pick` quando o gato foi perdido no reload

## 3. Amigos — `feat/022-amigos`

- [x] 3.1 Testes de regra do Firestore: `friendRequests`, aceite em batch, `friends`, `invites` só para amigo
- [x] 3.2 `firestore.rules`
- [x] 3.3 Testes de `FriendsService` (casos de Enviar pedido, aceite direto, remover dos dois lados, limites)
- [x] 3.4 `FriendsService` + `FirestoreFriendsService`
- [x] 3.5 `src/net/presence.ts` + regra `status/{uid}` (teste + código)
- [x] 3.6 `CopyButton` (teste + código) usado no código da sala e no nickname
- [x] 3.7 `src/screens/friends.ts` e rota `/friends`; item Amigos no menu com contador

## 4. Convites — `feat/022-convites`

- [x] 4.1 Testes de `invites` (2 min, substituição, ordem) e do `InviteToast` (fora de `/match`, 15 s)
- [x] 4.2 `InviteFriends` (overlay na seleção e na praça) e `InviteToast` com o som `ui_invite`
- [x] 4.3 Entrar pelo convite: entra na sala e vai para `/pick`; confirmação quando já está em outra sala; erros de sala cheia, começada ou inexistente

## 5. Release e testes — `release/022-amigos-e-selecao`

- [x] 5.1 Merge das branches `feat/022-*` em `release/022-amigos-e-selecao`
- [x] 5.2 `npm test`, testes do emulador e `npm run build` sem erros
- [x] 5.3 No Chrome (com os emuladores e `gato1`/`gato2`): os casos da seção Testes do `context.md`. Feito em dev na 4201. Conferidos: tela Amigos com Copiar; erro "Esse é você."; pedido enviado do Gato_Um para o Gato_Dois e o contador 1 no item Amigos do Gato_Dois; aceite e os dois na lista como Online; Gato_Um cria a sala e vai para a seleção (relógio, "Escolhendo…"); Convidar amigos com o botão virando "Convidado"; o aviso aparece para o Gato_Dois e o convite também em Convites, com o Gato_Um como "Na sala"; Entrar pelo aviso leva à seleção da mesma sala; os dois destacam o Chico, o relógio do Gato_Um zera e trava o Chico, e o Gato_Dois vê o Chico em cinza com "Gato_Um", o alerta "Gato_Um pegou o Chico primeiro." e o destaque na Nezuko; na praça, o Pronto do Gato_Um mostra "Esperando Gato_Dois escolher" e o painel lista quem escolhe; Enter confirma a Nezuko; com os dois prontos a partida começa e a presença vira "Em partida"; Remover tira dos dois lados; sem erros no console. Não conferidos no navegador (cobertos por testes): convite vencido em 2 min, aviso adiado durante a partida, recarregar na seleção, fechar a aba e Buscar partida. Ajuste feito no teste: títulos dos blocos da tela Amigos estavam pequenos demais
- [x] 5.4 Marcar os entregáveis no `context.md` e abrir o PR (#25)

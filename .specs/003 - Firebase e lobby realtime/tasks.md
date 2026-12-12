# Tasks — Spec 003: Migração para o Firebase e lobby em tempo real

Referência: [context.md](./context.md)

Uma branch `feat/003-<fase>` por fase e um commit por task. No fim, merge em `release/003-firebase-lobby`.

## 1. Base do Firebase — `feat/003-firebase`

- [ ] 1.1 Instalar o SDK `firebase` e `@firebase/rules-unit-testing` (versões fixas)
- [ ] 1.2 `firebase.json`, `.firebaserc`, `firestore.rules`, `database.rules.json` e configuração dos emuladores (Auth, Firestore, Realtime Database, UI)
- [ ] 1.3 `src/firebase.ts`: `initializeApp` com as variáveis `VITE_FIREBASE_*` e conexão com os emuladores quando `VITE_USE_EMULATORS=true`
- [ ] 1.4 `VITE_AUTH_PER_TAB`: persistência por aba em dev
- [ ] 1.5 Seed do emulador com 3 contas confirmadas e script `npm run emulators`
- [ ] 1.6 Config Vitest de regras e script `npm run test:rules`
- [ ] 1.7 Atualizar `.env.example` e documentar no `README` como subir os emuladores e abrir 3 abas

## 2. Login com Firebase — `feat/003-auth`

- [ ] 2.1 Testes do `FirebaseAuthService` contra o emulador (cadastro, login, e-mail não confirmado, logout, reenvio)
- [ ] 2.2 `FirebaseAuthService` e tradução dos erros `auth/*` para PT-BR (com testes)
- [ ] 2.3 Testes das regras do Firestore para `users/{uid}`
- [ ] 2.4 Perfil `users/{uid}` criado no cadastro e `firestore.rules`
- [ ] 2.5 Tela `#/verify` com `Já confirmei` (`reload`) e callback do link do Firebase
- [ ] 2.6 Ajustar as guardas para a sessão não confirmada do Firebase (com testes)
- [ ] 2.7 Remover Supabase e modo offline: dependência, adaptadores, variáveis e textos

## 3. Regras das salas (TDD) — `feat/003-salas`

- [ ] 3.1 Testes: ocupar vaga vazia, não ocupar vaga ocupada, liberar só a própria, gato inválido
- [ ] 3.2 Testes: `players` e `pos` só do próprio integrante; leitura só para integrantes
- [ ] 3.3 Testes: códigos únicos e formato; transições de `status` (3/3 prontos, cancelar, `startsAt`)
- [ ] 3.4 Testes: tudo exige e-mail confirmado
- [ ] 3.5 `database.rules.json` passando em todos os testes

## 4. Matchmaking no cliente — `feat/003-matchmaking`

- [ ] 4.1 Interface `MatchService` e `RtdbMatchService` (buscar, criar, entrar com código, trocar gato, pronto, sair)
- [ ] 4.2 Teste de disputa: 3 clientes no emulador buscando ao mesmo tempo terminam na mesma sala com 3 gatos diferentes
- [ ] 4.3 `onDisconnect` libera a vaga e o índice (teste com o emulador)
- [ ] 4.4 Remover a busca simulada e ligar a tela multi: `Buscar partida`, `Criar sala`, `Entrar com código`
- [ ] 4.5 Erros em PT-BR no overlay e no campo, com os gatos livres

## 5. Tempo real no lobby — `feat/003-realtime`

- [ ] 5.1 Interface `RoomChannel` e `RtdbRoomChannel` (jogadores, posições, estado da sala)
- [ ] 5.2 `interpolation.ts`: buffer de ~120 ms, extrapolação curta e descarte por `seq` (testes Vitest)
- [ ] 5.3 Envio de posição: 8/s andando, 1 ao parar, 1 a cada 2 s parado
- [ ] 5.4 `RemoteCat`: sprite, nome, animação recebida e saída com fumacinha
- [ ] 5.5 Lobby multi com jogadores reais no lugar dos NPCs; recarregar volta para a sala

## 6. Mecânica do lobby — `feat/003-mecanica`

- [ ] 6.1 HUD da sala: código com `Copiar`, 3 vagas e estado de cada jogador
- [ ] 6.2 Trocar de gato no lobby com os ocupados desabilitados
- [ ] 6.3 `Pronto` / `Cancelar pronto` e contagem 3-2-1 pelo `startsAt`
- [ ] 6.4 Tela `#/match` (Partida pronta)
- [ ] 6.5 `Sair da sala` (botão e Esc)

## 7. Release e testes — `release/003-firebase-lobby`

- [ ] 7.1 Merge das branches `feat/003-*` em `release/003-firebase-lobby`
- [ ] 7.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [ ] 7.3 Chrome com emuladores e 3 abas: busca rápida junta os 3 na mesma sala
- [ ] 7.4 Chrome: criar sala, entrar com código, sala cheia e gato ocupado
- [ ] 7.5 Chrome: os 3 andando ao mesmo tempo, movimento suave e animação certa nas outras abas
- [ ] 7.6 Chrome: trocar de gato, pronto, contagem, cancelar e Partida pronta
- [ ] 7.7 Chrome: fechar uma aba libera a vaga nas outras; recarregar volta para a sala
- [ ] 7.8 Publicar as regras no projeto Cats of War e testar cadastro real com verificação de e-mail
- [ ] 7.9 Marcar os entregáveis no `context.md`

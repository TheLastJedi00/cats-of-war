# Tasks — Spec 003: Migração para o Firebase e lobby em tempo real

Referência: [context.md](./context.md)

Uma branch `feat/003-<fase>` por fase e um commit por task. No fim, merge em `release/003-firebase-lobby`.

## 1. Base do Firebase — `feat/003-firebase`

- [x] 1.1 Instalar o SDK `firebase` e `@firebase/rules-unit-testing` (versões fixas)
- [x] 1.2 `firebase.json`, `.firebaserc`, `firestore.rules`, `database.rules.json` e configuração dos emuladores (Auth, Firestore, Realtime Database, UI)
- [x] 1.3 `src/firebase.ts`: `initializeApp` com as variáveis `VITE_FIREBASE_*` e conexão com os emuladores quando `VITE_USE_EMULATORS=true`
- [x] 1.4 `VITE_AUTH_PER_TAB`: persistência por aba em dev
- [x] 1.5 Seed do emulador com 3 contas confirmadas e script `npm run emulators`
- [x] 1.6 Config Vitest de regras e script `npm run test:rules`
- [x] 1.7 Atualizar `.env.example` e documentar no `README` como subir os emuladores e abrir 3 abas

## 2. Login com Firebase — `feat/003-auth`

- [x] 2.1 Testes do `FirebaseAuthService` contra o emulador (cadastro, login, e-mail não confirmado, logout, reenvio)
- [x] 2.2 `FirebaseAuthService` e tradução dos erros `auth/*` para PT-BR (com testes)
- [x] 2.3 Testes das regras do Firestore para `users/{uid}`
- [x] 2.4 Perfil `users/{uid}` criado no cadastro e `firestore.rules`
- [x] 2.5 Tela `#/verify` com `Já confirmei` (`reload`) e callback do link do Firebase
- [x] 2.6 Ajustar as guardas para a sessão não confirmada do Firebase (com testes)
- [x] 2.7 Remover Supabase e modo offline: dependência, adaptadores, variáveis e textos

## 3. Regras das salas (TDD) — `feat/003-salas`

- [x] 3.1 Testes: ocupar vaga vazia, não ocupar vaga ocupada, liberar só a própria, gato inválido
- [x] 3.2 Testes: `players` e `pos` só do próprio integrante; leitura só para integrantes
- [x] 3.3 Testes: códigos únicos e formato; transições de `status` (3/3 prontos, cancelar, `startsAt`)
- [x] 3.4 Testes: tudo exige e-mail confirmado
- [x] 3.5 `database.rules.json` passando em todos os testes

## 4. Matchmaking no cliente — `feat/003-matchmaking`

- [x] 4.1 Interface `MatchService` e `RtdbMatchService` (buscar, criar, entrar com código, trocar gato, pronto, sair)
- [x] 4.2 Teste de disputa: 3 clientes no emulador buscando ao mesmo tempo terminam na mesma sala com 3 gatos diferentes
- [x] 4.3 `onDisconnect` libera a vaga e o índice (teste com o emulador)
- [x] 4.4 (4.4 e 4.5 no mesmo commit) Remover a busca simulada e ligar a tela multi: `Buscar partida`, `Criar sala`, `Entrar com código`
- [x] 4.5 Erros em PT-BR no overlay e no campo, com os gatos livres

## 5. Tempo real no lobby — `feat/003-realtime`

- [x] 5.1 Interface `RoomChannel` e `RtdbRoomChannel` (jogadores, posições, estado da sala)
- [x] 5.2 `interpolation.ts`: buffer de ~120 ms, extrapolação curta e descarte por `seq` (testes Vitest)
- [x] 5.3 Envio de posição: 8/s andando, 1 ao parar, 1 a cada 2 s parado
- [x] 5.4 `RemoteCat`: sprite, nome, animação recebida e saída com fumacinha
- [x] 5.5 Lobby multi com jogadores reais no lugar dos NPCs; recarregar volta para a sala

## 6. Mecânica do lobby — `feat/003-mecanica`

- [x] 6.1 HUD da sala: código com `Copiar`, 3 vagas e estado de cada jogador
- [x] 6.2 Trocar de gato no lobby com os ocupados desabilitados
- [x] 6.3 `Pronto` / `Cancelar pronto` e contagem 3-2-1 pelo `startsAt`
- [x] 6.4 Tela `#/match` (Partida pronta)
- [x] 6.5 `Sair da sala` (botão e Esc) — entrou junto com a 5.5 e a 6.2

## 7. Release e testes — `release/003-firebase-lobby`

- [x] 7.1 Merge das branches `feat/003-*` em `release/003-firebase-lobby`
- [x] 7.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [x] 7.3 Chrome com emuladores e 3 abas: busca rápida junta os 3 na mesma sala
- [x] 7.4 Chrome: criar sala, entrar com código, sala cheia e gato ocupado — sala cheia coberta pelos testes de regras (só há 3 contas de teste)
- [x] 7.5 Chrome: os 3 andando ao mesmo tempo, movimento suave e animação certa nas outras abas — testado com um gato andando por vez e os outros parados
- [x] 7.6 Chrome: trocar de gato, pronto, contagem, cancelar e Partida pronta
- [x] 7.7 Chrome: fechar uma aba libera a vaga nas outras; recarregar volta para a sala
- [ ] 7.8 Publicar as regras no projeto Cats of War e testar cadastro real com verificação de e-mail — regras publicadas e E-mail/senha ligado; falta o cadastro real (precisa de uma caixa de e-mail de verdade)
- [x] 7.9 Marcar os entregáveis no `context.md`

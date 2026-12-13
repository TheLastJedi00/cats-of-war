# Tasks — Spec 010: Username único e idempotente

Referência: [context.md](./context.md) · depende da spec 003

Uma branch `feat/010-<fase>` por fase e um commit por task. No fim, merge em `release/010-username`.

## 0. Validação

- [x] 0.1 Decisões alinhadas: único, idempotente, case-sensitive, sem espaços (`^[a-zA-Z0-9_]{3,16}$`), fixo após cadastro, login só por e-mail/senha, exibir username no lobby, migração substituindo espaços por `_` via script

## 1. Regras do Firestore e RTDB (TDD) — `feat/010-regras`

- [x] 1.1 Testes em `tests/rules/firestore-users.test.ts` para `usernames/{username}` e `users/{uid}`: criação atômica válida, formato `^[a-zA-Z0-9_]{3,16}$`, case-sensitive (`Chico` ≠ `chico`), bloqueio de duplicado, `username` imutável em `update`, bloqueio de `list`/`update`/`delete` em `usernames`, proibição de criar `users/{uid}` sem reservar `usernames/{username}`
- [x] 1.2 Atualizar `firestore.rules` com `usernames/{username}` e `users/{uid}` usando `username`
- [x] 1.3 Testes em `tests/rules/rtdb-members.test.ts` (e fixtures) para `roomPlayers/$roomId/$uid/username` validando `^[a-zA-Z0-9_]{3,16}$`
- [x] 1.4 Atualizar `scripts/build-database-rules.mjs` e gerar `database.rules.json` (`npm run rules:build`)

## 2. Validação e AuthService — `feat/010-auth`

- [x] 2.1 Testes em `src/auth/validation.test.ts` para `validateUsername` (3 a 16 chars, `a-zA-Z0-9_`, rejeita espaços, acentos e símbolos)
- [x] 2.2 Substituir `validateName` por `validateUsername` em `src/auth/validation.ts` e adicionar erro `username_taken` em `src/auth/AuthService.ts` e `src/auth/errors.ts` (com testes em `errors.test.ts`)
- [x] 2.3 Testes no emulador em `tests/auth/FirebaseAuthService.test.ts`: cadastro reserva `usernames/{username}` + `users/{uid}`, rejeita duplicado sem deixar conta órfã no Auth, case-sensitive permite `Chico` e `chico`, retry idempotente para o mesmo `uid`
- [x] 2.4 Atualizar `src/auth/FirebaseAuthService.ts` com `username`, pré-checagem, transação atômica idempotente e rollback (`deleteUser`) em condição de corrida

## 3. Rede e Lobby — `feat/010-lobby`

- [x] 3.1 Atualizar `src/net/RoomChannel.ts`, `src/net/RtdbMatchService.ts` e `src/net/RtdbRoomChannel.ts` para publicar e ler `username` em `roomPlayers`
- [x] 3.2 Atualizar testes de rede (`tests/net/*`, `tests/helpers/emulator-app.ts`, `tests/helpers/rtdb-fixtures.ts`)
- [x] 3.3 Atualizar telas (`login.ts`, `menu.ts`, `callback.ts`, `lobby.ts`, `lobbyRoom.ts`, `match.ts`, `training.ts`, `styleguide.ts`) para usar e exibir `username`

## 4. Migração e Seeds — `feat/010-migracao`

- [x] 4.1 Atualizar `scripts/test-users.mjs` (`Gato_Um`, `Gato_Dois`, `Gato_Tres`) e `scripts/seed-emulators.mjs` (semear também `users/{uid}` e `usernames/{username}` no Firestore)
- [x] 4.2 Testes da função pura de conversão de `displayName → username` (espaços → `_`, acentos, tamanho, colisão com sufixo numérico, idempotência)
- [x] 4.3 Criar `scripts/migrate-usernames.mjs` com suporte a `--dry-run` e `--emulator`

## 5. Release e testes — `release/010-username`

- [x] 5.1 Merge das branches `feat/010-*` em `release/010-username`
- [x] 5.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [ ] 5.3 Testar no Chrome (localhost 4200 + emuladores): cadastro com username válido, erro ao tentar username já em uso, diferenciação por maiúsculas/minúsculas, exibição do username no lobby com 3 abas
- [x] 5.4 Testar `scripts/migrate-usernames.mjs --emulator --dry-run` e execução real + reexecução idempotente
- [ ] 5.5 Abrir PR de `release/010-username` para `main`

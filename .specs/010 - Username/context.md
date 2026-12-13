# Spec 010 — Username único e idempotente

Depende da spec 003 (Firebase Auth, Firestore e lobby em tempo real).

## Objetivo

1. **Substituir o "Nome de jogador" (`displayName`)** por um **`username` único, idempotente, fixo e case-sensitive**, sem espaços.
2. **Garantir unicidade no Firestore** sem Cloud Functions (plano Spark), usando coleção de índice + transação atômica + regras de segurança.
3. **Exibir o `username` no lobby** (vagas da sala e rótulo do gato) e nas demais telas do app.
4. **Migrar contas existentes via script**, substituindo espaços por `_` de forma idempotente.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Formato | `^[a-zA-Z0-9_]{3,16}$` (3 a 16 caracteres; letras ASCII, números e `_`, sem espaços nem acentos) | Padrão simples de username, sem ambiguidade de espaços ou Unicode |
| Case sensitivity | **Case-sensitive** (`Chico` ≠ `chico`) | Definido na especificação; a chave do índice é o próprio `username` |
| Unicidade | Coleção `usernames/{username}` no Firestore + transação atômica com `users/{uid}` + `firestore.rules` | Garantia real de unicidade sem Cloud Functions (plano Spark) |
| Idempotência | Reservar o mesmo `username` para o mesmo `uid` (ex.: retry de rede ou reexecução do script) conclui sem erro nem duplicata | Evita estado quebrado em falhas parciais de rede |
| Imutabilidade | **Fixo** após o cadastro (não pode ser alterado pelo jogador) | Simplifica regras de segurança e evita disputa/liberação de usernames |
| Login | Continua **somente por e-mail e senha** | Evita expor mapeamento `username → email` no cliente sem backend |
| Espelho no Auth | `updateProfile(user, { displayName: username })` mantido | Permite leitura síncrona do `username` na sessão sem consulta extra ao Firestore |
| Exibição | Mostrar o `username` puro (sem `@`) no lobby, menu, partida e callback | Consistente com a UI atual |
| Migração | Script idempotente `scripts/migrate-usernames.mjs` substituindo espaços por `_` | Migra contas existentes sem exigir fluxo de onboarding extra |

## Regras de validação

- **Regex oficial:** `/^[a-zA-Z0-9_]{3,16}$/`
- **Tamanho:** mínimo 3, máximo 16 caracteres.
- **Caracteres permitidos:** `A-Z`, `a-z`, `0-9` e `_`. Sem espaços, sem acentos.
- **Mensagens no formulário (`src/auth/validation.ts`):**
  - Fora do tamanho: `"O username precisa ter de 3 a 16 caracteres."`
  - Caracteres inválidos: `"Use só letras, números e _, sem espaços."`
  - Já em uso (`username_taken`): `"Esse username já está em uso."`

## Dados e regras de segurança

### Firestore (`firestore.rules`)

```
usernames/{username}  → { uid: "<uid>", createdAt: Timestamp }
users/{uid}           → { username: "<username>", createdAt: Timestamp, lastCharacter: CatId | null }
```

- **`usernames/{username}`:**
  - `allow get: if true;` — permite verificar disponibilidade antes de criar a conta no Auth.
  - `allow list: if false;` — impede listar/enumerar todos os usernames.
  - `allow create:` exige usuário autenticado (`signedInAs(request.resource.data.uid)`), chave `{username}` válida pelo regex `^[a-zA-Z0-9_]{3,16}$`, apenas os campos `['uid', 'createdAt']`, `createdAt == request.time`, **e** `getAfter(/databases/$(database)/documents/users/$(request.auth.uid)).data.username == username`.
  - `allow update, delete: if false;` — username é fixo e nunca pode ser tomado ou apagado pelo cliente.
- **`users/{uid}`:**
  - `allow read: if signedInAs(uid);`
  - `allow create:` exige `signedInAs(uid)`, apenas `['username', 'createdAt', 'lastCharacter']` (com `username` e `createdAt` obrigatórios), `validUsername(username)`, `createdAt == request.time`, `validCharacter(lastCharacter)`, **e** `getAfter(/databases/$(database)/documents/usernames/$(request.resource.data.username)).data.uid == uid`.
  - `allow update:` exige `signedInAs(uid)`, mesmos campos permitidos, `username == resource.data.username` (**imutável**), `createdAt == resource.data.createdAt` e `validCharacter(lastCharacter)`.
  - `allow delete: if false;`

### Realtime Database (`scripts/build-database-rules.mjs` → `database.rules.json`)

- Em `roomPlayers/$roomId/$uid`, substituir o campo `name` por `username`:
  - `.validate: "newData.hasChildren(['username', 'character', 'ready', 'joinedAt'])"`
  - `username: { ".validate": "newData.isString() && newData.val().matches(/^[a-zA-Z0-9_]{3,16}$/)" }`
- `RoomPlayer` (`src/net/RoomChannel.ts`), `RtdbMatchService.ts`, `RtdbRoomChannel.ts` e `lobbyRoom.ts` passam a usar `username`.

## Fluxo de cadastro (`FirebaseAuthService.signUp`)

```
validar username ─► pré-checar usernames/{u} ─► createUserWithEmailAndPassword
                                                          │
                         ┌─── conflito (outro uid) ◄── runTransaction (usernames/{u} + users/{uid})
                         ▼                                │
                   deleteUser(user)                       ▼ (novo ou mesmo uid = idempotente)
                 retorna username_taken          updateProfile({ displayName: u })
                                                          │
                                                          ▼
                                                 sendEmailVerification
```

1. **Pré-checagem:** consulta `getDoc(doc(firestore, "usernames", username))`. Se já existir, retorna `{ ok: false, code: "username_taken" }` sem criar conta no Auth.
2. **Criação no Auth:** chama `createUserWithEmailAndPassword(auth, email, password)`.
3. **Reserva atômica e idempotente (`runTransaction`):**
   - Lê `usernames/{username}` e `users/{uid}`.
   - Se `usernames/{username}` já existe com **outro `uid`**: aborta com `username_taken`; o `catch` chama `deleteUser(user)` para não deixar conta órfã no Auth.
   - Se `usernames/{username}` já existe com o **mesmo `uid`** (idempotência): garante que `users/{uid}` existe e conclui sem erro.
   - Se não existe: grava `usernames/{username}` e `users/{uid}` na mesma transação.
4. **Espelho no Auth:** chama `updateProfile(user, { displayName: username })`.
5. **Verificação:** envia o e-mail de confirmação normalmente.

### Contrato `AuthService` (`src/auth/AuthService.ts`)

- `AuthUser`: `{ id: string; email: string; username: string }` (substitui `displayName`).
- `AuthErrorCode`: adiciona `"username_taken"`.
- `signUp(username: string, email: string, password: string): Promise<AuthResult>`.
- `FirebaseAuthService.user()` lê `u.displayName` (espelho do `username`), com fallback sanitizado a partir do e-mail caso necessário.

## Telas afetadas

- **Cadastro (`src/screens/login.ts`):**
  - Campo `"Nome de jogador"` vira `"Username"` (`name: "username"`, `autocomplete: "username"`, `maxlength: 16`, `placeholder: "gato_br"`, dica `"Único e fixo. De 3 a 16 caracteres: letras, números e _."`).
  - Usa `validateUsername`.
  - Se `signUp` retornar `username_taken`, exibe o erro diretamente no campo de username e foca nele.
- **Lobby (`src/screens/lobby.ts`, `src/screens/lobbyRoom.ts`):**
  - `RoomPanel` exibe `p.username` (e `${p.username} (você)` para o próprio jogador).
  - A cena do lobby (`LobbyScene`) exibe o `username` sobre o gato.
- **Demais telas:**
  - `src/screens/menu.ts`: `Olá, ${username}.`
  - `src/screens/callback.ts`: `Tudo certo, ${username}. Abrindo o menu.`
  - `src/screens/match.ts` e `src/screens/training.ts`: usam `auth?.user()?.username ?? "Você"`.
  - `src/screens/styleguide.ts`: exemplo atualizado para `"Username"`.

## Script de migração e seeds

### Migração de contas existentes (`scripts/migrate-usernames.mjs`)

- Suporta `--dry-run` (exibe o plano sem alterar dados) e `--emulator` (roda contra o emulador local para teste).
- Regra de transformação a partir de `displayName`:
  1. Remove espaços nas pontas e substitui sequências de espaços por `_`.
  2. Remove acentos (`normalize("NFD").replace(/[\u0300-\u036f]/g, "")`) e descarta caracteres fora de `[a-zA-Z0-9_]`.
  3. Trunca para 16 caracteres; se ficar com menos de 3, completa com `_`.
  4. Se colidir com outro `uid`, acrescenta sufixo `_2`, `_3`, … (ajustando o prefixo para caber em 16 caracteres).
- **Idempotente:**
  - Se `users/{uid}` já tiver `username` válido **e** `usernames/{username}` já apontar para `uid`, o usuário é ignorado (nenhuma escrita).
  - Pode ser executado várias vezes seguidas com o mesmo resultado.
- Atualiza `users/{uid}` (`username` no lugar de `displayName`), cria `usernames/{username}` e atualiza `displayName` no Firebase Auth.

### Contas de teste (`scripts/test-users.mjs` e `scripts/seed-emulators.mjs`)

- `TEST_USERS` atualizado para `username`: `Gato_Um`, `Gato_Dois`, `Gato_Tres`.
- `seed-emulators.mjs` cria as contas no emulador de Auth e grava `users/{uid}` e `usernames/{username}` no emulador de Firestore.

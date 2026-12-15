# Spec 026 — Login e cadastro simplificado com Google

Depende das specs 003 (Firebase), 010 (username único), 017 (sessão persistente), 021 (menu de Opções) e 022 (amigos).

> **Foco desta spec:** permitir criar conta e entrar no *Cats of War* com um clique usando a **conta Google** via Firebase Auth (`signInWithPopup`), preservando o sistema de **username único e fixo** (`usernames/{username}` + `users/{uid}`) através de um passo rápido de escolha de username apenas no primeiro acesso.

## Objetivo

1. **Reduzir atrito na entrada:** oferecer o botão **"Continuar com Google"** diretamente na tela de login, eliminando a necessidade de digitar senha e confirmar e-mail por link.
2. **Garantir compatibilidade total com o sistema social:** manter a obrigatoriedade do `username` único (`3–16` caracteres, `[a-zA-Z0-9_]`) e do documento `users/{uid}`, dos quais dependem a lista de amigos, convites, lobby e ranking.
3. **Respeitar o contrato de autenticação atual:** expandir `AuthService`, `FirebaseAuthService` e `authGuard` sem quebrar o fluxo tradicional de e-mail e senha nem os testes existentes.
4. **Dar ao jogador controle da conta:** submenu **Conta** dentro de **Opções** (spec 021) com alterar senha (ou criar senha), alterar e-mail e sincronizar com o Google.

## Decisões definidas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Posição do botão | Botão único **"Continuar com Google"** fora das abas (`Entrar` / `Criar conta`), separado por um divisor `"ou"` | Com o Google não há diferença entre entrar e criar conta; evita duplicar o botão nas duas abas |
| Fluxo OAuth | **`signInWithPopup`** (`GoogleAuthProvider`) com tratamento para popup bloqueado/fechado | Experiência direta no desktop e em navegadores móveis modernos, sem problemas de cookies de terceiros e com suporte nativo ao Firebase Auth Emulator |
| Primeiro acesso (sem username) | Novo passo rápido **`/username`** ("Escolha seu username") pré-preenchido com sugestão sanitizada do nome/e-mail Google | Preserva o username único e fixo (spec 010) e permite ao jogador escolher como quer ser encontrado pelos amigos |
| Verificação de e-mail | Dispensada para contas Google | O provedor Google já retorna `emailVerified: true` no Firebase Auth |
| Testabilidade do popup | `FirebaseAuthService` recebe por opção do construtor as funções que abrem o Google (login, reautenticação e vínculo), com popup como padrão | Popup não roda no Node; os testes de emulador usam `signInWithCredential` / `linkWithCredential` com token Google falso |
| Conta só com Google | Mostra **"Criar senha"** no lugar de "Alterar senha" | Adiciona e-mail/senha à conta (`linkWithCredential`), que passa a entrar dos dois jeitos |
| Conta já sincronizada | Mostra **"Google: sincronizado"**, sem ação | Desvincular fica fora de escopo; evita deixar a conta sem forma de entrar |
| Reautenticação | **Sempre** antes de alterar senha/e-mail ou criar senha: senha atual, ou popup do Google em conta sem senha | O Firebase exige login recente (`auth/requires-recent-login`); pedir sempre evita um segundo passo surpresa |

---

## 1. Tela de Login (`src/screens/login.ts`)

Dentro do `Panel` da tela de login, **acima ou abaixo das abas** `Entrar` / `Criar conta`, adiciona-se:

- Um botão em largura total **"Continuar com Google"** com ícone discreto do Google (SVG inline limpo) e estilo próprio que harmonize com o tema pixel-art do app.
- Um divisor visual horizontal com o texto **"ou"** separando o login social das abas de e-mail e senha.
- Área de mensagem de erro (`aria-live="polite"`) compartilhada ou própria para erros do fluxo Google.

### Comportamento ao clicar em "Continuar com Google"
1. Desabilita o botão em estado de carregamento (`"Conectando"`).
2. Chama `service.signInWithGoogle()`.
3. **Se `ok: true`:**
   - Se `service.status() === "verified"` (usuário já tem `users/{uid}`): navega para `/menu`.
   - Se `service.status() === "needs_username"` (primeiro acesso com Google): navega para `/username`.
4. **Se `ok: false`:**
   - Se `code === "popup_closed"`: apenas reabilita o botão, sem exibir erro alarmante (o usuário fechou a janela voluntariamente).
   - Outros erros (`popup_blocked`, `account_exists_different_credential`, `network`, etc.): exibe `Alert("error", r.message)`.

---

## 2. Passo "Escolha seu username" (`src/screens/username.ts`, rota `/username`)

Exibido **apenas uma vez** quando um usuário autenticado com Google (ou qualquer conta verificada) ainda não possui documento `users/{uid}` no Firestore.

### Layout e conteúdo
- Usa o mesmo `AuthLayout` + `Panel` + `LedgeCats` da tela de login.
- Título: **"Escolha seu username"** e subtítulo curto explicando que esse será o nickname único e fixo para jogar e adicionar amigos.
- Campo `Username` (`TextField` com `maxlength: 16`, validação idêntica à spec 010: `3–16` caracteres, letras, números e `_`).
- **Sugestão inicial automática:** ao abrir a tela, o campo já vem preenchido com uma sugestão sanitizada gerada a partir do `displayName` ou do prefixo do e-mail da conta Google:
  - remove acentos (`normalize("NFD")`), substitui espaços/separadores por `_`, remove caracteres fora de `[a-zA-Z0-9_]`, colapsa `_` repetidos e corta em 16 caracteres;
  - se o resultado tiver menos de 3 caracteres, deixa o campo vazio.
- Botão principal **"Confirmar e jogar"** (`type: "submit"`, `block: true`).
- Botão secundário **"Sair e usar outra conta"** (`variant: "ghost"`, `sfx: "back"`): executa `service.signOut()` e volta para `/login`, caso o usuário tenha escolhido a conta Google errada.

### Ao confirmar
1. Valida localmente com `validateUsername(value)`.
2. Chama `service.completeProfile(value)`.
3. Internamente, `completeProfile`:
   - verifica disponibilidade em `usernames/{username}`;
   - executa `reserveUsername(uid, username)` (transação atômica que cria `usernames/{username}` e `users/{uid}`);
   - atualiza `updateProfile(user, { displayName: username })`;
   - atualiza o estado interno para `"verified"` e notifica os ouvintes (`emit()`).
4. Em caso de sucesso, navega para `/menu`.
5. Se `username_taken` ou `username_invalid`, exibe o erro inline no campo e devolve o foco para ele.

---

## 3. Estados de sessão e guardas de rota (`src/auth/`)

### Novo `AuthStatus`
```ts
export type AuthStatus = "anon" | "unverified" | "needs_username" | "verified";
```

### Como `FirebaseAuthService` determina o estado
- Sem `currentUser`: `"anon"`.
- Com `currentUser` e `!emailVerified`: `"unverified"`.
- Com `currentUser` e `emailVerified`:
  - Consulta `users/{uid}` no Firestore durante `init()`, `signIn()`, `signInWithGoogle()` e `onAuthStateChanged` (mantendo em cache o resultado por `uid` para `status()` continuar síncrono).
  - Se `users/{uid}` **existe**: `"verified"` (e `user().username` usa o `username` do documento `users/{uid}`, com fallback para `displayName`).
  - Se `users/{uid}` **não existe**: `"needs_username"`.

> **Sessão persistente (spec 017):** se o jogador autenticar com Google e fechar a aba antes de escolher o username, ao reabrir o app o `init()` carrega o `currentUser`, percebe que `users/{uid}` não existe e o `authGuard` o leva automaticamente para `/username`.

### Regras do `authGuard` (`src/auth/guard.ts`)

| Status | `homeFor(status)` | Rotas permitidas | Demais rotas |
| --- | --- | --- | --- |
| `"anon"` | `"/login"` | `/login` | redireciona para `/login` |
| `"unverified"` | `"/verify"` | `/verify`, `/login` | redireciona para `/verify` |
| `"needs_username"` | `"/username"` | `/username` | redireciona para `/username` |
| `"verified"` | `"/menu"` | todas exceto `/login`, `/verify`, `/username` | `/login`, `/verify`, `/username` → `/menu` |

*(Rotas públicas de dev `/ui`, `/sons`, `/og` e `/auth/callback` continuam liberadas.)*

### Contrato `AuthService` e erros (`src/auth/AuthService.ts`, `src/auth/errors.ts`)

Novos métodos em `AuthService`:
- `signInWithGoogle(): Promise<AuthResult>`
- `completeProfile(username: string): Promise<AuthResult>`

Novos códigos em `AuthErrorCode`:
- `popup_closed` (`auth/popup-closed-by-user`, `auth/cancelled-popup-request`): `"Login com Google cancelado."`
- `popup_blocked` (`auth/popup-blocked`): `"O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente de novo."`
- `account_exists_different_credential` (`auth/account-exists-with-different-credential`): `"Já existe uma conta com esse e-mail usando outro método. Entre com e-mail e senha."`

---

## 4. Segurança, Firebase Console e Emuladores

- **Firestore Rules (`firestore.rules`):** não precisa de alteração. O fluxo `completeProfile` reutiliza exatamente a mesma transação `reserveUsername` (`usernames/{username}` + `users/{uid}` com `signedInAs(uid)`).
- **Emuladores locais (`npm run emulators`):** o Firebase Auth Emulator suporta `GoogleAuthProvider` + `signInWithPopup` nativamente (abre a janela do emulador para selecionar ou criar um usuário Google de teste).
- **Produção (Firebase Console):**
  - Ativar o provedor **Google** em *Authentication → Sign-in method* no projeto do Firebase.
  - Conferir os domínios autorizados em *Authentication → Settings → Authorized domains* (`cats-of-war.web.app`, `cats-of-war.firebaseapp.com`, `localhost`).
- **Contas já existentes com e-mail/senha:** no comportamento padrão do Firebase Auth ("Uma conta por endereço de e-mail"), se o usuário já criou conta com o mesmo e-mail Gmail e entra com Google, o Firebase preserva o mesmo `uid`, o documento `users/{uid}` já existe e o jogador entra direto em `/menu` sem perder amigos nem ranking. Caso o projeto esteja configurado para exigir vinculação explícita, o erro `account_exists_different_credential` orienta o usuário.

---

## 5. Arquivos impactados

- **Auth:**
  - `src/auth/AuthService.ts` — `AuthStatus` (`needs_username`), novos `AuthErrorCode`, métodos `signInWithGoogle()` e `completeProfile(username)`.
  - `src/auth/FirebaseAuthService.ts` — implementação de `signInWithGoogle`, `completeProfile`, checagem/cache de `users/{uid}` no `init`/login/state change.
  - `src/auth/errors.ts` — mapeamento e mensagens PT-BR dos códigos de popup/credencial.
  - `src/auth/guard.ts` — suporte a `"needs_username"` e rota `"/username"`.
  - `src/auth/validation.ts` — função pura `suggestUsername(displayName, email)` para pré-preencher o campo na tela `/username`.
- **Telas e Rotas:**
  - `src/screens/login.ts` — botão **"Continuar com Google"** + divisor `"ou"` fora das abas.
  - `src/screens/username.ts` — nova tela `/username` ("Escolha seu username").
  - `src/main.ts` — registro da rota `"/username"`.
  - `src/styles/screens.css` / `src/styles/components.css` — estilo do botão Google, do divisor `"ou"` e dos formulários da Conta.
- **Opções → Conta:**
  - `src/ui/OptionsMenu.ts` — item **Conta** (recebe o `AuthService`).
  - `src/ui/AccountMenu.ts` — modal Conta e formulários de senha/e-mail/Google.
  - `src/screens/menu.ts` — passa o `service` para o `OptionsMenu`.
- **Testes:**
  - `src/auth/guard.test.ts` — casos de `"needs_username"` e `"/username"`.
  - `src/auth/validation.test.ts` — casos de `suggestUsername`.
  - `src/auth/errors.test.ts` — novos códigos de erro Google.
  - Testes de integração/emulador cobrindo primeiro login com Google → `needs_username` → `completeProfile` → `verified`, e login recorrente direto para `verified`.
  - Testes de emulador de `changePassword`, `createPassword`, `changeEmail` e `linkGoogle`.
  - `src/ui/OptionsMenu.test.ts` e `src/ui/AccountMenu.test.ts` — item Conta e itens conforme os provedores.

---

## 6. Submenu Conta em Opções (`src/ui/AccountMenu.ts`)

No modal **Opções** (spec 021), um novo item **"Conta"** (dica: `"Senha, e-mail e Google."`) entre **Efeitos sonoros** e **Sair da conta**, visível só quando há `AuthService`. Ele abre por cima um segundo modal **"Conta"** (modais empilhados como na spec 021), com o e-mail atual no topo e três itens no estilo `play-pick__item`, mais **Voltar** (`sfx: "back"`):

| Item | Quando aparece | Dica | Ação |
| --- | --- | --- | --- |
| **Alterar senha** | Conta com provedor senha (`password`) | "Troca a senha de entrar com e-mail." | Formulário: senha atual, nova senha, confirmar nova senha |
| **Criar senha** | Conta só com Google | "Para entrar também com e-mail e senha." | Formulário: nova senha e confirmar; reautentica pelo popup do Google ao enviar |
| **Alterar e-mail** | Sempre | e-mail atual | Formulário: novo e-mail + senha atual (ou popup do Google em conta sem senha) |
| **Sincronizar com o Google** | Conta sem provedor Google | "Entrar com um clique pelo Google." | `linkWithPopup` com `GoogleAuthProvider` |
| **Google: sincronizado** | Conta com provedor Google | e-mail da conta Google | Desabilitado, sem ação |

Os formulários abrem num terceiro modal (ou trocando o conteúdo do modal Conta), com validação de `validatePassword(v, true)` / `validateEmail`, erro em `aria-live="polite"`, botão principal em estado de carregamento e **Voltar** para o modal Conta.

### Comportamento
- **Alterar senha:** `reauthenticateWithCredential(EmailAuthProvider.credential(email, atual))` → `updatePassword`. Sucesso: `Alert("success", "Senha alterada.")` e volta ao modal Conta.
- **Criar senha:** reautentica com Google → `linkWithCredential(user, EmailAuthProvider.credential(email, nova))`. Sucesso: o item vira **Alterar senha**.
- **Alterar e-mail:** reautentica → `verifyBeforeUpdateEmail(user, novo)`. Sucesso: mensagem *"Enviamos um link para {novo}. O e-mail muda quando você confirmar."*. Ao confirmar, o Firebase encerra as sessões; o jogador cai no login com o aviso de sessão expirada da spec 017 e entra com o novo e-mail.
- **Sincronizar com o Google:** `linkWithPopup`. Sucesso: o item vira **Google: sincronizado** e o jogador passa a poder usar **"Continuar com Google"** no login, mantendo `uid`, username, amigos e ranking. `popup_closed` só reabilita o item.
- Nenhum desses fluxos mexe no Firestore: o e-mail não é guardado em `users/{uid}`, então as regras não mudam.

### Contrato (`AuthService`)
- `providers(): { password: boolean; google: boolean }` — síncrono, a partir de `currentUser.providerData`.
- `changePassword(current: string, next: string): Promise<AuthResult>`
- `createPassword(next: string): Promise<AuthResult>`
- `changeEmail(newEmail: string, currentPassword?: string): Promise<AuthResult>` — sem senha, reautentica pelo Google.
- `linkGoogle(): Promise<AuthResult>` — `auth/provider-already-linked` conta como sucesso.
- Chamam `emit()` ao concluir, para o modal Conta atualizar os itens.

Novos códigos em `AuthErrorCode`:
- `credential_already_in_use` (`auth/credential-already-in-use`): `"Essa conta Google já está ligada a outro jogador."`
- `requires_recent_login` (`auth/requires-recent-login`): `"Por segurança, confirme sua identidade de novo."`
- `wrong_password` (`auth/wrong-password`, `auth/invalid-credential` na reautenticação): `"Senha atual incorreta."`
- `auth/email-already-in-use` reaproveita `user_already_exists`.

---

## Fora de escopo

- Login nativo com Google no APK Android / Capacitor (spec 004)
- Outros provedores sociais (Apple, GitHub, Discord)
- Desvincular o Google (ou a senha) da conta
- Excluir a conta
- Importar foto de perfil do Google como avatar
- Alteração de username após criado (mantém-se fixo conforme spec 010)

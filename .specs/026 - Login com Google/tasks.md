# Tasks — Spec 026: Login e cadastro simplificado com Google

Referência: [context.md](./context.md) · depende das specs 003, 010, 017, 021 e 022

Uma branch `feat/026-<fase>` por fase e um commit por task. No fim, merge em `release/026-login-google`.

## 0. Validação

- [x] 0.1 Decisões: botão único **"Continuar com Google"** fora das abas, com divisor **"ou"**; fluxo **`signInWithPopup`**; primeiro acesso sem `users/{uid}` → novo status **`needs_username`** e tela **`/username`** com sugestão sanitizada; contas Google dispensam verificação de e-mail; `firestore.rules` sem alteração (reusa `reserveUsername`)
- [x] 0.2 Decisão de testabilidade: `FirebaseAuthService` recebe por opção do construtor as funções que abrem o Google (login, reautenticação e vínculo; padrão por popup), para os testes de emulador usarem `signInWithCredential` / `linkWithCredential` com token Google falso, já que popup não roda no Node
- [x] 0.3 Decisões do submenu **Conta** em Opções: conta só com Google vê **Criar senha**; conta sincronizada vê **Google: sincronizado** sem desvincular; sempre reautenticar (senha atual ou popup do Google) antes de alterar senha/e-mail ou criar senha; e-mail troca por `verifyBeforeUpdateEmail`
- [x] 0.4 Revisão deste `tasks.md` por você (aprovado no comando Executar)

## 1. Contrato, guarda e funções puras — `feat/026-auth-contrato`

- [x] 1.1 `src/auth/AuthService.ts`: `AuthStatus` com `"needs_username"`; `AuthErrorCode` com `popup_closed`, `popup_blocked`, `account_exists_different_credential`, `credential_already_in_use`, `requires_recent_login` e `wrong_password`; assinaturas `signInWithGoogle`, `completeProfile`, `providers`, `changePassword`, `createPassword`, `changeEmail` e `linkGoogle`
- [x] 1.2 `src/auth/errors.test.ts` → `src/auth/errors.ts`: mapear `auth/popup-closed-by-user` e `auth/cancelled-popup-request` → `popup_closed`, `auth/popup-blocked` → `popup_blocked`, `auth/account-exists-with-different-credential` → `account_exists_different_credential`, `auth/credential-already-in-use` → `credential_already_in_use`, `auth/requires-recent-login` → `requires_recent_login`, `auth/wrong-password` → `wrong_password`, com as mensagens PT-BR do `context.md` (o `invalid-credential` da reautenticação vira `wrong_password` no adaptador, não no mapeamento global)
- [x] 1.3 `src/auth/guard.test.ts` → `src/auth/guard.ts`: `homeFor("needs_username") === "/username"`; `needs_username` só abre `/username` (demais → `/username`); `verified` em `/username` → `/menu`; `anon`/`unverified` em `/username` → sua home; rotas de dev e `/auth/callback` seguem liberadas
- [x] 1.4 `src/auth/validation.test.ts` → `src/auth/validation.ts`: `suggestUsername(displayName, email)` (usa `displayName`, senão o prefixo do e-mail; remove acentos, separadores → `_`, tira o que não é `[a-zA-Z0-9_]`, colapsa `_` repetidos, corta em 16; menos de 3 caracteres → `""`; o resultado sempre passa em `validateUsername` ou é vazio)
- [x] 1.5 `src/screens/callback.ts` e `src/screens/verify.ts`: depois do `reload()`, navegar para `homeFor(status)` em vez de comparar só com `"verified"`, para cobrir conta verificada ainda sem `users/{uid}`

## 2. Adaptador Firebase — `feat/026-google-auth`

- [x] 2.1 Testes de emulador (TDD) em `tests/auth/GoogleAuth.test.ts`: primeiro login Google → `status() === "needs_username"` e `user()` sem username; `completeProfile` com username livre → `"verified"`, cria `usernames/{username}` e `users/{uid}`, atualiza `displayName` e chama `onChange`; `completeProfile` com username ocupado → `username_taken` e status continua `needs_username`; username inválido → `username_invalid`; login Google recorrente → direto `"verified"` com `user().username` vindo de `users/{uid}`; sessão restaurada por `init()` sem `users/{uid}` → `needs_username` (spec 017); conta de e-mail/senha antiga continua `verified`; erro do popup mapeado (`popup_closed`)
- [x] 2.2 `src/auth/FirebaseAuthService.ts`: cache por `uid` da existência/username de `users/{uid}`, preenchido em `init()`, `signIn()`, `signInWithGoogle()`, `reload()` e `onAuthStateChanged` (limpo no `signOut`), mantendo `status()` e `user()` síncronos; `status()` devolve `needs_username` para conta verificada sem documento
- [x] 2.3 `src/auth/FirebaseAuthService.ts`: `signInWithGoogle()` (função de login injetável da 0.2, carrega o perfil antes de responder) e `completeProfile(username)` (valida, reutiliza `reserveUsername`, `updateProfile`, atualiza o cache e `emit()`), até os testes da 2.1 passarem
- [x] 2.4 Conferir os consumidores de `status()` (`src/social/index.ts`, `src/stats/index.ts`, `src/main.ts`): `needs_username` é tratado como sem conta social (sem amigos/stats até escolher o username) e o guard re-renderiza a rota quando o status muda

## 3. Telas — `feat/026-telas`

- [x] 3.1 `src/screens/login.ts` + `src/styles/screens.css`: botão em largura total **"Continuar com Google"** (SVG inline do "G"), divisor **"ou"** fora das abas, estado `"Conectando"`, erro em área `aria-live="polite"`; `ok` → `homeFor(service.status())`; `popup_closed` só reabilita o botão; demais erros em `Alert("error", …)`; layout conferido no celular deitado
- [x] 3.2 `src/screens/username.ts` + rota `"/username"` em `src/main.ts`: `AuthLayout` + `Panel` + `LedgeCats`, título "Escolha seu username" e subtítulo, `TextField` (`maxlength: 16`) pré-preenchido com `suggestUsername`, **"Confirmar e jogar"** (submit) → `/menu`, erro inline com foco de volta no campo em `username_taken`/`username_invalid`, **"Sair e usar outra conta"** (`ghost`, `sfx: "back"`) → `signOut()` + `/login`

## 4. Opções → Conta — `feat/026-conta`

- [x] 4.1 Testes de emulador (TDD) em `tests/auth/AccountSettings.test.ts`: `providers()` de conta com senha, só Google e ambas; `changePassword` com senha certa (entra com a nova, não com a antiga) e errada (`wrong_password`); `createPassword` em conta só Google → `providers().password` e login por e-mail/senha; `changeEmail` envia `VERIFY_AND_CHANGE_EMAIL` para o novo e-mail e, ao aplicar o código, o login passa a ser pelo novo; e-mail já usado → `user_already_exists`; `linkGoogle` em conta de senha → `providers().google` e o mesmo `uid` ao entrar com Google; Google já ligado a outro `uid` → `credential_already_in_use`; `provider-already-linked` → `ok`; cada sucesso chama `onChange`
- [x] 4.2 `src/auth/FirebaseAuthService.ts`: `providers`, `changePassword`, `createPassword`, `changeEmail` e `linkGoogle` (reautenticação sempre antes de senha/e-mail; funções de popup injetáveis da 0.2), até os testes da 4.1 passarem
- [x] 4.3 `src/ui/AccountMenu.ts` + `AccountMenu.test.ts`: modal **Conta** empilhado sobre Opções com e-mail atual, **Alterar senha** ou **Criar senha**, **Alterar e-mail**, **Sincronizar com o Google** ou **Google: sincronizado** (desabilitado), conforme `providers()` e atualizado pelo `onChange`; formulários com validação local, carregamento, erro `aria-live`, mensagens de sucesso do `context.md` e **Voltar** (`sfx: "back"`); `popup_closed` sem erro; Esc/backdrop fecham só o modal de cima e o foco volta para quem abriu; ↑/↓ como no Opções
- [x] 4.4 `src/ui/OptionsMenu.ts` + `OptionsMenu.test.ts` + `src/screens/menu.ts`: item **Conta** ("Senha, e-mail e Google.") entre Efeitos sonoros e Sair da conta, escondido sem `AuthService`; o menu passa o `service`; estilos em `src/styles/components.css` (desktop e celular deitado)

## 5. Release e testes — `release/026-login-google`

- [x] 5.1 Merge das branches `feat/026-*` em `release/026-login-google`
- [x] 5.2 Rodar `npm test` (82 arquivos / 728 testes), `npm run test:rules` (`tests/rules` + `tests/net` + `tests/auth`: 21 arquivos / 291 testes) e `npm run build` sem erros
- [x] 5.3 No Chrome (`localhost:4201` com emuladores; a janela do Google foi aberta de verdade e, no resto do fluxo, trocada por credencial Google de teste do emulador): primeiro login Google pelo popup do emulador → `/username` com sugestão → `/menu`; fechar a aba antes de escolher e reabrir → volta para `/username`; "Sair e usar outra conta"; login Google recorrente direto no `/menu`; fechar o popup sem erro na tela; login com e-mail/senha (`gato1`) sem mudança; amigos e perfil de ranking funcionando para a conta Google; celular deitado
- [x] 5.4 No Chrome, Opções → Conta: `gato1` altera a senha e sincroniza com o Google (depois entra pelo botão Google com os mesmos amigos); conta só Google cria senha e entra por e-mail/senha; alterar e-mail com o link do emulador (UI `:4000`) e novo login pelo e-mail novo
- [x] 5.5 Abrir o PR contra a `main` (#31), lembrando no topo o passo manual de produção (feito por você): ativar o provedor **Google** em *Authentication → Sign-in method* e conferir os *Authorized domains*

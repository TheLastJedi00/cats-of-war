# Spec 023 — API Express na Vercel

Depende das specs 003 (Firebase Auth, Firestore e RTDB) e 010 (username).

## Objetivo

1. **Preparar o terreno de backend** para escritas fora de tempo real (ranking, histórico, patentes) sem sair do plano Spark do Firebase (sem Cloud Functions).
2. **Criar uma API simples em Express** na subpasta `server/` do mesmo repositório, isolada do build do front-end.
3. **Publicar na Vercel** como projeto independente (`cats-of-war-api`), com o `FIREBASE_SERVICE_ACCOUNT` configurado como variável de ambiente.
4. **Conectar o front-end à API** por meio de `VITE_API_URL` e de um cliente HTTP que envia automaticamente o **Firebase ID Token** do jogador autenticado.

```
Front (Vite / Firebase Hosting / APK)
   │  Authorization: Bearer <Firebase ID Token>
   ▼
API Express na Vercel (server/ → cats-of-war-api)
   │  Firebase Admin SDK (FIREBASE_SERVICE_ACCOUNT)
   ▼
Firebase (Auth · Firestore · Realtime Database)
```

## Decisões validadas

| Item | Decisão | Motivo |
| --- | --- | --- |
| Framework | **Express** (TypeScript, ESM) | Clássico, conhecido e suportado nativamente na Vercel |
| Localização | Subpasta **`server/`** neste mesmo repositório, com `package.json` e `tsconfig.json` próprios | Versionado junto com o jogo sem misturar `firebase-admin` no bundle do front |
| Projeto Vercel | **`cats-of-war-api`** (escopo `leno/cats-of-war-api`, já criado vazio) | Deploy independente do Firebase Hosting |
| Porta local (dev) | **`localhost:3000`** | Regra do projeto (`RULES.md`: backend na 3000, front na 4200) |
| Credenciais | `FIREBASE_SERVICE_ACCOUNT` (JSON) e `FIREBASE_DATABASE_URL` nas variáveis de ambiente da Vercel (marcando a service account como *sensitive*) | Mantém segredos fora do git; em dev local também aceita emuladores (`FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`) |
| Autenticação | Middleware `requireAuth` valida `Authorization: Bearer <idToken>` via `firebase-admin/auth` e exige `email_verified == true` | Mesmo critério de segurança das regras do Firestore e RTDB |
| CORS | Lista explícita de origens permitidas (`localhost:4200`, `cats-of-war.web.app`, `cats-of-war.firebaseapp.com`, Capacitor e extra via `ALLOWED_ORIGINS`) | Bloqueia origens desconhecidas mantendo web, dev e APK funcionando |
| TDD | Suíte de testes do backend (Vitest + Supertest) escrita **antes** da implementação | Regra do projeto (`RULES.md`) |

## Rotas iniciais

Esta spec entrega a fundação mínima verificável de ponta a ponta (sem rotas de ranking ainda):

| Método | Rota | Auth | Resposta |
| --- | --- | --- | --- |
| `GET` | `/health` (e `/api/health`) | Pública | `200 { ok: true, service: "cats-of-war-api", firebaseConfigured: boolean, time: string }` |
| `GET` | `/api/me` | `requireAuth` | `200 { ok: true, user: { uid, email } }` |

### Códigos de erro padrão

| HTTP | Corpo | Quando |
| --- | --- | --- |
| `401` | `{ error: "missing_token" }` | Sem header `Authorization: Bearer …` |
| `401` | `{ error: "invalid_token" }` | Token expirado, malformado ou inválido |
| `403` | `{ error: "email_not_verified" }` | Conta sem e-mail confirmado |
| `404` | `{ error: "not_found" }` | Rota inexistente |
| `500` | `{ error: "internal_error" }` | Erro inesperado no handler |

## Configuração na Vercel

- **`server/vercel.json`:** reescreve `/(.*)` para `/api` (`server/api/index.ts` exporta `default app`).
- **Variáveis de ambiente no projeto `cats-of-war-api`:**
  - `FIREBASE_SERVICE_ACCOUNT` (*sensitive* em `production` e `preview`; também em `development`): conteúdo JSON da service account hoje presente em `.env.local`.
  - `FIREBASE_DATABASE_URL`: mesma URL de `VITE_FIREBASE_DATABASE_URL`.
- **`.gitignore`:** adicionar `.vercel/` na raiz para não versionar metadados locais de link da Vercel.

## Integração no front-end

- **Variável de ambiente:** `VITE_API_URL` adicionada ao `.env.example` e preenchida no `.env.local` apontando para a API (em dev local `http://localhost:3000`, ou a URL pública `https://cats-of-war-api.vercel.app` conforme o ambiente).
- **Cliente HTTP (`src/net/apiClient.ts`):**
  - Lê `import.meta.env.VITE_API_URL` (remove barra final).
  - Função `apiFetch<T>(path, options)`:
    - Quando `auth: true`, obtém `getIdToken()` do usuário logado no Firebase Auth e envia `Authorization: Bearer <token>`.
    - Trata resposta JSON e lança erro tipado (`ApiError` com `status` e `code`) em caso de falha ou falta de `VITE_API_URL`.
  - Helper `checkApiHealth()` para testar conectividade com `/api/health`.
- **Sem mudança visual nas telas** nesta spec: o cliente fica pronto e testado para a Spec 024 (pontuação e ranking) consumir.

## Estrutura nova

```
server/
├─ package.json              # express, cors, firebase-admin, vitest, supertest, tsx, typescript
├─ tsconfig.json             # isolado do tsconfig da raiz
├─ vercel.json               # rewrite /(.*) -> /api
├─ api/
│  └─ index.ts               # entrypoint serverless da Vercel (export default app)
├─ src/
│  ├─ app.ts                 # Express app, CORS, rotas /health, /api/health, /api/me, 404/500
│  ├─ auth.ts                # middleware requireAuth (Bearer token + email_verified)
│  ├─ firebase.ts            # inicialização singleton do firebase-admin (service account ou emulador)
│  └─ dev.ts                 # servidor local na porta 3000
└─ tests/
   ├─ app.test.ts            # testes de /health, /api/me, CORS, 404 (TDD)
   └─ auth.test.ts           # testes de token ausente, inválido, não verificado e válido (TDD)

src/net/
├─ apiClient.ts              # cliente HTTP com VITE_API_URL + Firebase ID Token
└─ apiClient.test.ts         # testes unitários do cliente HTTP (Vitest)
```

**Muda na raiz:** `.gitignore` (`.vercel/`), `.env.example` (`VITE_API_URL`).

## Testes

- **Backend (`server/`, TDD com Vitest + Supertest):**
  - `GET /health` e `GET /api/health` respondem `200` com `{ ok: true, service: "cats-of-war-api" }`;
  - `GET /api/me` sem token → `401 missing_token`;
  - `GET /api/me` com token inválido → `401 invalid_token`;
  - `GET /api/me` com e-mail não verificado → `403 email_not_verified`;
  - `GET /api/me` com token válido verificado → `200` com `uid` e `email`;
  - CORS libera `http://localhost:4200` e `https://cats-of-war.web.app` e não ecoa origem desconhecida;
  - Rota desconhecida → `404 not_found`.
- **Front-end (Vitest):**
  - `apiClient`: monta URL corretamente (com e sem `/` final), envia `Authorization: Bearer <token>` quando autenticado, propaga `ApiError` em 4xx/5xx e falha limpa quando `VITE_API_URL` não está configurada.
- **Produção / Integração (Chrome + Vercel):**
  - `GET https://<url-vercel>/api/health` retorna `ok: true` e `firebaseConfigured: true`;
  - No Chrome (front em `localhost:4200` + API em `localhost:3000` ou Vercel), chamada autenticada para `/api/me` retorna o `uid` do jogador sem erro de CORS.

## Fora de escopo

- Rotas de fechamento de partida, pontuação e leaderboard (ficam para a Spec 024 / seguinte)
- Cache de ranking na CDN da Vercel
- Cron jobs de temporada
- Alteração nas telas existentes do jogo

## Entregáveis

- [ ] Estrutura `server/` com Express + TypeScript + suíte de testes (TDD) passando
- [ ] `firebase-admin` configurado com suporte a `FIREBASE_SERVICE_ACCOUNT` e emuladores locais
- [ ] Projeto `cats-of-war-api` na Vercel configurado com `FIREBASE_SERVICE_ACCOUNT` e `FIREBASE_DATABASE_URL`
- [ ] Deploy inicial na Vercel respondendo `200` em `/api/health` com `firebaseConfigured: true`
- [ ] Front-end apontado para a API (`VITE_API_URL` + `src/net/apiClient.ts` com testes)

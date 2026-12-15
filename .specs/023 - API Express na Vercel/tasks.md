# Tasks — Spec 023: API Express na Vercel

Referência: [context.md](./context.md) · depende das specs 003 e 010

Uma branch `feat/023-<fase>` por fase e um commit por task. No fim, merge em `release/023-api-vercel`.

## 0. Validação

- [x] 0.1 Decisões: **Express** em `server/` neste mesmo repositório, projeto independente na Vercel (`cats-of-war-api`), reordenação para vir antes da Spec 024 (pontuação e patentes)
- [x] 0.2 Revisão deste `context.md` e `tasks.md` por você (porta local `3000` conforme `RULES.md`, rotas `/api/health` e `/api/me`, CORS, TDD com Vitest + Supertest)

## 1. Fundação da API (TDD) — `feat/023-api-base`

- [x] 1.1 Inicializar `server/` (`package.json`, `tsconfig.json`, `vercel.json`, `.gitignore` com `.vercel/`)
- [x] 1.2 Escrever testes do backend primeiro (`server/tests/auth.test.ts` e `server/tests/app.test.ts`) cobrindo `/health`, `/api/health`, `/api/me`, CORS, erros de token e `404`
- [x] 1.3 Implementar `server/src/firebase.ts` (singleton `firebase-admin` com `FIREBASE_SERVICE_ACCOUNT` e fallback para emuladores) e `server/src/auth.ts` (`requireAuth`)
- [x] 1.4 Implementar `server/src/app.ts`, `server/api/index.ts` e `server/src/dev.ts` (porta `3000`), garantindo todos os testes e `tsc --noEmit` passando

## 2. Deploy e variáveis na Vercel — `feat/023-vercel-deploy`

- [x] 2.1 Vincular `server/` ao projeto `leno/cats-of-war-api` na Vercel e subir `FIREBASE_SERVICE_ACCOUNT` (*sensitive*) e `FIREBASE_DATABASE_URL` nas variáveis de ambiente (`production`, `preview`, `development`)
- [x] 2.2 Publicar em produção (`vercel --prod`) e validar `GET /api/health` retornando `ok: true` e `firebaseConfigured: true` (`https://cats-of-war-api.vercel.app`)

## 3. Conexão do front-end — `feat/023-front-client`

- [x] 3.1 Adicionar `VITE_API_URL` em `.env.example` e `.env.local` (apontando para a URL da API)
- [x] 3.2 Escrever testes de `src/net/apiClient.test.ts` e implementar `src/net/apiClient.ts` (fetch com `VITE_API_URL`, envio de `Authorization: Bearer <idToken>` e `ApiError`)

## 4. Release e testes — `release/023-api-vercel`

- [x] 4.1 Merge das branches `feat/023-*` em `release/023-api-vercel`
- [x] 4.2 Rodar `npm test` (front e `server/`) e `npm run build` sem erros (625 testes front + 11 testes backend)
- [x] 4.3 Validar `/api/health`, `/api/me` (401) e CORS (`localhost:4200` e `cats-of-war.web.app`) na URL da Vercel (`https://cats-of-war-api.vercel.app`)
- [x] 4.4 Marcar entregáveis no `context.md` (pronto para push/PR)

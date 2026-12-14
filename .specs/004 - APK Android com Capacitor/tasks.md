# Tasks — Spec 004: Primeira build APK com Capacitor e controles de toque

Referência: [context.md](./context.md)

Uma branch `feat/004-<fase>` por fase e um commit por task. No fim, merge em `release/004-apk-android`.

## 1. Capacitor e build — `feat/004-capacitor`

- [x] 1.1 Instalar `@capacitor/core`, `@capacitor/cli` e `@capacitor/android` 9.2.0 (versões fixas) e criar `capacitor.config.ts`
- [x] 1.2 `npx cap add android` e versionar `android/` (com `.gitignore` do próprio Capacitor)
- [x] 1.3 `scripts/android.mjs`: achar SDK e JDK (variáveis `COW_ANDROID_HOME` / `COW_ANDROID_JAVA_HOME` ou locais padrão do Android Studio) com mensagem clara se faltar
- [x] 1.4 `scripts/build-apk.mjs` e `npm run apk`: vite build → cap sync → `assembleDebug` → `dist-apk/cats-of-war.apk`
- [x] 1.5 Orientação deitada no manifesto e `viewport-fit=cover` no `index.html`

## 2. APK de desenvolvimento — `feat/004-device`

- [ ] 2.1 Testes de `resolveFirebaseConfig` no modo `device` (host do emulador, sem sessão por aba)
- [ ] 2.2 `VITE_EMULATOR_HOST` e emuladores aceitos no modo `device`; `.env.device.example`
- [ ] 2.3 Emuladores ouvindo em `0.0.0.0` no `firebase.json`
- [ ] 2.4 Variante dev no Gradle: `applicationIdSuffix ".dev"`, nome "Cats of War Dev", HTTP liberado só para o IP do emulador e `ACCESS_LOCAL_NETWORK`
- [ ] 2.5 `npm run apk:dev` → `dist-apk/cats-of-war-dev.apk`
- [ ] 2.6 Link de verificação de e-mail sem `continueUrl` no app nativo

## 3. Controles de toque — `feat/004-toque`

- [ ] 3.1 Testes de `joystick.ts` (zona morta, raio máximo, 8 direções)
- [ ] 3.2 `joystick.ts` e `ui/Joystick.ts` (aparece no toque da metade esquerda, só em `pointer: coarse`)
- [ ] 3.3 `LobbyScene` soma teclado e joystick no mesmo `velocityFor`
- [ ] 3.4 Dica do lobby trocada em tela de toque

## 4. Telas no celular — `feat/004-mobile`

- [ ] 4.1 Áreas seguras (`env(safe-area-inset-*)`) no HUD, botões e telas
- [ ] 4.2 Login, menu e escolha de personagem cabendo em 360 px de altura, alvos de 44 px
- [ ] 4.3 Lobby compacto: painel da sala menor e ações no canto inferior direito
- [ ] 4.4 `src/native.ts`: barra de status escondida no app (`@capacitor/status-bar`)
- [ ] 4.5 Testes do mapa do botão Voltar por tela
- [ ] 4.6 Botão Voltar do Android (`@capacitor/app`) ligado em todas as telas

## 5. Ícone e splash — `feat/004-assets`

- [ ] 5.1 `scripts/make-app-assets.mjs`: PNGs de ícone e splash a partir do sprite do Chico, sem suavizar
- [ ] 5.2 `@capacitor/assets` gerando ícones e splash do Android

## 6. Release e testes — `release/004-apk-android`

- [ ] 6.1 Merge das branches `feat/004-*` em `release/004-apk-android`
- [ ] 6.2 `npm test`, `npm run test:rules` e `npm run build` sem erros
- [ ] 6.3 Chrome com emulação de celular deitado: telas, joystick e 3 jogadores (1 por toque, 2 por teclado)
- [ ] 6.4 `npm run apk` e `npm run apk:dev` sem erros; manifesto conferido com `apkanalyzer`
- [ ] 6.5 README: instalar o APK, emuladores para o celular (IP, firewall) e depuração por USB (`chrome://inspect`, `adb logcat`)
- [ ] 6.6 Marcar os entregáveis no `context.md` e abrir o PR

## 7. No aparelho — você, depois do PR

- [ ] 7.1 Instalar `cats-of-war-dev.apk` e fechar uma partida com `gato1` no celular e `gato2`/`gato3` no PC
- [ ] 7.2 Instalar `cats-of-war.apk` e testar cadastro real com verificação de e-mail
- [ ] 7.3 Sessão de depuração por USB para capturar logs dos problemas encontrados

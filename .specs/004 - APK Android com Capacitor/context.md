# Spec 004 — Primeira build APK com Capacitor e controles de toque

## Objetivo

1. **Empacotar o jogo como app Android** com Capacitor e gerar APKs que você instala à mão no celular.
2. **Integrar com o Android:** tela deitada, barra de status escondida e botão Voltar do Android. Joystick, telas no celular e áreas seguras foram para a [spec 014](../014%20-%20Mobile/context.md).
3. **Testar celular + PC juntos:** um APK de desenvolvimento joga contra os emuladores do PC pela rede Wi-Fi, com as contas `gato1/2/3`.

```
npm run apk        ─► cats-of-war.apk      (Firebase real, contas de verdade)
npm run apk:dev    ─► cats-of-war-dev.apk  (emuladores do PC pelo IP da rede local)
```

O teste no aparelho fica com você: instalar o APK à mão e, depois, uma sessão de depuração por USB para capturar logs (`chrome://inspect` e `adb logcat`). Esta spec entrega os APKs e o guia desse teste.

## Decisões

| Item | Decisão | Motivo |
| --- | --- | --- |
| Empacotador | **Capacitor 9.2.0** (`@capacitor/core`, `cli`, `android`), versões fixas | Versão atual; reaproveita o build do Vite sem mudar o app |
| Plataforma | Só **Android** | iOS exige Mac e conta Apple |
| Versão mínima | **Android 8 (Oreo, API 26) é a meta**. `minSdk` 26, o padrão do Capacitor 9 (`android/variables.gradle`) | KitKat descartado: o Capacitor não roda nele e o WebView dessa versão não executa o build do Vite |
| ID do app | `com.catsofwar.game` | Não muda depois de publicado na Play Store: **confirmar antes de publicar** |
| Projeto nativo | Pasta `android/` versionada no git | Recomendação do Capacitor; ajustes no manifesto ficam registrados |
| Build | Linha de comando (`gradlew assembleDebug`) por um script `npm run apk` | Sem abrir o Android Studio a cada build |
| Assinatura | **Debug** (chave gerada pelo Android SDK) | Basta para instalar à mão. Chave de release e AAB ficam para a spec da Play Store |
| Dois APKs | `apk` (Firebase real) e `apk:dev` (emuladores na rede local), por modo do Vite | Testar com contas de teste sem criar contas reais, e testar o fluxo real à parte |
| Ícones lado a lado | IDs diferentes: `com.catsofwar.game` e `com.catsofwar.game.dev` | Os dois APKs instalados ao mesmo tempo no celular |
| Orientação | **Deitada** (`sensorLandscape`) | O lobby e o futuro combate são horizontais |
| Tela cheia | Barra de status escondida (`@capacitor/status-bar`) + `viewport-fit=cover` com `env(safe-area-inset-*)` | Aproveitar a tela sem esconder nada atrás do notch |
| Botão Voltar | `@capacitor/app` → mesma ação do Esc / botão Voltar de cada tela; no menu, fecha o app | Comportamento esperado no Android |
| Link de verificação de e-mail | No app nativo, sem `continueUrl`: o link abre a página padrão do Firebase e, ao voltar ao app, o `reload` na volta à tela leva ao menu | `https://localhost` do app não abre no navegador do celular |
| Ícone e splash | `@capacitor/assets` a partir do sprite do Chico, ampliado sem suavizar | Identidade pixel art desde a primeira build |

## Pré-requisitos (você)

- **Android Studio 2026.1.4 ou mais novo** (exigido pelo Capacitor 9). Ele instala o JDK e o Android SDK.
  - No *SDK Manager*: **Android SDK Platform 37** e **Build-Tools** mais recentes.
  - Aceitar as licenças do SDK (`sdkmanager --licenses` ou pelo próprio Android Studio). Eu não aceito termos por você.
- No celular, permitir **instalar apps de fontes desconhecidas** para o app onde o APK for aberto.
- **Só para o `apk:dev`:**
  - celular e PC na mesma rede Wi-Fi;
  - liberar no Firewall do Windows (rede privada) as portas **9099, 8080 e 9000** dos emuladores.
- **Só para o `apk` (Firebase real):** uma conta real com e-mail confirmado (é o teste 7.8 que ficou da spec 003).

## Build e configuração

### Capacitor

- `capacitor.config.ts`: `appId`, `appName: "Cats of War"`, `webDir: "dist"`, esquema padrão `https://localhost`.
- `npm run apk`:
  1. `vite build` (modo `production`);
  2. `cap sync android`;
  3. `gradlew assembleDebug` com `JAVA_HOME` = JDK do Android Studio e `ANDROID_HOME` = SDK;
  4. copia o APK para `dist-apk/cats-of-war.apk` (pasta fora do git).
- `npm run apk:dev`: o mesmo com `vite build --mode device` e `applicationIdSuffix ".dev"` → `dist-apk/cats-of-war-dev.apk`.
- Caminhos da máquina em `.env.local`: `COW_ANDROID_HOME` e `COW_ANDROID_JAVA_HOME`. O script tenta os locais padrão do Android Studio no Windows antes de pedir as variáveis (mesmo padrão do `COW_JAVA_HOME` dos emuladores).

### Modo `device` (APK de desenvolvimento)

- **Arquivo `.env.device`** (fora do git, com modelo em `.env.device.example`):
  - `VITE_USE_EMULATORS=true`;
  - `VITE_EMULATOR_HOST=<IP do PC na rede>`.
- **`resolveFirebaseConfig`:**
  - aceita emuladores em `DEV` **ou** no modo `device`;
  - usa `VITE_EMULATOR_HOST` no lugar de `127.0.0.1`.
- **Emuladores:** `firebase.json` passa a ouvir em `0.0.0.0` para o celular alcançar o PC.
- **Rede no Android (só no APK dev):**
  - os emuladores falam HTTP, então o build dev libera tráfego sem HTTPS **só** para o IP configurado (`network_security_config`);
  - o Android 17 (API 37) exige a permissão `ACCESS_LOCAL_NETWORK` para acessar a rede local. O APK dev pede essa permissão; o de release não.
- A sessão por aba não vale no APK: o login fica salvo no aparelho (IndexedDB).

## Android

Joystick virtual, telas no celular deitado e áreas seguras estão na [spec 014](../014%20-%20Mobile/context.md).

### Botão Voltar do Android

| Tela | Voltar faz |
| --- | --- |
| Login / verificação | Fecha o app |
| Menu | Fecha o app |
| Escolha de personagem | Volta ao menu (fecha o overlay de busca, se aberto, cancelando a busca) |
| Lobby | Fecha o overlay aberto; sem overlay, `Sair da sala` |
| Partida pronta | `Voltar ao menu` |

## Ciclo de vida do app

- O app vai para segundo plano: o Realtime Database pode cair e o `onDisconnect` libera a vaga, como ao fechar uma aba.
- Ao voltar, o lobby já mostra "Você saiu da sala" com `Voltar para a sala` (spec 003). Nada novo a construir; só testar.

## Testes

- **Vitest:**
  - `resolveFirebaseConfig` no modo `device` (host do emulador, sem sessão por aba);
  - mapa do botão Voltar por tela (função pura).
- **Build:**
  - `npm run apk` e `npm run apk:dev` terminam sem erro;
  - o manifesto do APK confere: ID, orientação, permissões e a liberação de HTTP só no dev, checados com `apkanalyzer`.
- **No aparelho (você, depois):**
  1. instalar `cats-of-war-dev.apk`;
  2. entrar como `gato1`;
  3. com duas abas do PC como `gato2` e `gato3`, fechar uma partida até "Partida pronta".
  - Repetir o login com conta real no `cats-of-war.apk`.
  - Na sessão de depuração seguinte: USB, `chrome://inspect` para o console da WebView e `adb logcat`.

## Estrutura nova

```
capacitor.config.ts
android/                         # projeto nativo do Capacitor (versionado)
assets/                          # icon-only.png, icon-foreground.png, icon-background.png, splash.png, splash-dark.png
scripts/
├─ android.mjs                   # acha SDK/JDK e roda o Gradle
├─ build-apk.mjs                 # vite build → cap sync → gradle → dist-apk/
└─ make-app-assets.mjs           # gera os PNG de ícone/splash a partir do sprite
src/
└─ native.ts                     # isNative, status bar, botão Voltar
.env.device.example
dist-apk/                        # saída (fora do git)
```

## Fora de escopo

- iOS
- Play Store: AAB, chave de release, ficha da loja
- Vibração, sons e notificações
- Atualização do app sem nova build (live update)
- Login social
- Modo retrato

## Entregáveis

- [ ] Projeto Capacitor com `android/` e build pela linha de comando
- [ ] `cats-of-war.apk` (Firebase real) e `cats-of-war-dev.apk` (emuladores via Wi-Fi), instaláveis lado a lado
- [ ] Botão Voltar do Android em todas as telas
- [ ] Ícone e splash pixel art
- [ ] Guia no README: instalar o APK, rodar emuladores para o celular e depurar por USB

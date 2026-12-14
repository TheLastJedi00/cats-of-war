# Spec 004 — Primeira build APK com Capacitor e controles de toque

## Objetivo

1. **Empacotar o jogo como app Android** com Capacitor e gerar APKs que você instala à mão no celular.
2. **Deixar o jogo jogável no celular:** joystick virtual, tela deitada, áreas seguras (notch) e botão Voltar do Android.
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
| Controle de toque | **Joystick virtual** em DOM sobre o canvas, só em telas de toque (`pointer: coarse`) | Funciona igual no APK e no navegador do celular; a lógica fica testável fora do Phaser |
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

## Controles de toque

### Joystick virtual

- Aparece no canto inferior esquerdo, só em telas de toque. O primeiro toque na metade esquerda da tela posiciona a base do joystick onde o dedo encostou.
- **Lógica pura** em `src/game/joystick.ts`, com testes:
  - recebe a posição do toque e a base;
  - devolve um vetor de −1 a 1 em x e y, com zona morta de 12% e raio máximo de 56 px;
  - o vetor alimenta o mesmo `velocityFor` do teclado.
- Teclado e joystick funcionam juntos: no navegador com tela de toque, os dois servem.
- Andar devagar empurrando pouco o joystick fica **fora** desta spec: a velocidade é sempre a da Agilidade e o joystick só dá a direção (8 direções, como no teclado).

### Telas no celular deitado

- Altura útil de referência: **360 px** (celulares comuns deitados).
- **Login, menu e escolha de personagem:** sem rolagem cortando botões, alvos de toque com pelo menos 44 px e o teclado virtual sem cobrir o campo em foco.
- **Lobby:**
  - painel da sala compacto (só o código e as 3 vagas em uma linha cada);
  - `Trocar gato` e `Pronto` no canto inferior direito, longe do joystick;
  - a dica "Use WASD…" vira "Arraste no canto esquerdo para andar" em tela de toque.
- **Áreas seguras:** HUD e botões respeitam `env(safe-area-inset-*)`.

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
  - `joystick.ts` (zona morta, raio máximo, 8 direções);
  - `resolveFirebaseConfig` no modo `device` (host do emulador, sem sessão por aba);
  - mapa do botão Voltar por tela (função pura).
- **Chrome com emulação de celular** (deitado, 844×390, toque):
  - todas as telas cabem sem cortar;
  - o joystick move o gato;
  - os outros jogadores veem o movimento.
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
├─ native.ts                     # isNative, status bar, botão Voltar
├─ game/joystick.ts (+ test)
└─ ui/Joystick.ts                # DOM do joystick
.env.device.example
dist-apk/                        # saída (fora do git)
```

## Fora de escopo

- iOS
- Play Store: AAB, chave de release, ficha da loja
- Vibração, sons e notificações
- Atualização do app sem nova build (live update)
- Joystick com velocidade proporcional
- Login social
- Modo retrato

## Entregáveis

- [ ] Projeto Capacitor com `android/` e build pela linha de comando
- [ ] `cats-of-war.apk` (Firebase real) e `cats-of-war-dev.apk` (emuladores via Wi-Fi), instaláveis lado a lado
- [ ] Joystick virtual e telas ajustadas para celular deitado com áreas seguras
- [ ] Botão Voltar do Android em todas as telas
- [ ] Ícone e splash pixel art
- [ ] Guia no README: instalar o APK, rodar emuladores para o celular e depurar por USB

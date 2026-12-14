# Pendências

Trabalho começado e parado no meio. Ao retomar, apague o item daqui.

## Spec 004 — APK Android com Capacitor

- **Onde está:** branch `feat/004-capacitor` (também no GitHub). A pasta `.specs/004 - APK Android com Capacitor/` só existe nessa branch.
- **Feito:** fase 1 (Capacitor 9.2.0, projeto `android/`, `npm run apk` gerando `dist-apk/cats-of-war.apk`, app deitado, `minSdk` 26 = Android 8).
- **Próximo:** fase 2, **APK de desenvolvimento** (`feat/004-device`): `cats-of-war-dev.apk` usando os emuladores do PC pelo Wi-Fi, para jogar no celular como `gato1` contra `gato2`/`gato3` no PC. Ver `tasks.md` da spec, tarefas 2.1 a 2.6.
- **Antes de começar a fase 2:**
  - trazer a `main` atual para a `feat/004-capacitor` (ela saiu da `main` antes da spec 013, da música de batalha);
  - decidir se os emuladores ficam abertos na rede (`0.0.0.0`) sempre ou só quando pedido (por exemplo, por um comando próprio). Com `0.0.0.0`, qualquer aparelho no mesmo Wi-Fi alcança os emuladores enquanto rodam.
- **Para testar a fase 2 (você):** celular e PC no mesmo Wi-Fi e as portas 9099, 8080 e 9000 liberadas no Firewall do Windows (rede privada).
- **Depois:** fases 4 (barra de status e botão Voltar), 5 (ícone e splash), 6 (release e PR) e 7 (teste no aparelho). Joystick e telas no celular foram para a spec 014.

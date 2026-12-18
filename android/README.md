# Terminal RF — app Android

Una app que es solo un WebView a pantalla completa con TRF Web dentro. Sirve para trabajar por `http` en la LAN sin que el navegador se quede la tecla ESC.

## Qué hace
- La primera vez pide la dirección del servidor, por ejemplo `http://192.168.1.50:8000/modern`, y la guarda.
- Pantalla completa sin barras del sistema y pantalla siempre encendida. Si la barra inferior (Atrás, Inicio, Apps) reaparece por un diálogo, el teclado o un gesto, la app la vuelve a ocultar en ~1,5 s.
- **Atrás** (botón o gesto) y la tecla **ESC** física envían **ESC** a la página al soltarlas. En el host es «volver».
- **Mantener Atrás o ESC ~1 s** abre la pantalla para cambiar la dirección del servidor.
- El escáner (Zebra DataWedge en modo teclado) llega a la página como teclas normales.
- Si no conecta, muestra «Reintentar» o «Cambiar dirección».
- Funciona en Android 7.0 o superior, en cualquier marca.

**Límite de Android:** una app normal no puede impedir que la barra asome un momento al deslizar desde el borde inferior. Para bloquearla del todo hay que hacerlo desde el MDM: en Zebra con StageNow (UI Manager → ocultar la barra de navegación) o fijando la app en modo kiosco (Lock Task) como propietario del dispositivo.

No incluye la cámara para escanear (con `http` el WebView no la permite) ni el modo kiosco.

## Conseguir el APK
GitHub Actions lo compila en cada push que toque `android/`: workflow **Android APK** → artefacto **TerminalRF-apk**. También se puede lanzar a mano con «Run workflow».

Para compilarlo en local hace falta el SDK de Android:
```bash
gradle -p android assembleRelease
```

## Firma (para poder actualizar sin desinstalar)
Sin configurar nada, cada compilación se firma con una clave de depuración distinta. Así, para instalar una versión nueva **hay que desinstalar la anterior**. Para firmar siempre con la misma clave, generadla una vez en vuestro equipo:
```bash
keytool -genkeypair -v -keystore terminalrf.jks -alias terminalrf -keyalg RSA -keysize 2048 -validity 10000
```
Guardad `terminalrf.jks` fuera del repo y añadid estos secretos en GitHub (Settings → Secrets and variables → Actions):
- `ANDROID_KEYSTORE_B64`: el resultado de `base64 -w0 terminalrf.jks`.
- `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`terminalrf`) y `ANDROID_KEY_PASSWORD`.

Si perdéis la clave, la siguiente versión no se podrá instalar encima: habrá que desinstalar.

## Instalar en los terminales
Copiad el APK al terminal e instaladlo, aceptando «orígenes desconocidos». También se puede distribuir con un MDM (por ejemplo StageNow o Zebra MDM).

## Zebra DataWedge
El perfil por defecto (salida de teclado, con Enter al final) ya funciona. Si hace falta un perfil propio, asociadlo a la app `com.trfweb.terminal`.

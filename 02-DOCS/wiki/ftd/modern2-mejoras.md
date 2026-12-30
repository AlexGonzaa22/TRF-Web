# Modern2 — Mejoras mobile-first (backlog vivo)

> Documento vivo. Cada mejora se desarrolla y se va marcando ✅ al terminarse.
> Contexto: dispositivo objetivo **380×844** (RF móvil), uso con guantes,
> posible luz solar, conexión por WebSocket al backend local que puentea al
> host Telnet WMB. Mobile-first: todo se diseña primero para 380×844 y luego
> escala; nada depende de hover, teclado físico ni mouse.
>
> Estado de lo ya existente (para no reinventar): PWA fullscreen (manifest),
> wake-lock, vibración+beep en mensajes del host (RFAlert), scanner de cámara
> (rf-scanner.js), keybar con teclas rápidas (ESC/ENTER/F1-F8/list),
> tema claro/oscuro, escala de texto, modo texto crudo del terminal,
> reconexión con backoff, overlay offline.

---

## NAVEGACIÓN

### N1. Campo activo siempre visible al abrir ✅ (2026-12-18)
**Problema:** el host posiciona el cursor en un campo; si está abajo del
plegable en 380×844 (8 filas visibles), el operador ve el formulario pero no
sabe dónde escribir y el teclado táctil tapa el campo activo.
**Desarrollo:** en `render()` de modern.js, tras pinturar el snapshot, hacer
`scrollIntoView({block:"center"})` del `input.is-active` (o del primer campo
editables si no hay cursor del host). Solo scroll vertical, sin mover focus
(forzar focus abriría el teclado táctil en cada render — molesto).
**Criterio de aceptación:** con s_invent (7 filas + header), al abrir la
pantalla el campo "Almacen" queda centrado verticalmente visible.

### N2. Botón "Siguiente campo" — RECHAZADO por el usuario (2026-12-18)
El operador aclaró que **el botón "siguiente campo" es el ENTER**: en el TRF
la tecla ENTER ya cumple ese rol (el host avanza de campo). No hace falta
mecanismo local de saltar campos. Se eliminó el botón ⏭ de la keybar.
**Decisión:** el flujo de campos lo controla el host vía ENTER; la web solo
reenvía la pulsación.

### N3. Swipe entre pantallas = teclas del host ✅ (2026-12-18)
**Problema:** volver/salir exige alcanzar el botón ESC o la keybar.
**Desarrollo:** gesture horizontal (swipe) mapeado a teclas del host: swipe
derecha→izquierda = ENTER (aceptar), izquierda→derecha = ESC (volver).
Configurable en Ajustes (default ON, persistido). Solo se activa en zonas
vacías del `.m-body` (nunca sobre inputs, listas, tiles o botones), umbral
80px y movimiento mayormente horizontal. Las teclas de función del TRF son
internas del host: la web solo reenvía la pulsación, nunca las interpreta.
**Criterio de aceptación:** swipe en zona vacía dispara la tecla (log del
fakehost); swipe sobre un input NO dispara.
**Verificado:** swipe izq → `\r` (ENTER), swipe der → `^` (ESC) en el log del
fakehost; swipe corto (<80px) no envía nada. Toggle `opt-swipe` en Ajustes.

### N4. Historial de pantallas (breadcrumb) ✅ (2026-12-19)
**Problema:** en menús profundos (Principal → Entradas → Recepción → línea)
el operador pierde dónde está y cómo volver sin teclas.
**Desarrollo:** barra fina bajo el topbar (dentro de la misma fila del grid
vía `.m-topbar-wrap`, para no re-flowar las filas auto/1fr/auto de la página)
con la ruta de títulos pintados por el host (`MU#MENU PRINCIPAL` →
"MENU PRINCIPAL"; el parser ahora rellena `titleEl` con `titleFromRow`).
Mobile-first: máximo 3 peldaños visibles + "…" colapsable (tooltip con los
anteriores), una sola línea con ellipsis, `history` acotada a 12 entradas.
Tocar un peldaño anterior envía **ESC** (el host decide a dónde vuelve; la
web nunca adivina el grafo de navegación). Si el host retrocede a un título
ya visto, la ruta se trunca hasta ese punto en vez de acumular. Los títulos
de login/prompt (`login|password|clave…`) nunca entran en la ruta.
**Criterio de aceptación:** tras entrar Recepción desde el menú, la ruta
muestra "Menú › Entradas › Recepción".
**Verificado:** test E2E contra `fakehost --wmb` (login → MENU PRINCIPAL →
ENTRADAS → REC. PEDIDO → LINEA): barra oculta con <2 títulos; ruta
`MENU PRINCIPAL › ENTRADAS › REC. PEDIDO`; 4º título colapsa a "…" + 3
botones con actual `LINEA 1234567890`; altura de barra 36px (una línea) a
380×844; tap en peldaño → ESC → host vuelve y la ruta se trunca; 0 page
errors. Captura `cap_n4_crumbs.png`.

### N5. Doble tap en `<dato>` para copiar/escanear referencia — RECHAZADO (2026-12-18)
El usuario indica que no hace falta. Eliminado del backlog.

---

## COLORES / VISUAL

### C1. Modo alto contraste "luz solar" ✅ (2026-12-18, commit del día)
**Problema:** el tema oscuro actual se lava bajo luz solar de almacén; el
tema claro existe pero no está optimizado para exteriores.
**Desarrollo:** tercer tema `sun` en `:root[data-theme="sun"]`: fondo blanco
puro, texto negro máximo, acento amarillo de seguridad con borde negro 2px,
inputs con borde 3px negro. Selector de 3 opciones en Ajustes (persistido en
localStorage, ya existe la mecánica de temas).
**Criterio de aceptación:** captura a 380×844 con los 3 temas; contraste
texto/fondo ≥ 7:1 en el tema sun (verificar con herramienta, no a ojo).
**Verificado:** contraste medido — texto 21:1, muted 12.6:1, accent 13:1,
danger 7.4:1, ok 7.4:1 (todos ≥7:1). Capturas `theme_dark/light/sun.png`.

### C2. Estados de campo con color + forma (doble codificación) ✅ (2026-12-19)
**Problema:** solo el color indica "campo activo" (borde amarillo);
daltónicos o luz directa lo pierden.
**Desarrollo:** `.m-input.is-active` añade además borde grueso 3px + fondo
sutil amarillento (`color-mix` accent 10%) + marcador ▸ en la label (vía
`:has()` sobre el par/row que contiene el input activo). Errores del host
(`@` en footer): además del banner rojo, TODOS los inputs de la pantalla
reciben borde rojo 3px (`.is-error-field`) hasta el siguiente snapshot
limpio — el error es visible aunque el operador mire otra parte. Fix
requerido: `root.appendChild(body)` ahora ocurre ANTES del bucle de footer,
porque el marcado de inputs desde `ctx.root` necesita el árbol completo.
**Criterio de aceptación:** captura con el campo activo y con error del host
mostrando forma + color, no solo color.
**Verificado:** test E2E 10/10 — campo activo: borde 3px + label con ▸;
error `@Ubicacion X999 no existe`: banner `is-error-msg` + 3 inputs con
`.is-error-field` (borde 3px rojo); input válido posterior limpia el estado
(banner oculto, 0 inputs marcados). 0 page errors. Captura
`cap_c2_error.png`. `touch_audit.py` sigue pasando (62/62).

### C3. Zonas de la pantalla con jerarquía visual ✅ (2026-12-19)
**Problema:** todas las filas se ven iguales; separadores `----` del host ya
se renderizan como `hr` pero la jerarquía título/sección/campo es plana.
**Desarrollo:** (1) pares de solo lectura (`.m-pair.is-data` sin continuación)
fondo `surface-2` + radio 6px — las descripciones `<dato>` largas se leen como
zonas distintas, los inputs editables quedan sobre el fondo de la tarjeta;
(2) títulos de rango (`.m-range-title`, s_invent_info) como píldora en acento
(`color-mix` accent 18% + `accent-strong`, radius 999px, uppercase) en vez de
texto muted suelto; (3) separadores `----` (`.m-sep`) con margen vertical 8px
antes 0. Todo con tokens CSS existentes (sin colores hardcodeados).
**Criterio de aceptación:** s_entdes y s_invent_info legibles de un vistazo;
ningún color nuevo fuera de `:root`.
**Verificado:** test E2E 10/10 — s_entdes: 9 data pairs con fondo surface-2
`rgb(38,43,48)`, separadores `margin-top: 8px`, sin overflow ni errores;
s_invent_info: 2 títulos de rango como píldora inline-block (radius 999px,
fondo accent 18%). `touch_audit.py` 62/62 OK, selftest parser OK. Capturas
`cap_c3_entdes.png` / `cap_c3_inventinfo.png`.

### C4. Touch targets ≥48px reales en toda la superficie ✅ (2026-12-19)
**Problema:** la regla de 44-52px se cumple en keybar y tiles, pero los
`.m-sn-btn` (S/N) miden 44px y los `.m-list-row` 40px — por debajo del
estándar para guantes.
**Desarrollo:** `--h-input` y `--h-compact` suben a **48px** (cascada: todos
los inputs, botones estándar e icon buttons), `.m-sn-btn` 44→48, `.m-list-row`
40→48, `.m-key` 44→48, `.m-seg button` 44→48. Nuevo script
`tests/touch_audit.py`: barrido de las 62 plantillas a 380×844 que mide TODO
objetivo visible dentro de `#screen` (+ chrome: topbar/keybar/ajustes una vez)
y falla si alguno <48px. Exit 0/1 para CI.
**Criterio de aceptación:** audit script en `tests/` pasa con 0 violaciones
en las 62 plantillas.
**Verificado:** `python tests/touch_audit.py` → **ALL TEMPLATES PASS** (62/62
+ CHROME ok, 30 controles chrome sin violaciones). Layout post-cambio a
380×844 (s_invent): `scrollW=380=clientW` (sin overflow), todas las filas e
inputs a 48px exactos (sin wrap), 0 page errors. Capturas
`cap_c4_invent.png` / `cap_c4_settings.png`.

---

## FUNCIONALIDADES EXTRA

### F1. Teclado numérico contextual por tipo de dato ✅ (2026-12-19)
**Problema:** los campos de fecha/lote/cantidad abren teclado alfanumérico.
**Desarrollo:** `fieldKeyboard(token, label)` en el parser detecta el formato
por DOS señales (no solo label): (1) la **forma del valor del template** —
`  /  /    ` es una fecha dd/mm/aaaa → `inputmode="numeric"`; (2) el **label**
— fecha/caducidad/expedición → numeric; lote → `autocapitalize="characters"`;
cantidad → numeric (tabla NUMERIC_LABEL con exclusiones volcar/compl). El
placeholder `dd/mm/aaaa` solo se muestra en campos VACÍOS (un campo de fecha
prellenado lleva la forma como valor, el placeholder nunca sería visible).
Los hints numéricos obedecen el ajuste "Teclado numérico"; la capitalización
de lotes y el placeholder siempre se aplican. Exportado como
`WebTRFParser.fieldKeyboard` para tests.
**Criterio de aceptación:** campo `Fecha pedido` en s_entsel abre teclado
numérico en Android (verificar atributo `inputmode` en DOM).
**Verificado:** DOM a 380×844 — s_entsel: `Numero` y `S.Alb.Numero` →
`inputmode=numeric`; `Fecha recep.` (vacío) → numeric + placeholder
`dd/mm/aaaa`. s_regula_lot: `Lot` → `autocapitalize=characters`; `F. Caducidad`
→ numeric. Sin hints en filas de acción (Volcar/Cajas Compl). Test end-to-end:
tecleo `251217` en campo fecha prellenado → eco correcto y el host recibe
`'251217\r'` (submitMessage envía el valor entero editado, contrato 52b96b5).
9/9 checks OK, 0 page errors, selftest parser OK.

### F2. Recordatorio de sesión / auto-reconnect visible ✅ (2026-12-19)
**Problema:** el operador no sabe si el WebSocket sigue vivo hasta que algo
falla; en turno largo, una caída silenciosa cuesta minutos.
**Desarrollo:** (a) keepalive: el backend envía `{"type":"ping"}` cada 15s
(`PING_INTERVAL`, env `RF_PING_INTERVAL`) y el navegador responde `pong` —
el socket idle sobrevive a los timers NAT/proxy del móvil; (b) pulso de
tráfico: el punto verde `.m-conn-dot` brilla (`is-fresh`) cuando hay frames
del host <30s y se atenúa (opacity .45) tras ese tiempo — "vivo pero en
silencio" en vez de parecer roto; (c) vibración `[150,80,150]` al pasar a
reconnecting (el operador no mira el topbar). Semántica de estados: host
muerto (telnet EOF) → estado `error` "Sin terminal" + overlay (no tiene
sentido reintentar contra un host muerto); caída del WS con sesión viva →
`reconnecting` con backoff 1→10s.
**Criterio de aceptación:** matar el fakehost → en <2s aparece estado
reconnecting + vibración; revivirlo → reconecta solo.
**Verificado:** test /tmp/f2check.py 7/7 — connected inicial + is-fresh;
ping del backend recibido a los ~15s (capture de frames WS); kill del
fakehost → estado `error` + overlay offline visible; restart → reconecta a
`connected`; 0 page errors.

### F3. Macros de teclas por plantilla — RECHAZADO (2026-12-18)
El usuario indica que no hace falta. Eliminado del backlog.

### F4. Confirmación táctil antes de acciones irreversibles — RECHAZADO (2026-12-18)
El usuario indica que no hace falta. Eliminado del backlog.

### F5. Historial de escaneos (últimos 10) — RECHAZADO (2026-12-18)
El usuario indica que no hace falta. Eliminado del backlog.

### F6. Batería/luz: modo lectura ✅ (2026-12-19)
**Problema:** con luz baja el fondo oscuro puro cansa; no hay control de
brillo (API restrictiva) pero sí de escala.
**Desarrollo:** botón "Modo lectura" en Ajustes (grupo Pantalla): un tap fija
escala de texto 1.3 (`TEXT_SCALE_STEPS.indexOf(1.3)`) + tema claro, usando
las mismas claves localStorage que los controles individuales
(`rf_text_scale`, `rf_visual_theme`) — persiste entre sesiones y los
segmentos de Ajustes reflejan el estado al instante. Toast de confirmación.
**Criterio de aceptación:** preset de un tap deja escala 1.3 y tema claro;
persiste entre sesiones.
**Verificado:** test E2E 8/8 — tap en `#preset-reading`: theme=light,
scale=1.3, label 130%, localStorage `rf_visual_theme=light` +
`rf_text_scale=1.3`, toast visible; tras reload sigue light+1.3. 0 page
errors. Captura `cap_f6_lectura.png`.

---

## ACCESIBILIDAD Y VISUAL — ronda 2 (2026-12-25)

> Origen: re-análisis pedido por el usuario. Método: `tests/a11y_audit.py`
> (axe-core, WCAG 2.1 A/AA, 62 plantillas × 3 temas + hoja de Ajustes),
> lectura de `modern.css`/`modern.js`/`web_trf_parser.js` y capturas a
> 380×844. Línea base: **80 violaciones distintas** (69 `label`, 6
> `label-content-name-mismatch`, 3 `aria-hidden-focus`, 2 `color-contrast`).
> Cada ítem se marca ✅ con su prueba observada.

### A1. `?token=` deja la página muerta (bug) ✅ (2026-12-25)
**Problema:** `modern.js` declara `var history = []` (breadcrumb N4), que
tapa `window.history`; `getToken()` llama a `history.replaceState` → TypeError
→ nunca se llama a `connect()`. Con token de acceso en la URL la vista no
conecta.
**Desarrollo:** usar `window.history.replaceState`.
**Criterio:** abrir `/modern2?token=x` conecta, sin errores de página, y la
URL queda sin el token.
**Verificado:** `a11y_audit.py` comportamiento: `/modern2?token=x` llega a `connected`, URL sin token, 0 errores de página.

### A2. Campos sin nombre accesible + etiqueta que enfoca su campo ✅ (2026-12-25)
**Problema:** 23 inputs en 10 plantillas (rangos D/H de s_invent y
s_ubcfiltros, celdas de registro de s_entlin/s_tramer…) no tienen nombre:
un lector de pantalla dice solo "cuadro de edición". Además la etiqueta
visible es un `<span>`: tocarla no enfoca el campo.
**Desarrollo:** `createInput` siempre pone `aria-label` (etiqueta + sub
"D"/"H"; sin etiqueta: "Campo fila N"). La etiqueta de un par pasa a
`<label for>`: tocarla enfoca el campo (diana táctil mayor con guantes).
**Criterio:** regla `label` de axe = 0 en las 62 plantillas; tap en la
etiqueta enfoca su input.
**Verificado:** axe `label` 69 → 0 en 62 plantillas × 3 temas; tap en `label.m-label[for]` deja el foco en su input.

### A3. Contraste y tokens rotos ✅ (2026-12-25)
**Problema:** `.m-sub` (D/H, SGA) usa `--accent` amarillo sobre blanco en
los temas Claro y Sol: contraste 1.61 (mínimo 4.5). `.m-sn-btn` usa
`var(--border)`, token que no existe, y verdes/rojos fijos que no siguen el
tema. `.m-input[readonly]` baja la opacidad a .6 (texto ilegible sin
conexión). Separadores del breadcrumb en `--line` (casi invisibles).
**Desarrollo:** `.m-sub` → `--accent-strong`; S/N con `--line`, `--ok`,
`--danger`; readonly sin opacidad, con borde discontinuo; separadores en
`--muted`.
**Criterio:** regla `color-contrast` de axe = 0 en los 3 temas.
**Verificado:** axe `color-contrast` 2 → 0 (Claro y Sol); captura s_invent en Claro: D/H en negro.

### A4. Teclado proxy y botones A−/A+ ✅ (2026-12-25)
**Problema:** el input oculto que abre el teclado tiene `aria-hidden` pero
recibe foco (el lector de pantalla queda "en ningún sitio"). `A−`/`A+`
tienen un `aria-label` que no contiene el texto visible (falla control por
voz, WCAG 2.5.3).
**Desarrollo:** proxy con `aria-label="Teclado del terminal"` y
`tabindex=-1`, sin `aria-hidden`. A−/A+: el nombre empieza por el texto
visible.
**Criterio:** reglas `aria-hidden-focus` y `label-content-name-mismatch` = 0.
**Verificado:** axe `aria-hidden-focus` 3 → 0 y `label-content-name-mismatch` 6 → 0. El proxy vive ahora dentro de `#keybar` (landmark).

### A5. Ajustes y escáner como diálogos modales reales ✅ (2026-12-25)
**Problema:** la hoja de Ajustes es un `<aside>`: con ella abierta el foco
(Tab, lector de pantalla) se escapa al formulario de detrás, y al cerrar el
foco se pierde. El escáner no mueve el foco a «Cancelar».
**Desarrollo:** `role="dialog"` + `aria-modal`; `inert` en barra superior,
pantalla y teclas mientras está abierta; al cerrar, foco al botón que la
abrió. Escáner: foco en «Cancelar» al abrir.
**Criterio:** con Ajustes abierto, Tab nunca sale de la hoja; al cerrar,
`document.activeElement` es `#settings-open`.
**Verificado:** con Ajustes abierto `#screen` y `#keybar` están `inert` y 60 Tab no salen de la hoja; al cerrar con Escape el foco vuelve al campo activo del host (no al botón: un tap enfoca antes el botón, y con el foco en un campo el teclado físico sigue escribiendo). El contenedor pasó de `<aside>` a `<div role="dialog">` (axe `aria-allowed-role`). `.m-topbar` salió de la lista `inUi` del keydown: un botón de la barra con foco ya no se traga las teclas del host.

### A6. Anuncios para lector de pantalla ✅ (2026-12-25)
**Problema:** `<main aria-live="polite">` se repinta entero en cada
snapshot: el lector relee toda la pantalla con cada eco del host. El aviso
«Conexión perdida» no es `alert`. Las listas usan `role="listbox"` con
botones dentro (ARIA inválido).
**Desarrollo:** quitar `aria-live` de `<main>`; región `status` oculta que
anuncia solo el título cuando cambia de pantalla (el mensaje del host ya es
`role="alert"`); `#offline` → `role="alert"`; listas → `role="group"` con
nombre, fila actual con `aria-current`.
**Criterio:** `#screen` sin `aria-live`; al cambiar de título la región
contiene «Pantalla: <título>»; axe sin violaciones ARIA en listas.
**Verificado:** `#screen` sin `aria-live`; `#sr-status` = «Pantalla: <título>»; listas `role="group"`; `#offline` `role="alert"`.

### A7. Preferencias del sistema ✅ (2026-12-25)
**Problema:** en Windows «contraste alto» (`forced-colors`) el campo activo
y la fila seleccionada solo se distinguen por un fondo que el sistema
elimina. El scroll con flechas es siempre animado aunque el usuario pida
menos movimiento.
**Desarrollo:** bloque `@media (forced-colors: active)` con borde
`Highlight`; `scrollBy` instantáneo con `prefers-reduced-motion`.
**Criterio:** emulando `forced-colors`, el campo activo tiene borde de 3px
distinto del resto; con reduced-motion el scroll no anima.
**Verificado:** emulando `forced-colors: active`, solo el `.m-input.is-active` tiene `outline: solid`. El scroll sin animación con reduced-motion no tiene test (una línea, `matchMedia`).

### A8. Pulido visual de Ajustes ✅ (2026-12-25)
**Problema:** «Modo lectura· texto grande…» pegado y con estilo inline;
«Tamaño de texto» parte en dos líneas; las notas largas («Este navegador no
lee códigos…») estrechan la fila.
**Desarrollo:** notas `<small>` en su propia línea bajo la etiqueta; sin
estilos inline; etiqueta de ajuste sin partir cuando cabe.
**Criterio:** captura de Ajustes a 380×844: cada ajuste en una línea, notas
debajo.
**Verificado:** captura de Ajustes a 380×844: «Tamaño de texto» en una línea, nota de «Modo lectura» y de cámara bajo su etiqueta, sin estilos inline.

**Cierre de la ronda:** `tests/a11y_audit.py` → 0 violaciones axe (antes
80) y 0 fallos de comportamiento; `tests/touch_audit.py` → todas las dianas
≥ 48px; `tests/android_esc.js` OK en `/modern` y `/modern2`. Sin validar en
el host real ni con un lector de pantalla real (TalkBack).

**Descartado en esta ronda (con motivo):** seguir `prefers-color-scheme`
para el tema inicial — AGENTS.md fija Oscuro por defecto y la clave se
comparte con `/` y `/modern`. Enlace «saltar al contenido» — la página es
una sola pantalla sin navegación previa al contenido.

---

## VISUAL — ronda 3 (2026-12-25)

> Origen: el usuario pidió una ronda solo visual. Método: capturas a 380×844
> del flujo completo (login → rama → menú → formulario → error) y de
> plantillas WMB, temas Oscuro y Sol.

### V1. Breadcrumb: solo navegación real y sin repetir el título ✅ (2026-12-25)
**Problema:** la ruta guardaba el banner del shell («Ubuntu 22.04…») y el
selector de rama, y repetía la pantalla actual, que ya es el título de
arriba. Con 3 migas a 34vw todas salían cortadas («MENU PRI…»).
**Desarrollo:** no se registran pantallas `pointer`/`prompt`/`terminal`/`raw`;
la barra muestra solo las pantallas anteriores (máx. 2, 44vw cada una). Cambia
N4: ya no hay miga «actual».
**Criterio:** en el formulario tras el menú la barra dice solo «MENU
PRINCIPAL», entero.
**Verificado:** flujo real: rama → sin barra; menú → sin barra; formulario →
`['MENU PRINCIPAL']`.
**Límite:** una pantalla real del host que caiga en el modo `terminal`
tampoco se registra.

### V2. Respuesta visual al pulsar ✅ (2026-12-25)
**Problema:** solo los tiles y S/N reaccionaban al toque; con guantes no hay
tacto que confirme la pulsación.
**Desarrollo:** `:active` (escala .97 + oscurecer) en teclas, botones,
acciones, filas de lista, migas y controles de Ajustes; sin escala con
`prefers-reduced-motion`.
**Verificado:** regla CSS presente; `touch_audit.py` sigue en verde. Sin test
propio (estado `:active` de un frame).

### V3. Error con icono ✅ (2026-12-25)
**Problema:** el aviso de error del host solo se distinguía por el rojo.
**Desarrollo:** `⚠` delante del mensaje de error (`::before`, no cambia el
texto que lee RFAlert ni el `role="alert"`).
**Verificado:** `getComputedStyle(.m-message,'::before').content` = `"⚠ "`;
captura del error.

### V4. Un solo estilo para datos de solo lectura; vacíos atenuados ✅ (2026-12-25)
**Problema:** las filas «Desc: valor» (`.m-kv`) llevaban subrayado
discontinuo y las de `<dato>` fondo gris: dos estilos para lo mismo. Los
datos vacíos pintaban un «—» blanco en negrita, igual de fuerte que un dato.
**Desarrollo:** `.m-kv` con el mismo fondo que `.m-pair.is-data`; el «—» de
un dato vacío en `--muted` sin negrita (`valueEl()` en el parser).
**Verificado:** s_entlin.v6 → 3 `.m-value.is-empty`; capturas.

### V5. La tecla «Teclado» dice lo que hará ✅ (2026-12-25)
**Problema:** ponía siempre «abrir», también con el teclado abierto.
**Desarrollo:** el subtítulo sigue el foco del input proxy: «abrir»/«cerrar».
**Verificado:** tras un tap el subtítulo es «cerrar».

**Cierre de la ronda:** `a11y_audit.py` 0 violaciones / 0 fallos;
`touch_audit.py` y `android_esc.js` en verde. También queda visible el arreglo
de A3: los botones S/N vuelven a tener borde (antes el token no existía).

**No tocado (decisiones previas):** con error del host todos los campos
editables siguen en rojo (C2). El fakehost sin `--wmb` usa prefijos `PR#`/`L2#`
que `/modern2` no interpreta: no es un fallo de la vista.

---

## LISTAS — pantallas L2#/L3# (2026-12-27)

### L1. Las listas del host son listas seleccionables con scroll ✅ (2026-12-27)
**Problema (captura del usuario):** `/modern2` pintaba una lista del host
(«L2#UBICACIONES» + filas) como texto de terminal en negro con un cuadro
«Escribir en el terminal». No se podía tocar una fila.
**Desarrollo:** `classify()` reconoce el prefijo `L2#`/`L3#` de la cabecera →
`list` (el renderer de lista ya existía, heredado de `/modern`, pero nunca se
llegaba a él). Las filas de teclas («F3-Salir») y los mensajes `@`/`#` se
separan por contenido y van al pie como botones, no como filas. Tras cada
repintado la fila seleccionada queda a la vista. En listas, las flechas del
teclado físico van siempre al host (antes hacían scroll si la lista no cabía).
El host manda en la selección: tocar = flechas hasta esa fila; tocar la fila
marcada = ENTER.
**Criterio:** una pantalla `L2#`/`L3#` muestra una fila tocable por elemento,
con scroll; tocar una fila lejana mueve la selección del host y la deja
visible.
**Verificado:** `tests/modern2_list.py` — 23 filas, sin bloque terminal,
«F3 Salir» como botón de pie, toque en la fila 21 → seleccionada y visible,
flecha arriba → fila 20, ENTER → vuelve al menú. `parser_selftest.js` cubre
`classify`. `a11y_audit.py` 0/0, `touch_audit.py` y `android_esc.js` en verde.
**Límite:** solo se reconocen listas con prefijo `L2#`/`L3#`. Una lista del
host sin prefijo sigue saliendo como terminal: no hay forma segura de
distinguirla de un texto informativo. Sin validar en el host real.
**Fixture:** `fakehost.py` ahora acepta varias teclas en una misma lectura
(antes solo procesaba la primera) y pinta el pie de la lista tras la última
fila (en la fila 11 pisaba un elemento).

---

## VISUAL — ronda 4: sistema de diseño (2026-12-29)

> Origen: el usuario fijó seis directrices para el apartado visual:
> jerarquía visual, cuadrícula de 8 puntos, escala tipográfica, imagen a
> pantalla completa, vidrio en capas y luz ambiental.

### D1. Cuadrícula de 8 puntos ✅ (2026-12-29)
**Desarrollo:** todo margen, relleno, hueco, alto, ancho y radio de
`modern.css` es múltiplo de 4 (base 8, medio paso 4). Se ajustaron 38 valores
(6→8, 10→8/12, 14→16, 18→16, 70→72); `--radius` 10→8, `--tap` 52→56. Exentos:
líneas de 0–3px (bordes), píldoras `999px` y unidades `rem`/`ch`.
**Verificado:** `node tests/design_tokens_check.js` (antes 38 fuera de
rejilla, ahora 0).

### D2. Escala tipográfica ✅ (2026-12-29)
**Desarrollo:** de 13 tamaños sueltos a 5 pasos modulares (razón 1.2, base
1rem = 17px × escala de texto): `--fs-1` .694 pistas de tecla · `--fs-2` .833
etiquetas y notas · `--fs-3` 1 texto y botones · `--fs-4` 1.2 datos, campos y
título · `--fs-5` 1.44 título de hoja. Exentos: raíz, terminal ajustado al
ancho y vista cruda.
**Verificado:** mismo lint (antes 26 `font-size` sueltos, ahora 0).

### D3. Jerarquía visual ✅ (2026-12-29)
**Desarrollo:** cuatro niveles, cada uno con un solo recurso. (1) Lo que pide
acción emite luz: campo activo, «Aceptar», fila seleccionada, error. (2) El
dato va en `--fs-4` monoespaciado sobre campo opaco. (3) Etiquetas y notas en
`--fs-2` atenuado. (4) El contenedor (tarjetas, barras) es vidrio, sin color
propio.
**Verificado:** capturas a 380×844 en los tres temas.

### D4. Fondo a pantalla completa ✅ (2026-12-29)
**Desarrollo:** `--backdrop` cubre toda la ventana, bajo barras y tarjetas.
Es un fondo generado por CSS (dos focos de luz sobre base oscura o clara),
no una fotografía: no se indicó ninguna imagen. Cambiarlo por una foto es
sustituir el valor de `--backdrop`.
**Límite:** el contenido no pasa por debajo de las barras; el desenfoque de
las barras actúa sobre el fondo, y el de la hoja de Ajustes sobre la pantalla.

### D5. Vidrio en capas ✅ (2026-12-29)
**Desarrollo:** tres capas con tokens por tema. `--glass-1` tarjetas, tiles,
filas y acciones (translúcido, sin blur). `--glass-2` barra superior, ruta y
teclas (blur 16px). `--glass-3` hoja de Ajustes (blur, casi opaca). Borde
`--glass-edge` y filo superior `--glass-rim`. `--surface-2` pasa a ser una
capa clara translúcida. Los campos de datos siguen opacos.
**Seguridad de lectura:** el blur solo va en dos barras fijas y la hoja (coste
de GPU en terminales Zebra). Sin `backdrop-filter` el vidrio sigue legible:
la opacidad del tinte basta. `prefers-reduced-transparency` → capas opacas.

### D6. Luz ambiental ✅ (2026-12-29)
**Desarrollo:** dos focos en el fondo (ámbar de seguridad arriba a la
izquierda, azul frío abajo a la derecha) y halos `--glow-accent` /
`--glow-danger` en lo que pide atención.

**Tema Sol:** sin vidrio, sin blur y sin halos. Existe para sol directo; sigue
opaco y con bordes negros.

**Verificado (D3–D6):** `tests/contrast_check.py` (nuevo) mide el contraste
sobre los píxeles renderizados — axe-core no puede juzgar texto sobre
degradados o capas translúcidas —: 3 temas × 7 pantallas, 0 textos bajo WCAG
AA. Control negativo: con `--muted` oscurecido falla (33 textos). `a11y_audit.py`
0/0, `touch_audit.py`, `modern2_list.py` y `android_esc.js` en verde. Título
«ENTRADA MERCANCIA» entero a 380px.
**Sin comprobar:** rendimiento del blur en un terminal Zebra real; aspecto en
el WebView de Android; host real.

---

## HOST REAL — pantallas sin depender de las marcas (2026-12-29)

> Origen: primera prueba contra la app RF real (entorno de pruebas del
> usuario, vía su Ubuntu de WSL). El usuario avisó: las marcas `L0#`, `L2#`,
> `L3#`… solo existen en pruebas; en producción no. Decisión del usuario:
> resolverlo **solo dentro de `/modern2`**, sin tocar el servidor.

### Qué se midió
- 28 pantallas recorridas (menús con dígitos, «9. Salir» y ESC; nunca Enter
  en formularios). Marcas vistas: `MU#` menú · `L0#` login · `L1#` opción
  numerada · `L3#` lista con cursor · `M0#`/`ME#` mensaje / error · `E2#`,
  `E4#`, `E8#`, `V1#`, `VS#`, `Q1#`, `Q2#` formularios · una sin marca.
- Las plantillas del disco no llevan marcas: las añade la app al pintar
  cuando está activo su parámetro de control «TrfVelocity». Afecta a dos
  filas: la 0 (título) y la 11 (barra de estado).
- La marca no es fiable ni en pruebas: «Sel.CLIENTE» llega como `MU#` y es
  un formulario.
- Atributos del host: sin colores ni vídeo inverso. Negrita = fila
  seleccionada de una lista; subrayado = campo con foco. El servidor no los
  envía al navegador, así que no se usan (decisión: solo `/modern2`).

### H1. La fila 0 es el título, no cuerpo ✅
**Problema:** el título salía repetido dentro de la tarjeta, con su marca
(«E2#  Seleccionar Albaran»).
**Desarrollo:** `headerInfo()` — la fila 0 es título si lleva marca o si es
un rótulo centrado sin campos. Entonces el cuerpo empieza en la fila 1. Las
pantallas del shell y las plantillas sueltas (empiezan en la columna 0 o
llevan campos) conservan su fila 0 en el cuerpo.

### H2. La barra de estado, en los dos formatos ✅
| Pruebas | Producción | Resultado |
|---|---|---|
| `ZZ1Buscar 2Listado` | `F1-Buscar F2-Listado` | botones F1 y F2 |
| `ZZEsc-Salir` | `Esc-Salir` | botón ESC |
| `ZZEnter`, `ZZ` | `Enter`, vacío | nada (ya está «Aceptar») |
| `#texto` | `texto` | error |
| `@texto` | `texto` | aviso |
| `ZZoperario1` | `operario1` | línea de estado discreta |

**Corrección de paso:** `/modern2` tenía `@` como error y `#` como aviso. En
la app es al revés (`#` error, `@` aviso).
**Límite:** en producción un error llega sin marca y no se distingue de un
texto de estado: se muestra como texto, sin rojo ni pitido.

### H3. Mensajes del host como diálogo ✅
**Problema:** `M0#`/`ME#` salían como texto de terminal con la caja «Escribir
en el terminal».
**Desarrollo:** tipo `message`: sin campos, sin opciones numeradas, con
título. Tarjeta con el texto y botón «Aceptar» (ENTER); en rojo si el título
dice error. Un `[` suelto dentro de un mensaje de error de Java ya no cuenta
como campo: un campo abre y cierra en la misma fila.

### H4. Listas sin marca ✅
**Desarrollo:** `isListScreen()` — es lista si no hay campos ni opciones
numeradas, cada fila del cuerpo empieza con un único espacio y el cursor está
en la columna 0 de una fila con texto. Así pinta la app las listas; un
mensaje es prosa desde la columna 0. La marca `L2`/`L3`, cuando existe, se
usa como ayuda.
**Límite:** medido con 8 listas reales (4 `L2#`, 4 `L3#`). No se ha visto
ninguna pantalla `MC#`/`MW#` ni una lista de más de una página.

**Verificado:**
- `tests/parser_selftest.js`: 8 pantallas reales (estructura grabada, datos
  inventados) clasificadas igual **con marcas y sin ellas**; barra de estado
  en los dos formatos.
- `tests/modern2_list.py`: DOM de formulario, lista, mensaje y menú en
  formato de pruebas y de producción. El error de la barra de estado solo en
  formato de pruebas: en producción llega sin marca y se prueba como texto.
- Host real, capturas antes/después en el portátil del usuario: formulario
  sin título duplicado y con F1/F2, mensaje como tarjeta, lista sin la fila
  «ZZEnter».
- `a11y_audit.py` 0/0, `touch_audit.py`, `contrast_check.py` en verde.

**Segunda pasada (2026-12-30):** recorrido el resto de «Utilidades» (marcas
nuevas `TA#`, `T1#`, `U1#`, `A0#`, `W0#` y otra lista `L3#`). Dos reglas
afinadas con lo visto:
- Una lista puede pintar sus filas desde la columna 0. Lo que la delata es
  la barra de estado: la app solo ofrece «Enter» («Enter», «Enter-Selec
  Clear») donde Enter elige una fila. `isListScreen()` acepta cualquiera de
  las dos señales (pie con Enter, o filas sangradas).
- Una pantalla con título que muestra un `<dato>` sin campos editables
  («Check terminal») es un formulario de solo lectura, no un mensaje.

**Comprobación sobre todo lo grabado:** las 44 pantallas reales distintas
pasadas por el parser tal como llegan y sin marcas → **0 cambian de tipo ni
de teclas** (script `check_corpus.js` en la carpeta de demo del portátil; las
pantallas grabadas no se suben: llevan datos del entorno de pruebas). Esa
cifra prueba que el resultado es el **mismo** con y sin marcas, no que el
tipo sea el correcto: eso se revisó a mano, pantalla por pantalla, con las
capturas. No se puede repetir desde el repositorio; lo que sí queda en él son
las estructuras copiadas al selftest.

**Tercera pasada, con teclas de función (2026-12-30):** el usuario indicó
que F1 suele abrir el listado de la pantalla. Comprobado en el host real:
- «Seleccionar Albarán» → F1 → lista `L2#` de proveedores → Enter → lista
  `L2#` de albaranes del proveedor → Enter → el formulario vuelve relleno.
  Son las primeras `L2#` vistas: filas sangradas, pie vacío, cursor en la
  columna 0. Sin marca se reconocen igual.
- En navegador: el botón F1 del pie abre la lista; un toque mueve la
  selección del host y el segundo toque entra. Contraprueba con teclas
  directas (▼▼▼ + Enter sobre la cuarta fila): mismo albarán que con el toque.
- «Sel.Vehiculo» → F1 → lista `L3#` de camiones. Devoluciones y Autorización
  → F1 → mensaje «No hay documentos». Ubicación Info y Artículo Info → F1 sin
  efecto con el campo vacío.
- Total grabado: **56 pantallas distintas, 8 listas (4 `L2#`, 4 `L3#`); 0
  cambian sin marcas.** No hizo falta tocar el parser.
- No se confirmó ninguna recepción («Recepcionar (S/N)» sin pulsar).

**Observado y no tocado:** el título «Reorganización» llega como
«ReorganizaciM-sn». Es la app de ese entorno pintando la tilde en notación
de terminal sin configuración regional; no es de `/modern2`. En formularios
con la etiqueta en su propia línea («Descripcion:»), cada fila de dato
repite la etiqueta.

**Sin comprobar:** el formato de producción solo se ha simulado (quitando las
marcas a pantallas reales); no se ha podido apagar el parámetro. La tecla F2
«Listado» no abrió nada en el formulario probado. Faltan por recorrer el
resto de «Utilidades» y las pantallas a las que solo se llega con datos.

---

## Orden propuesto de implementación

1. ~~C1 (tema sol)~~ ✅ hecho.
2. ~~N2 (siguiente campo)~~ — rechazado: el ENTER ya es el siguiente campo.
3. ~~F1 (inputmode por formato)~~ ✅ hecho.
4. ~~C4 (audit 48px)~~ ✅ hecho.
5. ~~F2 (keepalive + reconexión visible)~~ ✅ hecho.
6. ~~N3 (swipe)~~ ✅ hecho.
7. ~~N4 (breadcrumb)~~ ✅ hecho.
8. ~~C2 (doble codificación estados)~~ ✅ hecho.
9. ~~C3 (jerarquía visual)~~ ✅ hecho.
10. ~~F6 (modo lectura)~~ ✅ hecho.

**Backlog completo.** Todos los ítems aprobados están implementados y
verificados; los rechazados (N5, F3, F4, F5) quedan documentados con motivo.

## Convenciones de este documento

- Cada entrada: **Problema / Desarrollo / Criterio de aceptación**.
- Al completar una mejora: marcar ✅ con fecha y añadir SHA del commit.
- No empezar una mejora sin criterio de aceptación verificable (captura,
  DOM o log que demuestre el cumplimiento).
- Mobile-first siempre: verificar a 380×844 con Playwright
  (`has_touch=True, is_mobile=True`), nunca con mouse/desktop.
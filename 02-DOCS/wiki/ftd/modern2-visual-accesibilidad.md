# Modern2 — Accesibilidad y diseño visual (rondas 2 a 4)

> Parte de [Modern2 — Mejoras mobile-first](modern2-mejoras.md), donde están el contexto y las convenciones.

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

## Related

- [Modern2 — Listas y pantallas del host real](modern2-listas-host-real.md) — ítems L1 y H1–H4
- [Host RF de pruebas y lecciones de diciembre de 2026](../host-rf-de-pruebas.md) — cómo medir el contraste sobre vidrio

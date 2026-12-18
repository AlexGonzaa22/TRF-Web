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

### N2. Botón "Siguiente campo" en la keybar ✅ (2026-12-18)
**Problema:** con guantes, saltar de campo a campo exige acertar el campo
pequeño con el dedo. El flujo RF clásico es teclear → siguiente campo.
**Desarrollo:** tecla `SIGUIENTE` (⏭) en la keybar que enfoca el siguiente
`input.m-input` en orden de `data-row`/`data-col`; al llegar al final, envía
ENTER (equivalente a "confirmar pantalla"). Icono grande ≥48px.
**Criterio de aceptación:** tocar ⏭ 3 veces recorre Numero → Fecha recep →
S.Alb.Numero en s_entsel; la 4ª envía ENTER al host (visible en log del
fakehost).
**Verificado:** foco recorre 0/9 → 6/14 → 7/14 y el 4to tap envía ENTER
(log fakehost `'\r'`). Detalle técnico: `document.activeElement` es el botón
al hacer click (el tap quita el foco del input), así que se rastrea el
último campo con un listener `focusin` en `root`.

### N3. Swipe entre pantallas = teclas del host ⏸️
**Problema:** volver/salir exige alcanzar el botón ESC o la keybar.
**Desarrollo:** gesture horizontal (swipe right→left) mapeable a ESC y
left→right a ENTER/F3, configurable en Ajustes (default ON, umbral 80px,
solo en `.m-body`, excluyendo inputs y listas para no pelear con el scroll).
**Criterio de aceptación:** swipe en zona vacía del formulario dispara ESC
(sin selects de texto); swipe sobre un input NO dispara.

### N4. Historial de pantallas (breadcrumb) ⏸️
**Problema:** en menús profundos (Principal → Entradas → Recepción → línea)
el operador pierde dónde está y cómo volver sin teclas.
**Desarrollo:** barra fina bajo el topbar con la ruta de títulos
(el host pinta títulos tipo `RE#REC. PEDIDO`); cada peldaño es un botón que
envía ESC repetidas veces hasta volver (el host decide), o al menos muestra
la ruta actual. Mobile-first: máximo 3 peldaños con ellipsis.
**Criterio de aceptación:** tras entrar Recepción desde el menú, la ruta
muestra "Menú › Entradas › Recepción".

### N5. Doble tap en `<dato>` para copiar/escanear referencia ⏸️
**Problema:** los valores de solo lectura (referencia, descripción) son
datos útiles; copiarlos a mano con guantes es imposible.
**Desarrollo:** tap largo (>500ms) sobre un `.m-value` abre un mini-sheet con
"Copiar" (Clipboard API) y, si aplica, "Buscar en el host". Sin selectores
de texto nativos (incompatibles con guantes).
**Criterio de aceptación:** tap largo en descripción de s_entdes → sheet con
Copiar; pegar en otra app funciona.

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

### C2. Estados de campo con color + forma (doble codificación) ⏸️
**Problema:** solo el color indica "campo activo" (borde amarillo);
daltónicos o luz directa lo pierden.
**Desarrollo:** `.m-input.is-active` añade además borde grueso 3px + fondo
sutil amarillento + icono ▸ en la label. Errores del host (footer @/#)
pintan el campo implicated en rojo con borde 3px (no solo el banner).
**Criterio de aceptación:** captura con simulador de daltonismo (Playwright
emulateMedia no cubre esto; validar con filter de protanopía en captura).

### C3. Zonas de la pantalla con jerarquía visual ⏸️
**Problema:** todas las filas se ven iguales; separadores `----` del host ya
se renderizan como `hr` pero la jerarquía título/sección/campo es plana.
**Desarrollo:** las filas de solo lectura con `<dato>` largo (descripciones)
fondo surface-2; los grupos de rango (`.m-range`) con cabecera de sección en
acento; los separadores del host (`----`) como línea con margen vertical
mayor. Todo con tokens CSS existentes (sin colores硬codeados).
**Criterio de aceptación:** s_entdes y s_invent_info legibles de un vistazo;
ningún color nuevo fuera de `:root`.

### C4. Touch targets ≥48px reales en toda la superficie ⏸️
**Problema:** la regla de 44-52px se cumple en keybar y tiles, pero los
`.m-sn-btn` (S/N) miden 44px y los `.m-list-row` 40px — por debajo del
estándar para guantes.
**Desarrollo:** subir `.m-sn-btn` a 48px mínimo, `.m-list-row` a 48px, y
auditar con un script Playwright que mida TODOS los botón/input visibles y
falla si alguno <48px en alto. Integrar el audit al workflow de capturas.
**Criterio de aceptación:** audit script en `tests/` pasa con 0 violaciones
en las 62 plantillas.

---

## FUNCIONALIDADES EXTRA

### F1. Teclado numérico contextual por tipo de dato ✅ (parcial 2026-12-18)
**Problema:** los campos de fecha/lote/cantidad abren teclado alfanumérico.
**Desarrollo:** `inputmode` ya existe vía NUMERIC_LABEL. Ampliar: detectar
formato de fecha (`<  /  /    >` → `inputmode="numeric"` con placeholder
`dd/mm/aaaa`), lote (alfanumérico mayúsculas, `autocapitalize="characters"`),
y S.Alb.Numero. Mapear por label + patrón del campo (valor del template),
no solo por label.
**Criterio de aceptación:** campo `Fecha pedido` en s_entsel abre teclado
numérico en Android (verificar atributo `inputmode` en DOM).

### F2. Recordatorio de sesión / auto-reconnect visible ⏸️
**Problema:** el operador no sabe si el WebSocket sigue vivo hasta que algo
falla; en turno largo, una caída silenciosa cuesta minutos.
**Desarrollo:** el indicador `.m-conn` ya existe; añadir: (a) pulso verde
sutil cuando hay tráfico reciente (<30s), gris si lleva rato inactivo;
(b) toast "Conexión perdida — reintentando" ya existe vía offline overlay,
reforzar con vibración al pasar a reconnecting; (c) ping keepalive desde el
backend cada 15s para que el móvil no duerma el socket.
**Criterio de aceptación:** matar el fakehost → en <2s aparece estado
reconnecting + vibración; revivirlo → reconecta solo.

### F3. Macros de teclas por plantilla ⏸️
**Problema:** algunas pantallas repiten secuencias (F5-Refresc, F3-Salir) que
el operador pulsa mucho.
**Desarrollo:** el footer del host ya pinta las teclas y se renderizan como
botones; añadir "favoritos": tap largo en un botón de footer lo fija en la
keybar (localStorage por plantilla, clave = primera línea del screen).
**Criterio de aceptación:** fijar F5 en s_gs1data → aparece junto a Aceptar;
cambiar de plantilla no arrastra el favorito.

### F4. Confirmación táctil antes de acciones irreversibles ⏸️
**Problema:** "Confirmar: [S]" con guantes puede pulsarse por error; el host
no tiene undo.
**Desarrollo:** para campos con label `Confirmar`/`Validar` y S/N, require
confirmación: el primer tap selecciona (borde + label "¿Seguro?"), el
segundo confirma en <2s; si pasa el tiempo, se deselecciona. Solo en S/N y
Confirmar — el resto de campos no se bloquea (flujo rápido intacto).
**Criterio de aceptación:** doble tap necesario en `Confirmar: [ ]` de
s_entsel; single tap en cualquier otro campo entra directo.

### F5. Historial de escaneos (últimos 10) ⏸️
**Problema:** escanear el mismo código dos veces seguidas (doble lectura del
láser/cámara) duplica la entrada en el host.
**Desarrollo:** en `deliverScan`, si el mismo código llegó en los últimos 5s,
mostrar toast "Código repetido" y NO reenviar (configurable). Guardar los 10
últimos códigos en memoria (no localStorage — datos del negocio).
**Criterio de aceptación:** dos scans del mismo EAN en <5s → segundo no se
envía (log del fakehost lo confirma).

### F6. Batería/luz: brillo y wakelock ya existen → modo lectura ⏸️
**Problema:** con luz baja el fondo oscuro puro cansa; no hay control de
brillo (API restrictiva) pero sí de escala.
**Desarrollo:** atajo en topbar (icono sol/luna ya parcial con temas) +
opción "texto grande fijo" para操作 con guantes (ya existe applyTextScale —
documentar el flujo y añadir preset "Lectura" que fija escala 1.3 + tema
claro).
**Criterio de aceptación:** preset de un tap deja escala 1.3 y tema claro;
persiste entre sesiones.

---

## Orden propuesto de implementación

1. C1 (tema sol) — independiente, alto valor inmediato.
2. N2 (siguiente campo) — navegación核心 con guantes.
3. F1 (inputmode por formato) — completar el parcial.
4. C4 (audit 48px) — calidad de base, script reutilizable.
5. F2 (keepalive + reconexión visible).
6. N1/N3/N4/N5, C2/C3, F3/F4/F5/F6 según feedback del operador real.

## Convenciones de este documento

- Cada entrada: **Problema / Desarrollo / Criterio de aceptación**.
- Al completar una mejora: marcar ✅ con fecha y añadir SHA del commit.
- No empezar una mejora sin criterio de aceptación verificable (captura,
  DOM o log que demuestre el cumplimiento).
- Mobile-first siempre: verificar a 380×844 con Playwright
  (`has_touch=True, is_mobile=True`), nunca con mouse/desktop.
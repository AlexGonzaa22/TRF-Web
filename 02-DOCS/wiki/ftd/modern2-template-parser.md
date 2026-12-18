---
author: Hermes
branch: main
status: in-progress
---

# /modern2: parser sin prefijos, pantalla a plantilla

## Intent
Evolución de `/modern` (v1, con prefijos `MU#`/`L2#`/`L3#`) hacia `frontend/modern2`: el contenido de la pantalla decide el render, sin prefijos del host. Cada plantilla WMB (`tests/plantillas/wmb/*.vN`, rejilla 25×40 latin-1) se analiza y se adapta hasta que la vista web representa correctamente lo que el terminal original pinta. Convive con v1: `frontend/modern/` queda congelado.

## Modelo de campos (reglas del usuario)
- `<campo>` = solo lectura (valor del host). `[campo]` = inserción de datos (input).
- Campos de fecha, numéricos o alfanuméricos según la etiqueta (`NUMERIC_LABEL` → `inputmode=numeric`).
- Las teclas de función (footer) pueden abrir listas que deben ser navegables y táctiles: toque = flechas al host, sin selección local (contrato heredado de v1).

## Etapas completas

### 1.submitMessage sin reenvío de valor prellenado (db4c017)
Puerto de v1 52b96b5: si el host ya tiene un valor en el campo (campo prellenado), Enter envía solo lo añadido (`value.slice(host.length)`), o ENTER si el valor no cambió. Corrige el bug `000050000050` → "Pedido no existe".

### 2. Fusión de continuaciones en grupos (b635761)
Etiqueta + `<dato>` y filas de continuación desnudas (`<dato>` solos) se agrupan en un bloque (`createGroupRow`/`createBareGroup`) hasta el final de la corrida, en vez de un `—` por fila. Corrige el "Referencia" duplicado de s_regula.

### 3. Opciones de menú numeradas al estilo `1.- Texto` (5f32311)
s_altref, s_invent_dif pintan `1.- Codigo EAN` / `2.- Dif. Inventario` + campo `Opcion:`. Regex `/^(\d{1,2})\s*[-.)]*\s*(.+)$/` → botones táctiles que envían el número. Pitfall: los helpers fuera de `renderForm` necesitan `ctx` como parámetro (falla solo al click).

### 4. Navegación menu.xml (c3fcdd7)
El menú principal real es `1 Entradas`…`9 Salir` (número + espacio + texto, sin `.-`, sin campo `Opcion:`). `classify()` → `isMenuScreen()` (≥2 filas `MENU_ROW_RE`, sin campos editables) → `renderMenu` tiles táctiles que envían `{type:"text", text:N, submit:true}`. Solo filas 0..BODY_LAST (el footer repite `9 Salir`). Verificado contra host real por Alex: OK.

### 5. s_invent_info — rejilla Desde/Hasta (fa3c6fa)
Filas `Desde:Al< > Ps< > Es< >` / `Hasta:…` / `Tr< > El< > Pr< >` → bloque `.m-range` de 3 columnas al ancho del terminal, títulos Desde/Hasta, celdas readonly. Pitfalls: el padding a 40 columnas crea token de texto vacío que rompía la detección; `Desde:Al` llega como un solo token (hay que partir por `:`).

### 6. Barrido de las 62 plantillas
`render_template.py` sobre todo el corpus: 62/62 renderizan sin errores de página. `tests/analyze_templates.js` da el shape estructural. Triage por forma (forms / bare-groups / rangos / S-N / listas / terminal-crudo).

### 7. Una fila de plantilla = una fila web (2026-12-18)
Petición del usuario: cada fila de la plantilla se ve como una fila en la web, y los campos de una misma fila muestran su tamaño distinto. Sustituye la etapa 2: se eliminan `flushGroup`/`createGroupRow`/`createBareGroup`. Los `<dato>` de continuación quedan cada uno en su propia fila, sin etiqueta. `.m-row` ya no hace wrap. Cada par crece según `field.visualWidth`. `[input]` y `.m-value` tienen ancho `--chars`·1ch, y el `<dato>` lleva una línea punteada que marca su tamaño.
- [x] s_sepmer: 10 filas de host → 10 filas web; `Destino [3][10]` → inputs de 62px/141px.
- [x] s_ubcfiltros, s_entlin.v6, s_usuari, s_envint: una fila web por fila de host (DOM `.m-form > *` con `data-row`).
- [x] `analyze_templates.js` 62/62 y `parser_selftest` OK.
- [ ] Validación de Alex en el host real.

## Shape de render por tipo de pantalla (classify sin prefijos)
| Contenido | Render |
|---|---|
| Filas `N Texto` (≥2, sin campos) | `renderMenu` tiles táctiles |
| `->` al inicio | `renderPointer` (lista; flechas al host) |
| `login:/password:` al cursor | `renderPrompt` (contraseña oculta) |
| ≥1 `[campo]` | `renderForm` (pares etiqueta+campo, grupos, S/N, rangos) |
| resto | `renderTerminal` + caja de comandos |

## Reglas de parseo activas
- Préstamo de etiquetas con `borrowKind`: "standalone" (línea `Codigo:` etiqueta el campo siguiente — se muestra la etiqueta) vs "pair"/continuación (`<dato>` desnudo bajo campo etiquetado — se apila el valor, se oculta la etiqueta).
- **Un standalone que etiqueta un `<dato>` es fila propia** (s_articulos: `Articulo SGA:` + `<valor>` → fila etiquetada, NO continuación). **Un standalone que etiqueta un `[input]` degrada su borrowKind a "pair"** para las filas siguientes (s_usuari: `Login operario:` + `[input]` + `<dato>`×2 → los `<dato>` se apilan como bare-group). La degradación ocurre cuando la fila procesada es un input heredado de standalone (lo consumió).
- `isRangeRow` exige ≥1 token de título/celda real (Desde/Hasta/Al/Ps/Es/Tr/El/Pr) además de ≥2 `<dato>` — filas de pares desnudos (`<   > <          >` en s_envsub) NO son rangos, son valores.
- `(S/N)` en etiqueta + campo ancho ≤2 → botones S/N (`createSNControl`); el toque envía S/N al host.
- `-` suelto entre campos es separador (`PUNCT_LABEL_RE`), no etiqueta.
- Sub-etiquetas D/H (`Zona D[ ] / H[ ]`) → `splitSubLabel`, también con etiqueta heredada (s_ubcfiltros).
- Footer `/\b(F[1-8]|ESC)\s*(-|\.|,)?/gi` → botones de acción que envían `{F1}`/`{F3}`/`{hex:001B}` (contrato de velocity_table_pares.js).
- Filas `Texto - N` (revertidas, p. ej. `Cubeta - 1` en s_config) aún NO se detectan: backlog.

## Backlog conocido
1. ~~**Filas `   :<dato>[input]` (s_entlin)**~~ HECHO (2e6b586): fila de registro compacta `m-record` (dato + input), detección antes del buffer de grupo.
2. ~~`s_config.v1` (`Cubeta - 1` / `Seleccion: [ ]`): opciones revertidas `Texto - N`~~ HECHO (33e0d6b): regex reversa en `createInfoLine`, mismo contrato de tap (envía el número).
3. ~~`NUMERIC_LABEL` falsos positivos~~ HECHO (33e0d6b): `NUMERIC_EXCLUDE=/volcar|compl/i` — "Volcar en Caja" y "Cajas Compl." ya no forzar teclado numérico; el resto de labels (31) mantienen su comportamiento.
4. `s_pass_camb` / `s_checkterminal` / `s_modfrm` caen a `kind=terminal`: esperable (no tienen campos etiquetados), pendiente de diseño dedicado si el host real lo exige.
5. Listas abiertas por teclas F del host real: falta captura real para afinar `renderSelectionList` (en v1 son `L2#/L3#`; en el host real sin prefijo, shape por confirmar).

## Verificación por etapa
- `node --check frontend/modern2/web_trf_parser.js` + `node tests/parser_selftest.js` tras cada edición.
- `render_template.py <plantilla> --footer` por plantilla; DOM vivo con Playwright (`fakehost --show` + backend) cuando el render_headless miente.
- Puertos: fakehost 2323+, web = fake+10, `free_port()` con bump; mantener el socket reservado hasta que uvicorn bind y sondear el listener (sleep fijo corre con el cold start).

## Evidence (2026-12-16/17)
- 62 plantillas render OK; menús verificados táctiles contra `fakehost --wmb` + `has_touch`; navegación menu.xml validada por Alex contra host real.
- Selftest parser OK tras cada etapa.

## Next
1. Punto 1: filas de etiqueta vacía en s_entlin.
2. Opciones revertidas `Texto - N` (s_config).
3. Captura real de lista F para listas sin prefijo.
# Modern2 — Listas y pantallas del host real

> Parte de [Modern2 — Mejoras mobile-first](modern2-mejoras.md), donde están el contexto y las convenciones.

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

## Related

- [Modern2 — Accesibilidad y diseño visual (rondas 2 a 4)](modern2-visual-accesibilidad.md) — ítems A, V y D
- [/modern2: parser sin prefijos, pantalla a plantilla](modern2-template-parser.md) — cómo se interpreta la pantalla
- [Listas L2/L3: flechas y toque](list-arrows.md) — origen del contrato de listas
- [Host RF de pruebas y lecciones de diciembre de 2026](../host-rf-de-pruebas.md) — cómo entrar en el host real

## S1. S y N solo responden en su campo ✅ (2026-12-31)
**Problema:** los botones S y N de «Recepcionar (S/N)» enviaban la letra donde
estuviera el cursor del host. El servidor no usa la posición que manda el
navegador, así que con el cursor en «Pedido» la S se escribía en «Pedido».
**Desarrollo:** `createSNControl()` los deja apagados hasta que el cursor del
host está en su campo (`cursorOn()`, la misma regla que marca el campo activo).
El operario avanza con Aceptar. Una reconexión no los enciende. Cuando el host
espera la S, ningún otro campo toma el foco: lo que se teclea va directo.
**Verificado:** `tests/modern2_list.py`; sin el arreglo la prueba falla porque
los botones envían la letra fuera de su campo.
**Sin comprobar:** el host real. El usuario decidió no contestar S allí.

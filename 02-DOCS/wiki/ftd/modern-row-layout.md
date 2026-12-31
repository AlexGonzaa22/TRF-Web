# FTD — /modern: una fila de plantilla = una fila web

## Intent
Petición del usuario (2026-12-18): cada fila de la plantilla se ve como una fila en la web, y los campos de una misma fila muestran su tamaño distinto. Solo `/modern`; `modern2` es de otra sesión.

## Scope
`frontend/modern/web_trf_parser.js` (`createPair`) y `frontend/modern/modern.css` (`.m-row`, `.m-pair`, `.m-input`, `.m-value`).

## Checklist
- [x] `.m-row` sin wrap: los pares de una fila del host no bajan de línea.
- [x] Cada par crece según `field.visualWidth`; `[input]` y `.m-value` tienen ancho `--chars`·1ch, y el `<dato>` lleva una línea punteada que marca su tamaño.
- [x] s_sepmer (fakehost, 400 px): `Destino [3][10]` → inputs de 62px/141px en una fila; s_ubcfiltros `D[3] / H[3]` en una fila.
- [x] Etiqueta y campo en la misma línea (`.m-pair` en fila); etiqueta a la izquierda, campo a la derecha (`justify-content: flex-end`). Cada par crece por columnas de terminal (etiqueta + campo + sufijo). s_sepmer: 9 filas de host → 9 líneas visuales.
- [x] `parser_selftest` OK.
- [x] Validación en el host real (Alex, 2026-12-24: "en el host real se ve bien /modern").

## Next
Fila 0 sin prefijo se usa como título (comportamiento previo, fuera de alcance).

## Related

- [/modern v2: interfaz de almacén + lanzador de bandeja](modern-v2-warehouse-ui.md) — su disposición «etiqueta sobre campo» queda reemplazada por esta
- [Harness decisions](../harness/decisions.md) — decisión del 2026-12-18/24
- [/modern2: parser sin prefijos, pantalla a plantilla](modern2-template-parser.md) — la otra vista, /modern2

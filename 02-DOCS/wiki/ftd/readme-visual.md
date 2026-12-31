---
author: Claude
branch: claude/trusting-einstein-a5rpy3
status: done
---

# README visual, con capturas y vídeo de Modern2

## Intent
El usuario pidió (2026-12-31) un README moderno y llamativo que presente las tres vistas (Velocity, Modern y Modern2), con más peso, más capturas y un vídeo de uso para Modern2.

## Scope
- `README.md`, reescrito: portada, vídeo, comparación de las tres vistas, galería y temas de Modern2. La referencia técnica va en desplegables.
- `tests/readme_media.py`: regenera todo con un host simulado y datos inventados. El repositorio es público: no usar pantallas reales.
- `02-DOCS/wiki/ftd/img/readme/`: 2,4 MB. GitHub no reproduce un MP4 del repositorio dentro del README, por eso se muestra un GIF que enlaza al MP4.
- Dos defectos de `/modern2` vistos al grabar, corregidos en `modern.css`.

## Checklist
- [x] Capturas, portada y vídeo generados por un solo comando. Prueba: `python tests/readme_media.py`; el guion falla si el recorrido no llega al aviso final.
- [x] Enlaces, anclas e imágenes sin roturas, en claro y oscuro. Prueba: render local con `marked`.
- [x] Un código de 13 dígitos ya no se corta cuando el campo tiene descripciones debajo. Prueba: `tests/modern2_list.py`; sin el arreglo faltan 95 px.
- [x] El aviso de error queda a la vista en formularios largos. Prueba: la misma; sin el arreglo queda 68 px por debajo.
- [x] Regresiones: `touch_audit.py`, `contrast_check.py` y `design_tokens_check.js` en verde.

## Sin comprobar
- El README pintado por GitHub: alertas, diagrama Mermaid y movimiento reducido.
- Los dos arreglos en el host real.

## Next
Los botones S y N envían la letra donde esté el cursor del host, no a su campo: el servidor ignora `row` y `col`. Si el operario toca S con el cursor en otro campo, la letra se escribe allí. Falta decidir la solución; en el host real no se ha probado S.

Relacionado: [diseño visual](modern2-visual-accesibilidad.md) · [pantallas del host real](modern2-listas-host-real.md)

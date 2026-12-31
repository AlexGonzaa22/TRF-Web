---
author: AlejandroGonzalez
branch: main
status: done
---

# Instalador para servidor Linux

## Intent
Desplegar TRF Web en el servidor Linux donde corre el TRF (lanzado con su `run.sh`) con un solo comando.

## Scope
- `install-linux.sh` (nuevo): venv + dependencias, `/etc/trf-web.env` (600, token aleatorio, solo se crea si no existe), comprobación del host Telnet, unidad systemd `trf-web` con el usuario que ejecutó sudo, firewall ufw/firewalld si están activos, comprobación de `/api/info`.
- `.gitattributes`: los `.sh` siempre con LF (con CRLF desde Windows bash no los ejecuta).
- `README.md`: sección «Instalación en un servidor Linux».
- No toca `backend/`, `frontend/` ni el `run.sh` del TRF.

## Checklist
- [x] Instala y deja el servicio respondiendo. Prueba: ejecución completa con `systemctl` falso y `tests/fakehost.py`.
- [x] `/api/info` exige el token. Prueba: 401 sin token, 200 con él.
- [x] Una segunda ejecución conserva el token y la configuración. Prueba: el token es igual antes y después.
- [x] Avisa si el TRF no responde, sin abortar. Prueba: segunda ejecución con el host falso parado.
- [ ] Probado en el servidor real con systemd y el TRF de verdad.

## Evidence
2026-12-17, contenedor sin systemd (PID 1 no es systemd). Un `systemctl` falso lanzaba el `ExecStart` de la unidad con su `EnvironmentFile`; host falso en :2323; backend en :8091.
- Salida: `OK, responde.` y luego `LISTO`, exit 0. `/etc/trf-web.env` con permisos `600 root`.
- `/api/info` sin token devuelve 401. Con token: `{"telnet":"127.0.0.1:2323","cols":40,"rows":25,...}`.
- Segunda ejecución: `Ya existe: se conserva`, `AVISO: no responde` y `TOKEN CONSERVADO`.

## Next
Ejecutarlo en el servidor real y marcar la última casilla.

## Related

- [Spec — App Android WebView para TRF Web](../sdd/specs/android-webview-app.md) — los terminales Zebra abren por http el servidor que instala este script
- [/modern v2: interfaz de almacén + lanzador de bandeja](modern-v2-warehouse-ui.md) — el lanzador de bandeja, la alternativa en Windows
- [Harness decisions](../harness/decisions.md) — decisiones de despliegue del 2026-12-18/24

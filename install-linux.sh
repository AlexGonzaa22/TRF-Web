#!/usr/bin/env bash
# Instala TRF Web como servicio systemd (arranca solo y se reinicia si cae).
# Uso, desde la carpeta clonada:   sudo ./install-linux.sh
# Opcional:  sudo RF_TELNET_PORT=2323 RF_LISTEN_PORT=8080 ./install-linux.sh
# Se puede volver a ejecutar: reinstala dependencias y reinicia, sin tocar la config.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Ejecútalo con sudo: sudo $0"; exit 1; }

APP_DIR=$(cd "$(dirname "$0")" && pwd)
RUN_USER=${SUDO_USER:-root}
TELNET_HOST=${RF_TELNET_HOST:-127.0.0.1}
TELNET_PORT=${RF_TELNET_PORT:-23}
LISTEN_PORT=${RF_LISTEN_PORT:-8000}
ENV_FILE=/etc/trf-web.env
UNIT_FILE=/etc/systemd/system/trf-web.service
VENV="$APP_DIR/backend/.venv"

echo "==> 1/6 Python y dependencias"
command -v python3 >/dev/null || { echo "Falta python3: apt install python3 python3-venv"; exit 1; }
if [ ! -x "$VENV/bin/pip" ]; then
    rm -rf "$VENV"
    runuser -u "$RUN_USER" -- python3 -m venv "$VENV" \
        || { rm -rf "$VENV"; echo "Falla venv: apt install python3-venv"; exit 1; }
fi
runuser -u "$RUN_USER" -- "$VENV/bin/pip" install -q -r "$APP_DIR/backend/requirements.txt"

echo "==> 2/6 Configuración ($ENV_FILE)"
if [ -f "$ENV_FILE" ]; then
    echo "    Ya existe: se conserva (token y host incluidos). Edítalo a mano si hace falta."
else
    install -m 600 /dev/null "$ENV_FILE"
    cat > "$ENV_FILE" <<EOF
RF_TELNET_HOST=$TELNET_HOST
RF_TELNET_PORT=$TELNET_PORT
RF_LISTEN_HOST=0.0.0.0
RF_LISTEN_PORT=$LISTEN_PORT
RF_ACCESS_TOKEN=$(python3 -c 'import secrets; print(secrets.token_hex(16))')
RF_RECONNECT_GRACE=60
# Autologin opcional (secreto, no lo subas al repo):
# RF_TELNET_USER=
# RF_TELNET_PASS=
EOF
fi
# shellcheck disable=SC1090
. "$ENV_FILE"

echo "==> 3/6 Host TRF en $RF_TELNET_HOST:$RF_TELNET_PORT"
if timeout 3 bash -c ">/dev/tcp/$RF_TELNET_HOST/$RF_TELNET_PORT" 2>/dev/null; then
    echo "    OK, responde."
else
    echo "    AVISO: no responde. Arranca el TRF (run.sh) o corrige RF_TELNET_PORT en $ENV_FILE."
fi

echo "==> 4/6 Servicio systemd"
cat > "$UNIT_FILE" <<EOF
[Unit]
Description=TRF Web Bridge
After=network-online.target
Wants=network-online.target

[Service]
User=$RUN_USER
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=$VENV/bin/python $APP_DIR/backend/main.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable trf-web >/dev/null
systemctl restart trf-web

echo "==> 5/6 Firewall (puerto $RF_LISTEN_PORT)"
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
    ufw allow "$RF_LISTEN_PORT/tcp" >/dev/null && echo "    ufw: abierto."
elif command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
    firewall-cmd --permanent --add-port="$RF_LISTEN_PORT/tcp" >/dev/null && firewall-cmd --reload >/dev/null \
        && echo "    firewalld: abierto."
else
    echo "    Sin firewall activo: nada que hacer."
fi

echo "==> 6/6 Comprobación"
for _ in $(seq 1 15); do
    if "$VENV/bin/python" -c "import urllib.request,sys; urllib.request.urlopen(sys.argv[1], timeout=2)" \
        "http://127.0.0.1:$RF_LISTEN_PORT/api/info?token=$RF_ACCESS_TOKEN" 2>/dev/null; then
        IP=$(hostname -I | awk '{print $1}')
        echo
        echo "LISTO. Abre UNA vez en cada terminal (el token queda guardado):"
        echo "    http://$IP:$RF_LISTEN_PORT/modern?token=$RF_ACCESS_TOKEN"
        echo "Logs:      journalctl -u trf-web -f"
        echo "Reiniciar: sudo systemctl restart trf-web   (cierra las sesiones RF abiertas)"
        exit 0
    fi
    sleep 1
done
echo "ERROR: el servicio no responde. Mira: journalctl -u trf-web -n 50"
exit 1

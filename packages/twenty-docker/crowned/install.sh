#!/usr/bin/env bash
# Crowned CRM installer for a fresh Ubuntu server (x86 or ARM, e.g. Oracle Cloud Always Free).
# Builds the image on the server itself, so no paid registry is needed.
# Usage, from the cloned repo: sudo bash packages/twenty-docker/crowned/install.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Ejecuta con sudo: sudo bash $0" >&2
  exit 1
fi

REPO_DIR="$(cd "$(dirname "$0")/../../.." && pwd)"
DEPLOY_DIR=/opt/crowned
IMAGE=crowned-crm

echo "== Crowned CRM: instalación =="

read -rp "Dominio del CRM (ej. micrm.duckdns.org): " CRM_DOMAIN
read -rsp "Token de DuckDNS (déjalo vacío si no usas DuckDNS): " DUCKDNS_TOKEN
echo

TOTAL_MEMORY_GB=$(awk '/MemTotal/ {print int($2 / 1024 / 1024)}' /proc/meminfo)
if [ "$TOTAL_MEMORY_GB" -lt 16 ]; then
  # The front-end build alone asks Node for 8 GB of heap
  echo "Aviso: el servidor tiene ${TOTAL_MEMORY_GB} GB de RAM; añadiendo 12 GB de swap para poder construir."
  if ! swapon --show | grep -q /swapfile; then
    fallocate -l 12G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
fi

echo "== 1/5 Docker =="
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

echo "== 2/5 Firewall (puertos 80 y 443) =="
# Oracle's Ubuntu images ship iptables rules that drop everything but SSH
if command -v iptables >/dev/null; then
  for port in 80 443; do
    iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null ||
      iptables -I INPUT 1 -p tcp --dport "$port" -j ACCEPT
  done
fi

echo "== 3/5 DuckDNS =="
if [ -n "$DUCKDNS_TOKEN" ]; then
  SUBDOMAIN="${CRM_DOMAIN%%.duckdns.org}"
  UPDATE_URL="https://www.duckdns.org/update?domains=${SUBDOMAIN}&token=${DUCKDNS_TOKEN}&ip="
  curl -fsS "$UPDATE_URL" && echo
  echo "*/5 * * * * root curl -fsS '${UPDATE_URL}' >/dev/null" > /etc/cron.d/duckdns
  chmod 600 /etc/cron.d/duckdns
fi

echo "== 4/5 Construyendo la imagen (1 a 2 horas la primera vez) =="
if [ "${CROWNED_SKIP_BUILD:-}" != "1" ]; then
  docker build --target twenty -f "$REPO_DIR/packages/twenty-docker/twenty/Dockerfile" -t "$IMAGE:local" "$REPO_DIR"
  docker builder prune -f >/dev/null
fi

echo "== 5/5 Arrancando =="
mkdir -p "$DEPLOY_DIR"
cp "$REPO_DIR/packages/twenty-docker/crowned/docker-compose.yml" "$REPO_DIR/packages/twenty-docker/crowned/Caddyfile" \
  "$REPO_DIR/packages/twenty-docker/crowned/setup-crowned-crm.mjs" "$DEPLOY_DIR/"

if [ ! -f "$DEPLOY_DIR/.env" ]; then
  cat > "$DEPLOY_DIR/.env" <<EOF
CRM_DOMAIN=${CRM_DOMAIN}
SERVER_URL=https://${CRM_DOMAIN}
CROWNED_IMAGE=${IMAGE}
TAG=local
PG_DATABASE_PASSWORD=$(openssl rand -hex 32)
ENCRYPTION_KEY=$(openssl rand -base64 32)
STORAGE_TYPE=local
EOF
  chmod 600 "$DEPLOY_DIR/.env"
fi

cat > "$DEPLOY_DIR/setup.sh" <<'SETUP'
#!/usr/bin/env bash
set -euo pipefail
read -rsp "API key del CRM: " CRM_API_KEY
echo
docker run --rm --network host -v /opt/crowned:/app -w /app \
  -e CRM_URL=http://127.0.0.1:3000 -e CRM_API_KEY="$CRM_API_KEY" \
  node:22-slim node setup-crowned-crm.mjs
SETUP

cd "$DEPLOY_DIR"
docker compose up -d --wait

echo "Esperando a que el CRM arranque..."
for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:3000/healthz >/dev/null 2>&1; then
    break
  fi
  sleep 5
done

cat <<EOF

Listo. Abre https://${CRM_DOMAIN} y crea tu cuenta (la primera es la dueña).
Después, para crear leads, webinars, pagos y pipeline:
  1. En el CRM: Settings > APIs & Webhooks > crea una API key (rol Admin).
  2. Aquí: sudo bash ${DEPLOY_DIR}/setup.sh
EOF

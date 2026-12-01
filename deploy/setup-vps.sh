#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# SEEME Homestay — One-Click Production VPS Setup (Ubuntu 22.04 / 24.04)
# Domain: https://seemehomestay.vn
# Stack:  Node.js 20 + Next.js 15 + PostgreSQL + PM2 + Caddy (Free Auto HTTPS)
# ==============================================================================

DOMAIN="${DOMAIN:-seemehomestay.vn}"
REPO_URL="${REPO_URL:-https://github.com/LeNam7/SeeMe.git}"
APP_DIR="${APP_DIR:-/var/www/seemee}"
DB_NAME="${DB_NAME:-seemee}"
DB_USER="${DB_USER:-seemee_app}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Vui long chay bang quyen root: sudo bash setup-vps.sh"
  exit 1
fi

echo "==> [1/7] Cap nhat he thong, tao Swap 2GB (tranh thieu RAM khi build) & cai tien ich..."
if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
apt-get update -y
apt-get install -y curl git ca-certificates gnupg ufw openssl debian-keyring debian-archive-keyring apt-transport-https

echo "==> [2/7] Cai dat Node.js 20 LTS & PM2..."
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
npm install -g pm2

echo "==> [3/7] Cai dat PostgreSQL..."
apt-get install -y postgresql postgresql-contrib
systemctl enable --now postgresql

echo "==> [4/7] Tai ma nguon SEEME tu GitHub..."
mkdir -p "$(dirname "$APP_DIR")"
if [ -d "$APP_DIR/.git" ]; then
  cd "$APP_DIR"
  git fetch origin main
  git reset --hard origin/main
else
  git clone --branch main "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

echo "==> [5/7] Khoi tao Database PostgreSQL & file .env production..."
if [ ! -f "$APP_DIR/.env" ]; then
  DB_PASS="$(openssl rand -hex 18)"
  su - postgres -c "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'\" | grep -q 1 || psql -c \"CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASS}';\""
  su - postgres -c "psql -c \"ALTER USER ${DB_USER} WITH PASSWORD '${DB_PASS}';\""
  su - postgres -c "psql -tc \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\" | grep -q 1 || psql -c \"CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};\""

  ADMIN_PASS="Seeme@$(openssl rand -hex 4)"
  SESSION_SECRET="$(openssl rand -hex 32)"
  WEBHOOK_SECRET="$(openssl rand -hex 32)"
  cat > "$APP_DIR/.env" <<EOF
DATABASE_URL=postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}

ADMIN_USERNAME=admin
ADMIN_PASSWORD=${ADMIN_PASS}
ADMIN_SESSION_SECRET=${SESSION_SECRET}

NEXT_PUBLIC_SITE_URL=https://${DOMAIN}

VIETQR_BANK_BIN=970436
VIETQR_BANK_NAME=Vietcombank
VIETQR_ACCOUNT_NO=
VIETQR_ACCOUNT_NAME=SEEME HOMESTAY
VIETQR_TEMPLATE=compact2
PAYMENT_WEBHOOK_SECRET=${WEBHOOK_SECRET}

# Optional Email (SMTP Gmail App Password or Resend API)
EMAIL_FROM=SEEME Homestay <booking@${DOMAIN}>
SMTP_HOST=
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASS=
RESEND_API_KEY=

# Optional Zalo OA
ZALO_OA_ACCESS_TOKEN=
ZALO_OA_ID=
ZALO_OWNER_USER_ID=
EOF
  chmod 600 "$APP_DIR/.env"
  CREATED_NEW_ENV=1
else
  CREATED_NEW_ENV=0
  echo "    File .env da ton tai — giu nguyen cau hinh va mat khau DB cu."
fi

mkdir -p "$APP_DIR/public/uploads"

echo "==> [6/7] Cai dat thu vien, khoi tao du lieu & build Next.js..."
cd "$APP_DIR"
npm ci
set -a
# shellcheck disable=SC1091
source "$APP_DIR/.env"
set +a
npm run db:seed
npm run build

pm2 delete seemee-web >/dev/null 2>&1 || true
pm2 start npm --name "seemee-web" -- start
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

echo "==> [7/7] Cai dat Caddy (HTTPS mien phi tu dong) & bat tuong lua UFW..."
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

cp "$APP_DIR/deploy/Caddyfile" /etc/caddy/Caddyfile
sed -i "s/seemehomestay\.vn/${DOMAIN}/g" /etc/caddy/Caddyfile
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy

ufw allow OpenSSH >/dev/null 2>&1 || true
ufw allow 80/tcp >/dev/null 2>&1 || true
ufw allow 443/tcp >/dev/null 2>&1 || true
ufw --force enable >/dev/null 2>&1 || true

echo ""
echo "=================================================================="
echo "  DEPLOY SEEME HOMESTAY THANH CONG!"
echo "  Website: https://${DOMAIN}"
echo "  Admin:   https://${DOMAIN}/admin"
if [ "$CREATED_NEW_ENV" -eq 1 ]; then
  echo "  Admin User: admin"
  echo "  Admin Pass: ${ADMIN_PASS}"
  echo "  (Hay luu lai mat khau nay — luu trong ${APP_DIR}/.env)"
fi
echo "=================================================================="

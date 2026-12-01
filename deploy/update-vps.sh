#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# SEEME Homestay — Cap nhat code moi tu GitHub len VPS
# Cach chay: sudo bash /var/www/seemee/deploy/update-vps.sh
# ==============================================================================

APP_DIR="${APP_DIR:-/var/www/seemee}"
cd "$APP_DIR"

echo "==> Keo code moi nhat tu GitHub (main)..."
git fetch origin main
git reset --hard origin/main

echo "==> Cai thu vien & build lai Next.js..."
npm ci
npm run build

echo "==> Khoi dong lai dich vu seemee-web..."
pm2 reload seemee-web || pm2 restart seemee-web
pm2 save

echo "==> Hoan tat! Kiem tra https://seemehomestay.vn/api/health"
curl -fsS http://127.0.0.1:3000/api/health && echo ""

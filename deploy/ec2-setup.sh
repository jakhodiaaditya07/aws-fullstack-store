#!/usr/bin/env bash
set -euo pipefail

# Ubuntu 22.04 / 24.04 LTS bootstrap script for AWS EC2
# Usage: chmod +x deploy/ec2-setup.sh && ./deploy/ec2-setup.sh

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

echo "==> [1/6] Updating system packages and installing Nginx + build tools..."
sudo apt-get update -y
sudo apt-get install -y curl git nginx build-essential python3

echo "==> [2/6] Installing Node.js 20 LTS..."
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> [3/6] Installing PM2 process manager..."
if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi

echo "==> [4/6] Installing Node dependencies and preparing .env..."
npm ci --omit=dev || npm install --omit=dev

if [ ! -f .env ]; then
  cp .env.example .env
  RANDOM_SECRET="$(openssl rand -hex 32)"
  sed -i "s|NODE_ENV=development|NODE_ENV=production|g" .env
  sed -i "s|replace-with-a-long-random-secret-key|${RANDOM_SECRET}|g" .env
  echo "Created .env with generated JWT_SECRET. Update ADMIN_PASSWORD in .env before public launch!"
fi

mkdir -p data

echo "==> [5/6] Starting app with PM2 and enabling boot persistence..."
pm2 start ecosystem.config.cjs
pm2 save
sudo env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$USER" --hp "$HOME" | tail -n 1 | bash || true

echo "==> [6/6] Configuring Nginx reverse proxy on port 80..."
sudo cp deploy/nginx.conf /etc/nginx/sites-available/novamarket
sudo ln -sf /etc/nginx/sites-available/novamarket /etc/nginx/sites-enabled/novamarket
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx

echo ""
echo "Deployment complete!"
echo "Verify health endpoint: curl http://localhost/api/health"
echo "Visit your EC2 Public IPv4 address in your browser (ensure AWS Security Group allows HTTP port 80)."

#!/bin/bash
# MetroDocs: one-time setup for a fresh Ubuntu 24.04 EC2 machine.
# Paste this whole file into "User data" when launching the instance; it runs once, as root,
# on first boot. Progress is logged to /var/log/metrodocs-setup.log.
# It does NOT start the app: the .env with your secrets is added by hand afterwards
# (see deploy/README.md), then deploy/update.sh starts everything.
set -euxo pipefail
exec > >(tee -a /var/log/metrodocs-setup.log) 2>&1

REPO_URL="https://github.com/ashmikaverma21/metrodocs.git"
APP_DIR="/opt/metrodocs"

# 1. Swap: 2 GB RAM plus 2 GB swap keeps the React build and seven Node processes from running out of memory.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 2. Docker Engine + Compose plugin from Docker's official apt repository.
apt-get update
apt-get install -y ca-certificates curl git
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
usermod -aG docker ubuntu   # the ubuntu user can run docker without sudo (after logging in again)

# 3. The code. A private repo cannot be cloned here without a token: clone it by hand later instead.
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO_URL" "$APP_DIR" || echo "Clone failed (private repo?). Clone it by hand: see deploy/README.md"
fi
mkdir -p "$APP_DIR"
chown -R ubuntu:ubuntu "$APP_DIR"

echo "MetroDocs setup finished"

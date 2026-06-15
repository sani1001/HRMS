#!/bin/bash
set -e

echo "=============================================="
echo "  Artelus HRMS Portal — Server Setup Script"
echo "=============================================="

# ── 1. Install dependencies ──────────────────────
echo ""
echo "[1/5] Installing Docker and Git..."
sudo apt-get update -qq
sudo apt-get install -y docker.io docker-compose-v2 git

# ── 2. Enable Docker on boot ─────────────────────
echo ""
echo "[2/5] Enabling Docker to start on boot..."
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

# ── 3. Create .env if missing ────────────────────
echo ""
echo "[3/5] Setting up .env file..."
if [ ! -f .env ]; then
    cp .env.example .env
    echo ""
    echo "  ⚠  .env file created from .env.example"
    echo "  ⚠  Please fill in your values now:"
    echo ""
    nano .env
else
    echo "  .env already exists — skipping."
fi

# ── 4. Build and start containers ────────────────
echo ""
echo "[4/5] Building and starting all containers..."
sudo docker compose -f docker-compose.prod.yml up --build -d

# ── 5. Verify ────────────────────────────────────
echo ""
echo "[5/5] Verifying containers are running..."
sudo docker compose -f docker-compose.prod.yml ps

# ── Done ─────────────────────────────────────────
echo ""
echo "=============================================="
echo "  Setup complete!"
echo ""
echo "  App is running at: http://$(hostname -I | awk '{print $1}')"
echo ""
echo "  To view logs:   docker compose -f docker-compose.prod.yml logs -f"
echo "  To stop:        docker compose -f docker-compose.prod.yml down"
echo "  To restart:     docker compose -f docker-compose.prod.yml restart"
echo "=============================================="

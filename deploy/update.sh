#!/bin/bash
# Start MetroDocs on the server, or update it to the latest code on GitHub.
# Run on the server from the project folder:  bash deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "No .env here. Create it first (copy deploy/env.production.example and fill it in)." >&2
  exit 1
fi

git pull --ff-only
docker compose --profile app up -d --build
docker image prune -f >/dev/null   # drop the old image layers so the disk does not fill up
docker compose --profile app ps
echo
echo "Done. Logs: docker compose --profile app logs -f --tail 50"

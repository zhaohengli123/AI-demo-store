#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if [[ -n "${APP_PORT:-}" ]]; then
  PORT="$APP_PORT"
else
  PORT=8000
  while /usr/bin/nc -z 127.0.0.1 "$PORT" >/dev/null 2>&1; do
    PORT=$((PORT + 1))
  done
fi

if [[ ! -x ".venv/bin/python" ]]; then
  echo "Missing .venv. Create it and install backend/requirements.txt first."
  exit 1
fi

if ! ".venv/bin/python" -c "import fastapi, uvicorn" >/dev/null 2>&1; then
  echo "FastAPI or Uvicorn is missing from .venv."
  exit 1
fi

if [[ ! -f "backend/data/sf_global_insight.db" ]]; then
  echo "Generating deterministic demo database..."
  ".venv/bin/python" backend/scripts/generate_demo_db.py
fi

if [[ ! -f "frontend/dist/index.html" ]]; then
  echo "Missing frontend/dist. Run the frontend build before using this lightweight runtime."
  exit 1
fi

echo "SF Global Insight AI: http://127.0.0.1:${PORT}"
exec ".venv/bin/python" -m uvicorn backend.app.main:app --host 127.0.0.1 --port "$PORT"


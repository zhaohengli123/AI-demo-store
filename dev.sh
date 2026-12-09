#!/bin/zsh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

NODE_FALLBACK="/Users/lizhaoheng/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin"
PNPM_FALLBACK="/Users/lizhaoheng/.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/fallback"
export PATH="${NODE_FALLBACK}:${PNPM_FALLBACK}:$PATH"

cleanup() {
  if [[ -n "${API_PID:-}" ]]; then
    kill "$API_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

".venv/bin/python" -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 &
API_PID=$!

cd frontend
CI=true pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1 --port 5173


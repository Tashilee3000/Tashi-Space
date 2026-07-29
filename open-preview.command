#!/bin/zsh

SITE_DIR="/Users/tashi/Documents/Codex/2026-06-12/https-www-sxl-cn-s-sites/outputs/scroll-3d-fragments-demo"
PRIMARY_PORT="8766"
FALLBACK_PORT="8767"
LOG_FILE="/tmp/the-space-of-tashi-lee-preview.log"

start_preview() {
  local port="$1"
  cd "$SITE_DIR" || exit 1
  nohup python3 -m http.server "$port" --bind 127.0.0.1 >"$LOG_FILE" 2>&1 &
  sleep 1
}

if curl -fs "http://127.0.0.1:${PRIMARY_PORT}/index.html" >/dev/null 2>&1; then
  open "http://localhost:${PRIMARY_PORT}/index.html"
  exit 0
fi

if nc -z 127.0.0.1 "$PRIMARY_PORT" >/dev/null 2>&1; then
  start_preview "$FALLBACK_PORT"
  open "http://localhost:${FALLBACK_PORT}/index.html"
  exit 0
fi

start_preview "$PRIMARY_PORT"
open "http://localhost:${PRIMARY_PORT}/index.html"

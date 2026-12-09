#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
if [ "${GITHUB_USER,,}" != "cauchychen-ht" ]; then
  echo "The homepage editor runs in its owner's codespace."
  exit 0
fi
if [ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain --untracked-files=no)" ]; then
  git pull --ff-only origin main || echo "Continuing with existing checkout."
fi
export STATS_DIR="$(git rev-parse --absolute-git-dir)/ke-chen-admin"
mkdir -p "$STATS_DIR"
chmod 700 "$STATS_DIR"
if curl --silent --fail --max-time 2 http://127.0.0.1:4181/ >/dev/null; then exit 0; fi
nohup node admin/server.mjs >"$STATS_DIR/server.log" 2>&1 </dev/null &

#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
owner=$(printf '%s' "${GITHUB_USER:-}" | tr '[:upper:]' '[:lower:]')
if [ -z "$owner" ] && command -v gh >/dev/null 2>&1; then
  owner=$(gh api user --jq '.login | ascii_downcase' 2>/dev/null || true)
fi
if [ "$owner" != "cauchychen-ht" ]; then
  echo "请使用 CauchyChen-HT 的 GitHub Codespace 启动管理台。" >&2
  exit 1
fi
export STATS_DIR="$(git rev-parse --absolute-git-dir)/ke-chen-admin"
mkdir -p "$STATS_DIR"
chmod 700 "$STATS_DIR"
# Startup and editor attachment can overlap during a Codespaces resume.
exec 9>"$STATS_DIR/start.lock"
flock -w 60 9 || exit 1
if [ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain --untracked-files=no)" ]; then
  git pull --ff-only origin main || echo "Continuing with existing checkout."
fi
setsid -f bash .devcontainer/update-geo.sh "$STATS_DIR/geo" 9>&- >"$STATS_DIR/geo-update.log" 2>&1 </dev/null
if [ -z "${HOMEPAGE_ADMIN_VERIFIER:-}" ] && [ -r "$STATS_DIR/password-verifier" ]; then
  HOMEPAGE_ADMIN_VERIFIER=$(cat "$STATS_DIR/password-verifier")
  export HOMEPAGE_ADMIN_VERIFIER
fi
ready() {
  curl --silent --fail --max-time 2 http://127.0.0.1:4181/ | grep -Fq 'id="signin"'
}
if ! ready; then
  if ! node --input-type=module -e 'import "node:sqlite"' >/dev/null 2>&1; then
    echo "当前 Node.js 无法加载 SQLite。请在此 Codespace 中使用仓库配置的 Node.js 24 后重试。" >&2
    exit 1
  fi
  # A separate session outlives the lifecycle command's process group.
  setsid -f flock --nonblock --no-fork "$STATS_DIR/service.lock" bash .devcontainer/run-admin.sh 9>&- >>"$STATS_DIR/server.log" 2>&1 </dev/null
  attempt=0
  until ready; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 20 ]; then
      echo "管理台未能在 4181 启动，诊断日志位于 $STATS_DIR/server.log" >&2
      exit 1
    fi
    sleep 1
  done
fi
echo "管理台已就绪 (http://localhost:4181)。如果端口页为空，请点「转发端口」，输入 4181 并回车。"
if [ -n "${CODESPACE_NAME:-}" ] && [ -n "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]; then
  printf '管理台登录地址：https://%s-4181.%s/\n' "$CODESPACE_NAME" "$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
fi

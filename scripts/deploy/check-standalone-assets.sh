#!/usr/bin/env bash
# 不启动容器的部署资产验收：shell 语法 + 隔离 env 的真实 compose 展开。
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPTS=(
  "$ROOT_DIR/scripts/deploy/standalone-release.sh"
  "$ROOT_DIR/scripts/deploy/remote-standalone-release.sh"
  "$ROOT_DIR/scripts/backup/standalone-backup.sh"
  "$ROOT_DIR/scripts/backup/standalone-backup-heartbeat.sh"
)
bash -n "${SCRIPTS[@]}"
command -v docker >/dev/null 2>&1 || { echo '缺少 docker CLI' >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo '缺少 compose v2' >&2; exit 1; }

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
cp "$ROOT_DIR/.env.prod.example" "$TMP_DIR/.env.prod"
cp "$ROOT_DIR/.env.postgres.prod.example" "$TMP_DIR/.env.postgres"
DEPLOY_ROOT="$TMP_DIR" WOWDB_IMAGE='registry.example.com/namespace/acore-wowdb:main-0000000' \
  docker compose --env-file "$TMP_DIR/.env.prod" \
  -f "$ROOT_DIR/docker/docker-compose.prod.yml" config >"$TMP_DIR/rendered.yml"
grep -q 'wowdb-app' "$TMP_DIR/rendered.yml" || { echo '缺少 Caddy 上游网络别名' >&2; exit 1; }
if grep -q 'published:' "$TMP_DIR/rendered.yml"; then
  echo '独立生产栈不得发布宿主端口' >&2
  exit 1
fi
printf 'Standalone deployment assets: OK\n'

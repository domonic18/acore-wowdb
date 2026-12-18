#!/usr/bin/env bash
# 统一的 docker compose 调用入口：固定项目名 acore-wowdb 与 --env-file .env（compose 默认只在 compose 文件同目录找 .env）
# 用法：scripts/compose.sh dev|prod [docker compose 参数…]（dev = docker-compose.dev.yml，prod = docker-compose.yml）
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
case "${1:-}" in
  dev) COMPOSE_FILE="docker/docker-compose.dev.yml" ;;
  prod) COMPOSE_FILE="docker/docker-compose.yml" ;;
  *)
    echo "用法：$0 dev|prod [docker compose 参数…]" >&2
    exit 1
    ;;
esac
shift

cd "$ROOT_DIR"
exec docker compose -f "$COMPOSE_FILE" -p acore-wowdb --env-file .env "$@"

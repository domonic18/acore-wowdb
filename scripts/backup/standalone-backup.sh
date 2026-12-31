#!/usr/bin/env bash
# 独立生产 PG 备份：容器内 pg_dump → 宿主临时文件 → pg_restore 目录校验与表数下限 → 原子落盘。
# 成功前不进入保留期台账；失败只删除本次临时文件，不碰既有备份与数据库。
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ASSET_ROOT="${DEPLOY_ASSET_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
DEPLOY_ROOT="${DEPLOY_ROOT:?必须设置 DEPLOY_ROOT}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
MIN_TABLES="${BACKUP_MIN_TABLES:-39}"
ENV_FILE="$DEPLOY_ROOT/.env.prod"
COMPOSE_FILE="$ASSET_ROOT/docker/docker-compose.prod.yml"
BACKUP_DIR="$DEPLOY_ROOT/workspace/backups"

[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || { echo '保留期必须是非负整数' >&2; exit 1; }
[[ "$MIN_TABLES" =~ ^[0-9]+$ ]] || { echo '表数下限必须是非负整数' >&2; exit 1; }
[ -f "$ENV_FILE" ] && [ -f "$COMPOSE_FILE" ] || { echo '缺少生产 env 或 compose' >&2; exit 1; }
mkdir -p "$BACKUP_DIR"

DB_NAME="$(sed -n 's/^WOWDB_PG_DATABASE=//p' "$ENV_FILE" | tail -n 1)"
DB_NAME="${DB_NAME:-acore_wowdb}"
[[ "$DB_NAME" =~ ^[a-z_][a-z0-9_]{0,54}$ ]] || { echo '非法数据库名' >&2; exit 1; }
export DEPLOY_ROOT
COMPOSE=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" -p acore-wowdb-prod)

STAMP="$(date -u +%Y%m%d_%H%M%S)"
FINAL_FILE="$BACKUP_DIR/wowdb_production_${STAMP}.dump"
TMP_FILE="$FINAL_FILE.tmp"
LIST_FILE="$FINAL_FILE.list.tmp"
cleanup() { rm -f "$TMP_FILE" "$LIST_FILE"; }
trap cleanup EXIT

printf '[backup] 导出 %s\n' "$DB_NAME"
"${COMPOSE[@]}" exec -T postgres pg_dump -U postgres -d "$DB_NAME" --format=custom >"$TMP_FILE"
BYTES="$(wc -c <"$TMP_FILE" | tr -d ' ')"
[ "$BYTES" -gt 1024 ] || { echo '备份体积异常，拒绝落台账' >&2; exit 1; }
"${COMPOSE[@]}" exec -T postgres pg_restore --list <"$TMP_FILE" >"$LIST_FILE"
TABLES="$(awk '$4 == "TABLE" && $5 != "DATA" {n++} END {print n+0}' "$LIST_FILE")"
[ "$TABLES" -ge "$MIN_TABLES" ] || {
  printf '[backup] 目录校验失败：表数 %s，低于下限 %s\n' "$TABLES" "$MIN_TABLES" >&2
  exit 1
}
mv "$TMP_FILE" "$FINAL_FILE"

if command -v sha256sum >/dev/null 2>&1; then
  HASH="$(sha256sum "$FINAL_FILE" | cut -d' ' -f1)"
else
  HASH="$(shasum -a 256 "$FINAL_FILE" | cut -d' ' -f1)"
fi
printf '%s  %s\n' "$HASH" "$(basename "$FINAL_FILE")" >"$FINAL_FILE.sha256"
printf '[backup] 完成：%s 字节，%s 张表，sha256 已落盘\n' "$BYTES" "$TABLES"

# 只清理本环境自己的已完成备份；临时文件与其他前缀永不匹配。
find "$BACKUP_DIR" -maxdepth 1 -type f \
  \( -name 'wowdb_production_*.dump' -o -name 'wowdb_production_*.dump.sha256' \) \
  -mtime +"$RETENTION_DAYS" -print -delete
trap - EXIT

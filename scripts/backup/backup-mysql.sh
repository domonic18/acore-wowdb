#!/usr/bin/env bash
# MySQL 逻辑备份：mysqldump 单事务导出 → gzip → 原子 mv；自动清理超过保留期的历史备份
# 口径说明：wowdb_* 业务表可由 wowdb-sync 重算，但 wowdb_sys_mcp_tokens 与 wowdb_sys_mcp_audit 必须纳入备份
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

ENV_NAME="${APP_ENV:-development}"
DB_HOST="${WOWDB_MYSQL_HOST:-127.0.0.1}"
DB_PORT="${WOWDB_MYSQL_PORT:-3306}"
DB_USER="${WOWDB_MYSQL_USER:-root}"
DB_PASSWORD="${WOWDB_MYSQL_PASSWORD:?请在 .env 中配置 WOWDB_MYSQL_PASSWORD}"
DB_NAME="${WOWDB_MYSQL_DATABASE:-acore_wowdb}"
BACKUP_DIR="${BACKUP_DIR:-./workspace/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
TMP_FILE="${BACKUP_DIR}/wowdb_${ENV_NAME}_${TIMESTAMP}.sql.gz.tmp"
FINAL_FILE="${BACKUP_DIR}/wowdb_${ENV_NAME}_${TIMESTAMP}.sql.gz"

cleanup_tmp() {
  rm -f "$TMP_FILE"
}
trap cleanup_tmp EXIT

echo "[backup] 导出 ${DB_NAME}@${DB_HOST}:${DB_PORT} → ${FINAL_FILE}"
# 密码走 MYSQL_PWD，避免明文出现在进程参数列表中
MYSQL_PWD="$DB_PASSWORD" mysqldump \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --user="$DB_USER" \
  --single-transaction \
  --routines \
  --triggers \
  "$DB_NAME" | gzip -c >"$TMP_FILE"

# gzip 完整成功后才 mv，杜绝中途中断留下损坏的半截备份
mv "$TMP_FILE" "$FINAL_FILE"
trap - EXIT
echo "[backup] 完成：$(du -h "$FINAL_FILE" | cut -f1)"

echo "[backup] 清理超过 ${RETENTION_DAYS} 天的历史备份"
find "$BACKUP_DIR" -maxdepth 1 -type f -name "wowdb_${ENV_NAME}_*.sql.gz" -mtime +"$RETENTION_DAYS" -print -delete

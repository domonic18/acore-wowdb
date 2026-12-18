#!/usr/bin/env bash
# PostgreSQL 逻辑备份：pg_dump 自定义格式（-Fc，可经 pg_restore 选表恢复）→ 原子 mv；自动清理超过保留期的历史备份
# 口径说明：wowdb_* 业务表可由 wowdb-sync 重算，但 wowdb_sys_mcp_tokens 与 wowdb_sys_mcp_audit 必须纳入备份
# 宿主机未装 pg_dump（pg_dump 版本须 ≥ 服务端 16）时改经 compose 的 postgres 容器导出：容器内走本地 socket（trust）无需密码，
# 只适用于本机 compose 栈（忽略 WOWDB_PG_HOST / WOWDB_PG_PORT）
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
DB_HOST="${WOWDB_PG_HOST:-127.0.0.1}"
DB_PORT="${WOWDB_PG_PORT:-5432}"
DB_USER="${WOWDB_PG_USER:-postgres}"
DB_NAME="${WOWDB_PG_DATABASE:-acore_wowdb}"
BACKUP_DIR="${BACKUP_DIR:-./workspace/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"
TMP_FILE="${BACKUP_DIR}/wowdb_${ENV_NAME}_${TIMESTAMP}.dump.tmp"
FINAL_FILE="${BACKUP_DIR}/wowdb_${ENV_NAME}_${TIMESTAMP}.dump"

cleanup_tmp() {
  rm -f "$TMP_FILE"
}
trap cleanup_tmp EXIT

if command -v pg_dump >/dev/null 2>&1; then
  : "${WOWDB_PG_PASSWORD:?请在 .env 中配置 WOWDB_PG_PASSWORD}"
  echo "[backup] 导出 ${DB_NAME}@${DB_HOST}:${DB_PORT} → ${FINAL_FILE}"
  # 密码走 PGPASSWORD，避免明文出现在进程参数列表中
  PGPASSWORD="$WOWDB_PG_PASSWORD" pg_dump \
    --host="$DB_HOST" \
    --port="$DB_PORT" \
    --username="$DB_USER" \
    --format=custom \
    --file="$TMP_FILE" \
    "$DB_NAME"
else
  echo "[backup] 宿主机未安装 pg_dump，改经 compose 容器导出 ${DB_NAME} → ${FINAL_FILE}"
  # -T 关闭伪终端，保证二进制流原样落盘
  docker compose -f docker/docker-compose.dev.yml -p acore-wowdb --env-file .env \
    exec -T postgres pg_dump \
    --username="$DB_USER" \
    --format=custom \
    "$DB_NAME" >"$TMP_FILE"
fi

# pg_dump 完整成功后才 mv，杜绝中途中断留下损坏的半截备份
mv "$TMP_FILE" "$FINAL_FILE"
trap - EXIT
echo "[backup] 完成：$(du -h "$FINAL_FILE" | cut -f1)"

echo "[backup] 清理超过 ${RETENTION_DAYS} 天的历史备份"
find "$BACKUP_DIR" -maxdepth 1 -type f -name "wowdb_${ENV_NAME}_*.dump" -mtime +"$RETENTION_DAYS" -print -delete

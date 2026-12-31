#!/usr/bin/env bash
# 备份心跳与备份执行分离：最新有效 dump 超过阈值即非零退出，由 cron/告警包装器播报。
set -euo pipefail
DEPLOY_ROOT="${DEPLOY_ROOT:?必须设置 DEPLOY_ROOT}"
MAX_AGE_HOURS="${BACKUP_MAX_AGE_HOURS:-26}"
BACKUP_DIR="$DEPLOY_ROOT/workspace/backups"
[[ "$MAX_AGE_HOURS" =~ ^[1-9][0-9]*$ ]] || { echo '心跳阈值必须是正整数' >&2; exit 1; }

LATEST="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'wowdb_production_*.dump' -print 2>/dev/null | sort | tail -n 1)"
[ -n "$LATEST" ] || { echo '[backup-heartbeat] 没有有效备份' >&2; exit 1; }
if stat -c %Y "$LATEST" >/dev/null 2>&1; then
  MTIME="$(stat -c %Y "$LATEST")"
else
  MTIME="$(stat -f %m "$LATEST")"
fi
NOW="$(date +%s)"
AGE_HOURS=$(( (NOW - MTIME) / 3600 ))
[ "$AGE_HOURS" -le "$MAX_AGE_HOURS" ] || {
  printf '[backup-heartbeat] 最新备份已超过 %s 小时：%s\n' "$MAX_AGE_HOURS" "$(basename "$LATEST")" >&2
  exit 1
}
printf '[backup-heartbeat] 正常：最新备份 %s 小时前\n' "$AGE_HOURS"

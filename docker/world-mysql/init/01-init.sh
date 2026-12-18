#!/usr/bin/env bash
# 首次初始化（数据目录为空时由 mysql 官方入口脚本执行一次）：建只读账号供离线同步器 / 集成测试读取 acore_world（仅 SELECT，源库只读红线见根 CLAUDE.md §1）
# 手动重放：docker compose -f docker/docker-compose.dev.yml -p acore-wowdb --env-file .env --profile world-mysql exec world-mysql bash /docker-entrypoint-initdb.d/01-init.sh
set -euo pipefail

: "${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD 未设置}"
: "${ACORE_WORLD_MYSQL_USER:?ACORE_WORLD_MYSQL_USER 未设置}"
: "${ACORE_WORLD_MYSQL_PASSWORD:?ACORE_WORLD_MYSQL_PASSWORD 未设置}"

readonly WORLD_DB="${MYSQL_DATABASE:-acore_world}"

# 初始化期间入口脚本起的临时实例只监听本地 socket（skip-networking）；密码经环境变量传入，不进 mysql 的进程参数列表
mysql_root() {
  MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot
}

# SQL 字面量：反斜杠与单引号各翻倍
sql_literal() {
  local value="$1"
  value="${value//\\/\\\\}"
  printf "'%s'" "${value//\'/\'\'}"
}

# 标识符（库名）：反引号翻倍；GRANT 里库名是标识符而非字符串，写成单引号会 1064
sql_identifier() {
  local value="$1"
  # shellcheck disable=SC2016
  printf '`%s`' "${value//\`/\`\`}"
}

USER_SQL="$(sql_literal "$ACORE_WORLD_MYSQL_USER")"
PASSWORD_SQL="$(sql_literal "$ACORE_WORLD_MYSQL_PASSWORD")"
DB_SQL="$(sql_identifier "$WORLD_DB")"

echo "[init] 创建只读账号 ${ACORE_WORLD_MYSQL_USER}@% → ${WORLD_DB}"
mysql_root <<SQL
CREATE USER IF NOT EXISTS ${USER_SQL}@'%' IDENTIFIED BY ${PASSWORD_SQL};
GRANT SELECT ON ${DB_SQL}.* TO ${USER_SQL}@'%';
SQL
echo "[init] 完成"

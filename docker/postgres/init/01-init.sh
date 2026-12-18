#!/usr/bin/env bash
# 首次初始化（数据目录为空时由官方入口脚本以超级用户执行一次；手动重放：docker compose exec postgres bash /docker-entrypoint-initdb.d/01-init.sh）
# 职责：建角色（wowdb_sync 建表 / 切表 = 三库 owner，wowdb_app 线上运行时只读 + 控制表写入，wowdb_dev 仅开发且密码非空时才建）、
#       建三库（C 排序 = 汉字按码点且不受 glibc 排序版本漂移影响、C.UTF-8 ctype = lower() 对带重音拉丁字母有效、template0 才允许指定排序规则）、
#       每库装 pg_bigm、为后续建表者预设默认权限（SELECT / identity 序列 USAGE 授予 wowdb_app）。
# 控制表的写权限（tokens INSERT / UPDATE、audit INSERT / SELECT / DELETE、config SELECT / INSERT / UPDATE / DELETE）是表级权限，建不出表时无从授予，由 wowdb-sync migrate 在表建好后补（ensureRuntimeGrants）。
set -euo pipefail

: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD 未设置}"
: "${WOWDB_SYNC_PASSWORD:?WOWDB_SYNC_PASSWORD 未设置}"
: "${WOWDB_APP_PASSWORD:?WOWDB_APP_PASSWORD 未设置}"

SUPER_USER="${POSTGRES_USER:-postgres}"

# 初始化期间入口脚本起的临时实例只监听本地 socket（trust），无需密码
psql_super() {
  psql -v ON_ERROR_STOP=1 -X -q -U "$SUPER_USER" -d postgres "$@"
}

role_exists() {
  [ "$(psql_super -Atc "SELECT 1 FROM pg_roles WHERE rolname = '$1'")" = "1" ]
}

db_exists() {
  [ "$(psql_super -Atc "SELECT 1 FROM pg_database WHERE datname = '$1'")" = "1" ]
}

# 密码经 psql 变量传入（:'pw' 按字面量加引号），不经 shell 拼接；
# 坑注释：psql 只对标准输入的主循环做变量插值，-c 参数里的 :'pw' 会原样发给服务端报语法错误，所以这里必须走标准输入
create_role() {
  local role="$1" password="$2" options="${3:-}"
  if role_exists "$role"; then
    echo "[init] 角色 $role 已存在，跳过"
    return 0
  fi
  printf 'CREATE ROLE "%s" LOGIN PASSWORD %s %s\n' "$role" ":'pw'" "$options" |
    psql_super -v pw="$password"
  echo "[init] 已创建角色 $role"
}

# 之后会在这几个库里建表的角色：CI 的 migrate / 影子切表用 wowdb_sync，本地 make migrate 用 wowdb_dev
TABLE_OWNERS=(wowdb_sync)
create_role wowdb_sync "$WOWDB_SYNC_PASSWORD"
create_role wowdb_app "$WOWDB_APP_PASSWORD"
if [ -n "${WOWDB_DEV_PASSWORD:-}" ]; then
  create_role wowdb_dev "$WOWDB_DEV_PASSWORD" "SUPERUSER"
  TABLE_OWNERS+=(wowdb_dev)
fi

create_db() {
  local db="$1"
  if db_exists "$db"; then
    echo "[init] 库 $db 已存在，跳过建库"
  else
    psql_super -c "CREATE DATABASE \"$db\" OWNER wowdb_sync ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C.UTF-8' TEMPLATE template0"
    echo "[init] 已创建库 $db"
  fi
  psql -v ON_ERROR_STOP=1 -X -q -U "$SUPER_USER" -d "$db" \
    -c "CREATE EXTENSION IF NOT EXISTS pg_bigm"
  local owner
  for owner in "${TABLE_OWNERS[@]}"; do
    # 默认权限按「建表角色」生效：影子表 x__next 由 wowdb_sync 建，改名成 x 后授权随表保留
    psql -v ON_ERROR_STOP=1 -X -q -U "$SUPER_USER" -d "$db" \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE $owner IN SCHEMA public GRANT SELECT ON TABLES TO wowdb_app" \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE $owner IN SCHEMA public GRANT USAGE ON SEQUENCES TO wowdb_app"
  done
  echo "[init] 库 $db：pg_bigm 与默认权限已就绪"
}

create_db acore_wowdb
create_db acore_wowdb_test
create_db acore_wowdb_staging

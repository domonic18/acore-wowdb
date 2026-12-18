#!/usr/bin/env bash
# 向本地 acore_world 源库容器（make world-up 启动的 world-mysql）导入 SQL：<path> 可以是 AzerothCore 仓库根 / 其 data/sql 目录 / 任意含 *.sql 的目录 / 单个 .sql 文件
# 识别到 AzerothCore 布局时按 base → db_world（新版合并目录）→ updates → custom、目录内按文件名升序逐个导入；否则导入目录内全部 *.sql（升序）或单文件
# root 密码不进宿主机进程参数列表：容器内直接复用自身环境变量 MYSQL_ROOT_PASSWORD，宿主机脚本无需读取
set -euo pipefail

readonly USAGE='用法：make world-import ARGS="<path>"（或 bash scripts/dev/world-import.sh <path>）'

if [ "$#" -ne 1 ]; then
  echo "$USAGE" >&2
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
case "$1" in
  /*) INPUT_PATH="$1" ;;
  *) INPUT_PATH="$PWD/$1" ;;
esac
cd "$ROOT_DIR"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

readonly WORLD_DB="${ACORE_WORLD_MYSQL_DATABASE:-acore_world}"
readonly COMPOSE=(docker compose -f docker/docker-compose.dev.yml -p acore-wowdb --env-file .env --profile world-mysql)

FILES=()

# 兼容新旧版 AzerothCore 目录名：旧版 base/db_world + updates/db_world，新版两者合并为 db_world
collect_ac_files() {
  local root
  for root in "$1/base/db_world" "$1/db_world" "$1/updates/db_world" "$1/custom/db_world"; do
    if [ -d "$root" ]; then
      find "$root" -type f -name '*.sql' | LC_ALL=C sort
    fi
  done
}

if [ -f "$INPUT_PATH" ]; then
  FILES=("$INPUT_PATH")
elif [ -d "$INPUT_PATH" ]; then
  if [ -d "$INPUT_PATH/data/sql" ]; then
    SQL_ROOT="$INPUT_PATH/data/sql"
  else
    SQL_ROOT="$INPUT_PATH"
  fi
  if [ -d "$SQL_ROOT/base/db_world" ] || [ -d "$SQL_ROOT/db_world" ] || [ -d "$SQL_ROOT/updates/db_world" ] || [ -d "$SQL_ROOT/custom/db_world" ]; then
    while IFS= read -r line; do FILES+=("$line"); done < <(collect_ac_files "$SQL_ROOT")
  else
    while IFS= read -r line; do FILES+=("$line"); done < <(find "$SQL_ROOT" -maxdepth 1 -type f -name '*.sql' | LC_ALL=C sort)
  fi
else
  echo "[world-import] 路径不存在：$INPUT_PATH" >&2
  echo "$USAGE" >&2
  exit 1
fi

if [ "${#FILES[@]}" -eq 0 ]; then
  echo "[world-import] 未在 $INPUT_PATH 下找到任何 .sql 文件" >&2
  exit 1
fi

# 初始化期间官方入口只起 skip-networking 的临时实例，TCP 探针失败即视为未就绪（变量须在容器内展开，故用单引号）
# shellcheck disable=SC2016
if ! "${COMPOSE[@]}" exec -T world-mysql bash -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqladmin ping -h 127.0.0.1 -uroot --silent' >/dev/null 2>&1; then
  echo "[world-import] world-mysql 容器未运行或未就绪，请先执行 make world-up（首次启动初始化约 1 分钟）" >&2
  exit 1
fi

echo "[world-import] 目标库 ${WORLD_DB}，共 ${#FILES[@]} 个文件"
TOTAL_START="$SECONDS"
for file in "${FILES[@]}"; do
  START="$SECONDS"
  SIZE="$(du -h "$file" | cut -f1)"
  printf '[world-import] 导入 %s（%s）…' "${file#"$ROOT_DIR"/}" "$SIZE"
  # mysql 的 stdout 丢弃（纯 DDL/DML 导入无结果集），stderr 保留给报错；库名经 $0 传入，变量在容器内展开
  # shellcheck disable=SC2016
  if "${COMPOSE[@]}" exec -T world-mysql bash -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --default-character-set=utf8mb4 -uroot "$0"' "$WORLD_DB" <"$file" >/dev/null; then
    printf ' OK（%ss）\n' "$((SECONDS - START))"
  else
    printf ' 失败\n' >&2
    echo "[world-import] 导入中止：源库可能处于半初始化状态；重置：make world-down 后删除 workspace/world-mysql/data，再 make world-up 重新导入" >&2
    exit 1
  fi
done
echo "[world-import] 完成：${#FILES[@]} 个文件，总耗时 $((SECONDS - TOTAL_START))s"

#!/usr/bin/env bash
# 独立生产发布唯一入口：预检 →（可选）启动数据服务 → 只换 app → 版本核验 → 失败回滚。
# 不执行 git、数据库迁移/恢复、down、删卷或镜像清理；数据与凭据始终位于 DEPLOY_ROOT。
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ASSET_ROOT="${DEPLOY_ASSET_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
DEPLOY_ROOT="${DEPLOY_ROOT:-}"
IMAGE_REF=""
BOOTSTRAP=0

log() { printf '\n=== %s ===\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
usage() {
  cat >&2 <<'EOF'
用法：standalone-release.sh --deploy-root <绝对路径> --image <完整镜像引用> [--bootstrap]
  --deploy-root  保存 .env.prod、.env.postgres、workspace 与 .deploy-state
  --image        registry/.../acore-wowdb:main-<提交短号>；镜像须已导入部署机
  --bootstrap    首次显式启动 postgres/redis；不会自动建表或恢复数据
EOF
  exit 1
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --deploy-root) DEPLOY_ROOT="${2:-}"; shift 2 ;;
    --image) IMAGE_REF="${2:-}"; shift 2 ;;
    --bootstrap) BOOTSTRAP=1; shift ;;
    *) usage ;;
  esac
done

case "$DEPLOY_ROOT" in /*) ;; *) usage ;; esac
[[ "$IMAGE_REF" =~ ^[A-Za-z0-9._/@-]+:(main|develop)-[0-9a-f]{7,40}$ ]] || usage
[[ "$IMAGE_REF" =~ :main-[0-9a-f]{7,40}$ ]] || die '生产只接受 main-<提交短号> 镜像'

ENV_FILE="$DEPLOY_ROOT/.env.prod"
PG_ENV_FILE="$DEPLOY_ROOT/.env.postgres"
COMPOSE_FILE="$ASSET_ROOT/docker/docker-compose.prod.yml"
STATE_FILE="$DEPLOY_ROOT/.deploy-state"

[ -d "$DEPLOY_ROOT" ] || die "部署根不存在：$DEPLOY_ROOT"
[ -f "$ENV_FILE" ] || die '缺少 .env.prod'
[ -f "$PG_ENV_FILE" ] || die '缺少 .env.postgres'
[ -f "$COMPOSE_FILE" ] || die "缺少生产 compose：$COMPOSE_FILE"
command -v docker >/dev/null 2>&1 || die '缺少 docker CLI'
docker compose version >/dev/null 2>&1 || die '缺少 compose v2'
docker info >/dev/null 2>&1 || die '当前用户不能访问 Docker daemon'

env_get() {
  sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | tail -n 1
}
read_state_field() {
  [ -f "$STATE_FILE" ] || return 0
  sed -n "s/^$1=//p" "$STATE_FILE" | tail -n 1
}

export DEPLOY_ROOT
WOWDB_EDGE_NETWORK="$(env_get WOWDB_EDGE_NETWORK)"
export WOWDB_EDGE_NETWORK
[ -n "$WOWDB_EDGE_NETWORK" ] || die '.env.prod 缺少 WOWDB_EDGE_NETWORK'
export WOWDB_IMAGE="$IMAGE_REF"
COMPOSE=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" -p acore-wowdb-prod)

log '预检'
"${COMPOSE[@]}" config --quiet
docker image inspect "$IMAGE_REF" >/dev/null 2>&1 || die "应用镜像未预导入：$IMAGE_REF"
PG_IMAGE="$(env_get WOWDB_PG_IMAGE)"
PG_IMAGE="${PG_IMAGE:-acore-wowdb-postgres:16-pg-bigm}"
docker image inspect "$PG_IMAGE" >/dev/null 2>&1 || die "PG 镜像未预导入：$PG_IMAGE"

normalize_arch() {
  case "$1" in aarch64 | arm64) printf 'arm64' ;; x86_64 | amd64) printf 'amd64' ;; *) printf '%s' "$1" ;; esac
}
HOST_ARCH="$(normalize_arch "$(docker info --format '{{.Architecture}}')")"
IMAGE_ARCH="$(normalize_arch "$(docker image inspect --format '{{.Architecture}}' "$IMAGE_REF")")"
PG_IMAGE_ARCH="$(normalize_arch "$(docker image inspect --format '{{.Architecture}}' "$PG_IMAGE")")"
[ "$HOST_ARCH" = "$IMAGE_ARCH" ] || die "应用镜像架构不符：镜像=$IMAGE_ARCH 宿主=$HOST_ARCH"
[ "$HOST_ARCH" = "$PG_IMAGE_ARCH" ] || die "PG 镜像架构不符：镜像=$PG_IMAGE_ARCH 宿主=$HOST_ARCH"

mkdir -p "$DEPLOY_ROOT/workspace/postgres/data" "$DEPLOY_ROOT/workspace/redis" \
  "$DEPLOY_ROOT/workspace/backups" "$DEPLOY_ROOT/workspace/logs"
if ! docker network inspect "$WOWDB_EDGE_NETWORK" >/dev/null 2>&1; then
  docker network create "$WOWDB_EDGE_NETWORK" >/dev/null
fi

PREVIOUS_IMAGE="$(read_state_field image)"
EXPECTED_SHA="${IMAGE_REF##*-}"

check_data_services() {
  "${COMPOSE[@]}" exec -T postgres pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1
  "${COMPOSE[@]}" exec -T redis redis-cli -h 127.0.0.1 ping 2>/dev/null | grep -q '^PONG$'
}
run_app() {
  WOWDB_IMAGE="$1" "${COMPOSE[@]}" up -d --wait --no-deps --no-build app
}
verify_app() {
  local body
  body="$("${COMPOSE[@]}" exec -T app wget -qO- http://127.0.0.1:9000/healthz 2>/dev/null)" || return 1
  [[ "$body" == *'"status":"ok"'* && "$body" == *"\"buildSha\":\"$EXPECTED_SHA\""* ]]
}
rollback_app() {
  [ -n "$PREVIOUS_IMAGE" ] || return 0
  [ "$PREVIOUS_IMAGE" != "$IMAGE_REF" ] || return 0
  log '新版本未通过验收，回滚应用镜像'
  docker image inspect "$PREVIOUS_IMAGE" >/dev/null 2>&1 || die "回滚镜像不存在：$PREVIOUS_IMAGE"
  WOWDB_IMAGE="$PREVIOUS_IMAGE" "${COMPOSE[@]}" up -d --wait --no-deps --no-build app \
    || die '回滚容器未恢复健康，请保留现场人工处理'
}

if [ "$BOOTSTRAP" = 1 ]; then
  log '首次启动数据服务（不执行迁移或恢复）'
  "${COMPOSE[@]}" up -d --wait --no-build postgres redis
else
  log '确认既有数据服务健康'
  check_data_services || die 'postgres/redis 不健康；首次部署须显式使用 --bootstrap'
fi

log "发布应用 ${IMAGE_REF##*:}"
if ! run_app "$IMAGE_REF"; then
  rollback_app
  exit 1
fi
if ! verify_app; then
  rollback_app
  die "健康检查版本不符：期望 buildSha=$EXPECTED_SHA"
fi

TMP_STATE="$(mktemp "$DEPLOY_ROOT/.deploy-state.tmp.XXXXXX")"
printf 'image=%s\nprevious_image=%s\nupdated_at=%s\n' \
  "$IMAGE_REF" "$PREVIOUS_IMAGE" "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" >"$TMP_STATE"
mv "$TMP_STATE" "$STATE_FILE"
log '发布完成；数据库与数据卷未改动'

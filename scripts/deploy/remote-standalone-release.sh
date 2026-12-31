#!/usr/bin/env bash
# CI/人工共用远端执行器：镜像中继 → 同步发布资产 → setsid 后台发布 → 轮询退出码。
# SSH 断开不中断远端发布；超时返回 124，此时不得直接重复触发。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DEPLOY_HOST="${DEPLOY_HOST:?必须设置 user@host}"
DEPLOY_PATH="${DEPLOY_PATH:?必须设置远端部署根}"
WOWDB_IMAGE="${WOWDB_IMAGE:?必须设置完整 main 镜像引用}"
WOWDB_PG_IMAGE="${WOWDB_PG_IMAGE:-acore-wowdb-postgres:16-pg-bigm}"
DEPLOY_SSH_KEY="${DEPLOY_SSH_KEY:-$HOME/.ssh/deploy_key}"
DEPLOY_KNOWN_HOSTS="${DEPLOY_KNOWN_HOSTS:-$HOME/.ssh/known_hosts}"
REMOTE_LOG="${REMOTE_LOG:-$DEPLOY_PATH/.deploy-log}"
REMOTE_EXIT="${REMOTE_EXIT:-$DEPLOY_PATH/.deploy-exit}"
POLL_INTERVAL="${POLL_INTERVAL:-15}"
MAX_WAIT_SECONDS="${MAX_WAIT_SECONDS:-1800}"

log() { printf '\n=== %s ===\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
[[ "$WOWDB_IMAGE" =~ ^[A-Za-z0-9._/@-]+:main-[0-9a-f]{7,40}$ ]] || die '只接受 main 不可变镜像 tag'
[[ "$WOWDB_PG_IMAGE" =~ ^[A-Za-z0-9._/@:-]+$ ]] || die 'PG 镜像引用含非法字符'
case "$DEPLOY_PATH" in /*) ;; *) die 'DEPLOY_PATH 必须是绝对路径' ;; esac
[[ "$DEPLOY_PATH" != *"'"* ]] || die 'DEPLOY_PATH 不能包含单引号'
[ -f "$DEPLOY_SSH_KEY" ] || die "私钥不存在：$DEPLOY_SSH_KEY"
[ -f "$DEPLOY_KNOWN_HOSTS" ] || die "known_hosts 不存在：$DEPLOY_KNOWN_HOSTS"

SSH_OPTS=(-i "$DEPLOY_SSH_KEY" -o StrictHostKeyChecking=yes
  -o ServerAliveInterval=30 -o ServerAliveCountMax=6 -o ConnectTimeout=20)
# 远端命令有意在本地展开目标主机；参数中的路径与镜像均已校验或经位置参数传递。
# shellcheck disable=SC2029
remote() { ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" "$@"; }

log '远端预检'
remote "test -d '$DEPLOY_PATH' && test -f '$DEPLOY_PATH/.env.prod' && test -f '$DEPLOY_PATH/.env.postgres' && docker compose version >/dev/null && docker info >/dev/null" \
  || die '远端部署根、env 或 Docker 未就绪'

relay_image() {
  local image="$1" allow_pull="$2"
  if remote "docker image inspect '$image' >/dev/null 2>&1"; then
    printf '远端已有镜像：%s\n' "$image"
    return 0
  fi
  if ! docker image inspect "$image" >/dev/null 2>&1; then
    [ "$allow_pull" = pull ] || die "远端和本机均无 PG 镜像：$image"
    docker pull "$image"
  fi
  printf '经 SSH 中继镜像：%s\n' "$image"
  docker save "$image" | gzip -1 | remote 'docker load'
}

log '镜像中继（部署机不访问外网 registry）'
relay_image "$WOWDB_IMAGE" pull
relay_image "$WOWDB_PG_IMAGE" no-pull

ASSETS=(
  docker/docker-compose.prod.yml
  docker/caddy/wowdb.caddy.example
  scripts/deploy/standalone-release.sh
  scripts/backup/standalone-backup.sh
  scripts/backup/standalone-backup-heartbeat.sh
  .env.prod.example
  .env.postgres.prod.example
)
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
TARBALL="$TMP_DIR/standalone-assets.tar.gz"
COPYFILE_DISABLE=1 tar -czf "$TARBALL" -C "$REPO_ROOT" "${ASSETS[@]}"
REMOTE_TARBALL="/tmp/acore-wowdb-standalone-$$.tar.gz"

log '同步发布资产（不覆盖 env 与 workspace）'
scp "${SSH_OPTS[@]}" "$TARBALL" "$DEPLOY_HOST:$REMOTE_TARBALL"
remote bash -s -- "$DEPLOY_PATH" "$REMOTE_TARBALL" <<'REMOTE'
set -euo pipefail
deploy_path="$1"
tarball="$2"
mkdir -p "$deploy_path/release"
tar --no-same-owner -xzf "$tarball" -C "$deploy_path/release"
rm -f "$tarball"
chmod 700 "$deploy_path/release/scripts/deploy/standalone-release.sh" \
  "$deploy_path/release/scripts/backup/standalone-backup.sh" \
  "$deploy_path/release/scripts/backup/standalone-backup-heartbeat.sh"
REMOTE

log '启动后台发布'
remote bash -s -- "$DEPLOY_PATH" "$WOWDB_IMAGE" "$REMOTE_LOG" "$REMOTE_EXIT" <<'REMOTE'
set -euo pipefail
deploy_path="$1"
image="$2"
log_file="$3"
exit_file="$4"
rm -f "$exit_file"
detacher=setsid
command -v setsid >/dev/null 2>&1 || detacher=nohup
"$detacher" bash -c '
  deploy_root="$1"; image="$2"; log_file="$3"; exit_file="$4"
  asset_root="$deploy_root/release"
  DEPLOY_ROOT="$deploy_root" DEPLOY_ASSET_ROOT="$asset_root" \
    bash "$asset_root/scripts/deploy/standalone-release.sh" \
    --deploy-root "$deploy_root" --image "$image" >"$log_file" 2>&1
  printf "%s" "$?" >"$exit_file"
' standalone-release "$deploy_path" "$image" "$log_file" "$exit_file" \
  </dev/null >/dev/null 2>&1 &
REMOTE

log "等待远端退出码（${POLL_INTERVAL}s 轮询）"
deadline=$(( $(date +%s) + MAX_WAIT_SECONDS ))
while :; do
  code="$(remote "cat '$REMOTE_EXIT' 2>/dev/null || true" || true)"
  code="$(printf '%s' "$code" | tr -cd '0-9')"
  if [ -n "$code" ]; then
    remote "cat '$REMOTE_LOG' 2>/dev/null || true" || true
    exit "$code"
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    remote "tail -n 50 '$REMOTE_LOG' 2>/dev/null || true" >&2 || true
    printf 'ERROR: 等待超时；远端发布可能仍在运行，先查日志，不要重复触发\n' >&2
    exit 124
  fi
  remote "tail -n 12 '$REMOTE_LOG' 2>/dev/null || true" || true
  sleep "$POLL_INTERVAL"
done

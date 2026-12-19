# 派生库镜像：PostgreSQL 16 + pg_bigm（wowdb_search_index 中文 2-gram GIN 索引的性能增强；非硬依赖——换用官方 postgres:16 镜像时 wowdb-sync migrate 会自动降级 pg_trgm / 无索引）
# pg_bigm 不在 PGDG apt 仓库（bookworm-pgdg 的 amd64 / arm64 索引均无此包），只能源码编译；版本与校验和钉死，升级时同步改这两个 ARG
# 坑注释：数据目录 /var/lib/postgresql/data 只适用于 PG ≤ 17 官方镜像（18 起改为 /var/lib/postgresql/<major>/docker），大版本升级须同步改 compose 挂载
FROM postgres:16-bookworm

ARG PG_BIGM_VERSION=v1.2-20261118
ARG PG_BIGM_SHA256=7bd01796351ade57f8faad1587be27cfaa0a5785f3d6cadc36631a4abaa0ec09

ADD --checksum=sha256:${PG_BIGM_SHA256} \
  https://github.com/pgbigm/pg_bigm/archive/refs/tags/${PG_BIGM_VERSION}.tar.gz /tmp/pg_bigm.tar.gz

# 基础镜像已配好 PGDG 源（postgresql-server-dev-16 直接可装），编译后把工具链全部清掉
RUN set -eux; \
  apt-get update; \
  apt-get install -y --no-install-recommends build-essential postgresql-server-dev-16; \
  mkdir -p /tmp/pg_bigm; \
  tar -xzf /tmp/pg_bigm.tar.gz -C /tmp/pg_bigm --strip-components=1; \
  make -C /tmp/pg_bigm USE_PGXS=1; \
  make -C /tmp/pg_bigm USE_PGXS=1 install; \
  apt-get purge -y --auto-remove build-essential postgresql-server-dev-16; \
  rm -rf /var/lib/apt/lists/* /tmp/pg_bigm /tmp/pg_bigm.tar.gz

# 数据目录为空时由官方入口脚本执行一次（角色 / 三库 / pg_bigm / 运行时角色默认权限）
COPY init/ /docker-entrypoint-initdb.d/

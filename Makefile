SHELL := /bin/bash
PROJECT := acore-wowdb
COMPOSE_DEV := docker compose -f docker/docker-compose.dev.yml -p $(PROJECT) --env-file .env
COMPOSE_PROD := docker compose -f docker/docker-compose.yml -p $(PROJECT) --env-file .env

.PHONY: help install dev dev-up dev-down world-up world-down world-import build check test coverage test-integration test-e2e up down logs migrate sync backup mcp-token config

help: ## 显示可用命令
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

install: ## 安装全部 workspace 依赖（锁定 lockfile）
	corepack enable
	pnpm install --frozen-lockfile

dev-up: ## 启动本地 PostgreSQL 16（含 pg_bigm）+ Redis 7 开发依赖栈（首次启动自动初始化三库与角色）
	$(COMPOSE_DEV) up -d

dev-down: ## 停止本地开发依赖栈（连带停止可选的 world-mysql 源库容器，数据保留）
	$(COMPOSE_DEV) --profile world-mysql down

world-up: ## 启动可选的本地 acore_world 源库（MySQL 8.0；make dev-up 不带此服务；首次启动自动初始化数据目录与只读账号）
	$(COMPOSE_DEV) --profile world-mysql up -d world-mysql

world-down: ## 停止并移除本地 acore_world 源库容器（数据保留在 workspace/world-mysql/data，彻底重置需删除该目录）
	$(COMPOSE_DEV) --profile world-mysql rm -sf world-mysql

world-import: ## 向本地 acore_world 源库导入 SQL（例：make world-import ARGS="/path/to/azerothcore/data/sql"；支持仓库根 / data/sql / 含 *.sql 的目录 / 单文件）
	bash scripts/dev/world-import.sh $(ARGS)

dev: dev-up ## 启动本地依赖栈并并行热重载 web + server
	pnpm --filter @acore-wowdb/shared --filter @acore-wowdb/db build
	pnpm --parallel --filter @acore-wowdb/web --filter @acore-wowdb/server dev

build: ## 全仓构建（含 apps/embed power.js 产出）
	pnpm -r build

check: ## 唯一质量闸门：类型检查 + Lint/格式 + 单元测试
	pnpm typecheck && pnpm lint && pnpm test

test: ## 运行全仓单元测试
	pnpm test

coverage: ## 运行全仓单元测试并强制各包覆盖率门槛（Vitest v8，门槛见各包 vitest.config.ts）
	pnpm --filter @acore-wowdb/shared --filter @acore-wowdb/db build
	pnpm -r --if-present test:coverage

test-integration: ## 运行集成测试（真实测试库 <库名>_test + Redis；连接串取自 .env 的 WOWDB_PG_URL，由各包 vitest.integration.config.ts 把库名重定向到 <基名>_test）
	pnpm --filter @acore-wowdb/shared --filter @acore-wowdb/db build
	cd apps/sync && REDIS_KEY_PREFIX=wowdb:test: LOG_LEVEL=silent node --env-file=../../.env ./node_modules/vitest/vitest.mjs run --config vitest.integration.config.ts
	cd apps/server && REDIS_KEY_PREFIX=wowdb:test: LOG_LEVEL=silent node --env-file=../../.env ./node_modules/vitest/vitest.mjs run --config vitest.integration.config.ts

test-e2e: ## 运行顶层 Playwright E2E 测试（需先 make up 并导出 E2E_BASE_URL）
	pnpm --dir e2e test:e2e

up: ## 启动本地全栈容器模拟栈（app + postgres + redis）
	$(COMPOSE_PROD) up -d --build

down: ## 停止本地全栈容器模拟栈
	$(COMPOSE_PROD) down

logs: ## 查看本地全栈容器日志
	$(COMPOSE_PROD) logs -f

sync: ## 本地执行离线同步器 wowdb-sync（默认 verify；例：make sync ARGS="full --entities items --limit 500"）
	pnpm --filter @acore-wowdb/sync start -- $(if $(ARGS),$(ARGS),verify)

migrate: ## 对派生库应用 packages/db/migrations/*.sql（幂等，需 .env 的 WOWDB_PG_URL；表齐后给运行时角色 wowdb_app 补控制表写权限）
	pnpm --filter @acore-wowdb/sync start -- migrate

backup: ## 执行 PostgreSQL 逻辑备份（pg_dump -Fc）并自动清理 14 天前旧包
	bash scripts/backup/backup-pg.sh

mcp-token: ## 执行 MCP 令牌 CLI（示例：make mcp-token ARGS="list"）
	pnpm --filter @acore-wowdb/server mcp:token -- $(ARGS)

config: ## 执行运行期系统配置 CLI（示例：make config ARGS="list"；写入 / 删除 / 令牌见 help）
	pnpm --filter @acore-wowdb/server run config -- $(ARGS)

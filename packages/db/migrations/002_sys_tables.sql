-- acore-wowdb 系统控制表 DDL（3 张，独立持久维护，绝不参与原子 RENAME TABLE 切换）
-- 运行时权限：wowdb_sys_sync_runs 仅 SELECT；wowdb_sys_mcp_audit 仅 INSERT；wowdb_sys_mcp_tokens 仅 SELECT + UPDATE

CREATE TABLE wowdb_sys_sync_runs (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sync_version       VARCHAR(32) NOT NULL,
  target_env         ENUM('staging','production') NOT NULL,
  status             ENUM('running','succeeded','failed') NOT NULL DEFAULT 'running',
  source_world_anchor VARCHAR(255) NOT NULL DEFAULT '',
  dbc_fingerprint    VARCHAR(64) NOT NULL DEFAULT '',
  stats_json         JSON NULL,
  duration_ms        INT UNSIGNED NULL,
  started_at         DATETIME(3) NOT NULL,
  finished_at        DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_sync_version (sync_version),
  KEY idx_env_status (target_env, status, started_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 仅存 SHA-256 哈希与掩码展示串，绝不落盘明文令牌
CREATE TABLE wowdb_sys_mcp_tokens (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name               VARCHAR(64) NOT NULL,
  token_hash         CHAR(64) NOT NULL,
  token_prefix       VARCHAR(64) NOT NULL,
  status             ENUM('active','revoked') NOT NULL DEFAULT 'active',
  scope              ENUM('read_public','read_full') NOT NULL DEFAULT 'read_public',
  allowed_tools_json JSON NULL,
  qps_limit          INT UNSIGNED NOT NULL DEFAULT 10,
  daily_limit        INT UNSIGNED NOT NULL DEFAULT 2000,
  expires_at         DATETIME(3) NULL,
  last_used_at       DATETIME(3) NULL,
  created_at         DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_token_hash (token_hash),
  KEY idx_status (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- MCP 调用审计（保留 90 天，由 wowdb-sync 或 CLI 定期清理）
CREATE TABLE wowdb_sys_mcp_audit (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  token_id     INT UNSIGNED NULL,
  token_name   VARCHAR(64) NOT NULL DEFAULT '',
  tool_name    VARCHAR(64) NOT NULL,
  args_summary VARCHAR(255) NOT NULL DEFAULT '',
  is_ok        TINYINT(1) NOT NULL,
  error_code   VARCHAR(32) NULL,
  result_count INT NULL,
  duration_ms  INT UNSIGNED NOT NULL,
  client_ip    VARCHAR(45) NOT NULL DEFAULT '',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_token_time (token_id, created_at DESC),
  KEY idx_tool_time (tool_name, created_at DESC),
  KEY idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

#!/usr/bin/env node
/**
 * 清理 EdgeOne 边缘缓存（CreatePurgeTask）。
 * 服务端对 /api/v1 的 200 响应发 public, max-age=3600，节点最多陈旧 1h：生产 sync 切表后必须清 /api/v1/；
 * /embed/power.js 等 1h 缓存文件变更后用 --type url 清单个 URL。
 *
 * 用法：node purge.mjs [--type prefix|url] <路径或完整 URL>...    （本地：make edge-purge ARGS="/api/v1/"）
 *
 * 环境变量：
 *   TENCENT_SECRET_ID / TENCENT_SECRET_KEY  腾讯云 API 密钥（CI 从 secrets 注入；本地缺省回落 ~/.tccli/default.credential）
 *   EO_ZONE_ID        站点 id（默认 lokta.cn 站点）
 *   EO_PURGE_HOST     相对路径拼用的协议与域名（默认 https://db.lokta.cn）
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import tencentcloud from 'tencentcloud-sdk-nodejs-teo';

const { Client } = tencentcloud.teo.v20220901;

const args = process.argv.slice(2);
let type = 'prefix';
if (args[0] === '--type') {
  type = args[1];
  args.splice(0, 2);
}
if (!['prefix', 'url'].includes(type)) {
  console.error('[edge-purge] --type 只能是 prefix 或 url');
  process.exit(1);
}
if (args.length === 0) {
  console.error('[edge-purge] 至少提供一个路径或完整 URL，例如 /api/v1/');
  process.exit(1);
}

const host = process.env.EO_PURGE_HOST ?? 'https://db.lokta.cn';
const targets = args.map((target) => (target.startsWith('https://') ? target : `${host}${target}`));

let secretId = process.env.TENCENT_SECRET_ID;
let secretKey = process.env.TENCENT_SECRET_KEY;
if (!secretId || !secretKey) {
  const credentialFile = join(homedir(), '.tccli', 'default.credential');
  if (existsSync(credentialFile)) {
    const credential = JSON.parse(readFileSync(credentialFile, 'utf8'));
    secretId = credential.secretId;
    secretKey = credential.secretKey;
  }
}
if (!secretId || !secretKey) {
  console.error(
    '[edge-purge] 缺少 TENCENT_SECRET_ID / TENCENT_SECRET_KEY，且 ~/.tccli/default.credential 不存在',
  );
  process.exit(1);
}

const client = new Client({
  credential: { secretId, secretKey },
  region: '',
  profile: { httpProfile: { endpoint: 'teo.tencentcloudapi.com' } },
});

try {
  const { JobId } = await client.CreatePurgeTask({
    ZoneId: process.env.EO_ZONE_ID ?? 'zone-3yuztju5ep42',
    Type: `purge_${type}`,
    Targets: targets,
  });
  console.log(`[edge-purge] 已提交 ${type} 清理：${targets.join(', ')}（JobId ${JobId}）`);
} catch (error) {
  console.error(`[edge-purge] 提交失败：${error.message}`);
  process.exit(1);
}

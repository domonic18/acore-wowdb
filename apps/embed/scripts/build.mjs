import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { build } from 'esbuild';

import { GZIP_LIMIT } from './limits.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = resolve(root, 'dist/power.js');
// 版本由 package.json 注入产物（src/index.ts 的 __EMBED_VERSION__），源码不再手写版本字面量
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

await build({
  entryPoints: [resolve(root, 'src/index.ts')],
  outfile,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2019'],
  minify: true,
  legalComments: 'none',
  banner: { js: '/* acore-wowdb power.js | Tooltip SDK | zero runtime deps */' },
  define: { __EMBED_VERSION__: JSON.stringify(pkg.version) },
});

const raw = readFileSync(outfile);
const gzipped = gzipSync(raw, { level: 9 }).byteLength;

console.log(`power.js  raw=${raw.byteLength}B  gzip=${gzipped}B  limit=${GZIP_LIMIT}B`);
if (gzipped > GZIP_LIMIT) {
  console.error(`power.js gzip 体积 ${gzipped}B 超过上限 ${GZIP_LIMIT}B`);
  process.exit(1);
}

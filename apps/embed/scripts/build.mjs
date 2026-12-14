import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = resolve(root, 'dist/power.js');
const GZIP_LIMIT = 15360;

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
});

const raw = readFileSync(outfile);
const gzipped = gzipSync(raw, { level: 9 }).byteLength;

console.log(`power.js  raw=${raw.byteLength}B  gzip=${gzipped}B  limit=${GZIP_LIMIT}B`);
if (gzipped > GZIP_LIMIT) {
  console.error(`power.js gzip 体积 ${gzipped}B 超过上限 ${GZIP_LIMIT}B`);
  process.exit(1);
}

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { GZIP_LIMIT } from './limits.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const raw = readFileSync(resolve(root, 'dist/power.js'));
const gzipped = gzipSync(raw, { level: 9 }).byteLength;

if (gzipped > GZIP_LIMIT) {
  console.error(`power.js gzip 体积 ${gzipped}B 超过上限 ${GZIP_LIMIT}B`);
  process.exit(1);
}
console.log(`power.js  gzip=${gzipped}B  limit=${GZIP_LIMIT}B`);

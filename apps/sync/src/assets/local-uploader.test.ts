import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { createLocalUploader } from './local-uploader.js';

const META = { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' };

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function makeRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'local-uploader-'));
  tempDirs.push(dir);
  return dir;
}

describe('createLocalUploader', () => {
  it('当 put 多级对象键时应按相对路径落盘并可 get 回读', async () => {
    const root = await makeRoot();
    const uploader = createLocalUploader(root);
    const body = Buffer.from('webp-bytes');

    await uploader.put('wowdb/icons/inv_misc_bone_01.webp', body, {
      contentType: 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    expect(await uploader.get('wowdb/icons/inv_misc_bone_01.webp')).toEqual(body);
    expect(await readdir(join(root, 'wowdb', 'icons'))).toEqual(['inv_misc_bone_01.webp']);
  });

  it('当 get 的键不存在时应返回 null', async () => {
    const uploader = createLocalUploader(await makeRoot());

    expect(await uploader.get('wowdb/icons/none.webp')).toBeNull();
  });

  it('当同一对象键重复 put 时应以后写为准且不留 .tmp 残留', async () => {
    const root = await makeRoot();
    const uploader = createLocalUploader(root);

    await uploader.put('wowdb/icons/a.webp', Buffer.from('v1'), META);
    await uploader.put('wowdb/icons/a.webp', Buffer.from('v2'), META);

    expect(await uploader.get('wowdb/icons/a.webp')).toEqual(Buffer.from('v2'));
    expect(await readdir(join(root, 'wowdb', 'icons'))).toEqual(['a.webp']);
  });

  it('当对象键越出落盘目录时应抛错', async () => {
    const root = await makeRoot();
    const uploader = createLocalUploader(root);

    await expect(uploader.put('../escape.webp', Buffer.from('x'), META)).rejects.toThrow(
      '对象键越出落盘目录',
    );
    await expect(uploader.get('wowdb/../../escape.webp')).rejects.toThrow('对象键越出落盘目录');
  });

  it('当落盘目录不存在时应自动创建', async () => {
    const root = join(await makeRoot(), 'nested', 'assets');

    const uploader = createLocalUploader(root);
    await uploader.put('wowdb/icons/new.webp', Buffer.from('n'), META);

    expect(await uploader.get('wowdb/icons/new.webp')).toEqual(Buffer.from('n'));
  });

  it('当已有旧文件被覆盖时应整体替换而不是追加', async () => {
    const root = await makeRoot();
    const uploader = createLocalUploader(root);
    await uploader.put('k', Buffer.alloc(1024, 1), META);

    await uploader.put('k', Buffer.from('short'), META);

    expect(await uploader.get('k')).toEqual(Buffer.from('short'));
  });

  it('当目录中存在无关文件时不应被影响', async () => {
    const root = await makeRoot();
    await writeFile(join(root, 'unrelated.txt'), 'keep');
    const uploader = createLocalUploader(root);

    await uploader.put('wowdb/icons/a.webp', Buffer.from('a'), META);

    expect(await uploader.get('unrelated.txt')).toEqual(Buffer.from('keep'));
    expect((await readdir(root)).sort()).toEqual(['unrelated.txt', 'wowdb']);
  });
});

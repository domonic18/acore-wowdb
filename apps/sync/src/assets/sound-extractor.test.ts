import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { buildMpq } from '../../tests/helpers/mpq-builder.js';
import { archiveRank, listSoundArchives, openMpqSoundSource } from './sound-extractor.js';

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'wowdb-sounds-'));
  tempDirs.push(dir);
  return dir;
}

describe('archiveRank', () => {
  it.each([
    ['common.MPQ', 10],
    ['common-2.MPQ', 11],
    ['zhCN/base-zhCN.MPQ', 15],
    ['expansion.MPQ', 20],
    ['lichking.MPQ', 30],
    ['zhCN/locale-zhCN.MPQ', 35],
    ['zhCN/speech-zhCN.MPQ', 36],
    ['zhCN/expansion-speech-zhCN.MPQ', 38],
    ['zhCN/lichking-speech-zhCN.MPQ', 40],
    ['patch.MPQ', 60],
    ['patch-2.MPQ', 61],
    ['zhCN/patch-zhCN.MPQ', 70],
    ['zhCN/patch-zhCN-2.MPQ', 72],
    ['zhCN/patch-zhCN-6.mpq', 76],
  ])('当归档 %s 时应返回加载序号 %i', (path, expected) => {
    expect(archiveRank(path)).toBe(expected);
  });

  it.each([
    ['alternate.MPQ'],
    ['zhCN/backup-zhCN.MPQ'],
    ['zhCN/patch-zhCN-9.mpq.bak-20261211'],
    ['realmlist.wtf'],
  ])('当文件 %s 不是客户端加载归档时应返回 null', (path) => {
    expect(archiveRank(path)).toBeNull();
  });
});

describe('listSoundArchives', () => {
  it('当目录含多级归档与干扰文件时应按加载顺序返回 zhCN 归档路径', async () => {
    const dir = await makeTempDir();
    await mkdir(join(dir, 'zhCN'));
    for (const name of [
      'common.MPQ',
      'patch.MPQ',
      'alternate.MPQ',
      'zhCN/patch-zhCN-2.MPQ',
      'zhCN/locale-zhCN.MPQ',
      'zhCN/patch-zhCN.MPQ',
      'zhCN/backup-zhCN.MPQ',
      'zhCN/realmlist.wtf',
    ]) {
      await writeFile(join(dir, name), '');
    }
    await mkdir(join(dir, 'zhCN', 'patch-zhCN-2'));
    const listed = await listSoundArchives(dir);
    expect(listed.map((path) => path.slice(dir.length + 1))).toEqual([
      'common.MPQ',
      'zhCN/locale-zhCN.MPQ',
      'patch.MPQ',
      'zhCN/patch-zhCN.MPQ',
      'zhCN/patch-zhCN-2.MPQ',
    ]);
  });

  it('当目录不存在时应抛错', async () => {
    await expect(listSoundArchives(join(tmpdir(), 'wowdb-not-exists-xyz'))).rejects.toThrow(
      'MPQ 目录不可读',
    );
  });
});

describe('openMpqSoundSource', () => {
  it('当同名文件存在于多个归档时应以后加载者（last-wins）为准，并支持跨归档回退', async () => {
    const dir = await makeTempDir();
    await mkdir(join(dir, 'zhCN'));
    await writeFile(
      join(dir, 'common.MPQ'),
      buildMpq([
        { name: 'Sound\\Shared.wav', data: Buffer.from('old') },
        { name: 'Sound\\OnlyCommon.wav', data: Buffer.from('common') },
      ]),
    );
    await writeFile(
      join(dir, 'zhCN', 'patch-zhCN-2.MPQ'),
      buildMpq([
        { name: 'Sound\\Shared.wav', data: Buffer.from('new') },
        { name: 'Sound\\OnlyPatch.wav', data: Buffer.from('patch'), encoding: 'zlib' },
      ]),
    );
    await writeFile(
      join(dir, 'alternate.MPQ'),
      buildMpq([{ name: 'Sound\\Shared.wav', data: Buffer.from('alt') }]),
    );

    const source = await openMpqSoundSource(dir);
    expect((await source.extract('Sound\\Shared.wav'))?.toString()).toBe('new');
    expect((await source.extract('sound\\shared.WAV'))?.toString()).toBe('new');
    expect((await source.extract('Sound\\OnlyCommon.wav'))?.toString()).toBe('common');
    expect((await source.extract('Sound\\OnlyPatch.wav'))?.toString()).toBe('patch');
    expect(await source.extract('Sound\\Missing.wav')).toBeNull();
  });

  it('当目录中没有可用归档时应抛错', async () => {
    const dir = await makeTempDir();
    await writeFile(join(dir, 'alternate.MPQ'), Buffer.alloc(0));
    await expect(openMpqSoundSource(dir)).rejects.toThrow('没有可用的声音归档');
  });
});

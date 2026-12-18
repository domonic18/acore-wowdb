import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  buildMpq,
  type MpqFixtureFile,
  type MpqFixtureOptions,
} from '../../../tests/helpers/mpq-builder.js';
import { hashString, MpqArchive } from './mpq.js';

const tempDirs: string[] = [];
const openArchives: MpqArchive[] = [];

afterEach(async () => {
  await Promise.all(openArchives.splice(0).map((archive) => archive.close()));
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

async function openFixture(
  files: readonly MpqFixtureFile[],
  options?: MpqFixtureOptions,
): Promise<MpqArchive> {
  const dir = await mkdtemp(join(tmpdir(), 'wowdb-mpq-'));
  tempDirs.push(dir);
  const path = join(dir, 'test.MPQ');
  await writeFile(path, buildMpq(files, options));
  const archive = await MpqArchive.open(path);
  openArchives.push(archive);
  return archive;
}

describe('hashString', () => {
  it.each([
    ['(hash table)', 3, 0xc3af3770],
    ['(block table)', 3, 0xec83b3a3],
    ['Sound\\Item\\Weapons\\Axe1H\\m1hAxeHitWood1A.wav', 0, 0x7544f718],
    ['Sound\\Item\\Weapons\\Axe1H\\m1hAxeHitWood1A.wav', 1, 0x3b5022b8],
    ['Sound\\Item\\Weapons\\Axe1H\\m1hAxeHitWood1A.wav', 2, 0xee365f78],
    ['Sound\\Test\\hello.wav', 0, 0x9705be6e],
  ])('当输入 %s 且 hashType=%i 时应返回黄金哈希 %s', (name, hashType, expected) => {
    expect(hashString(name, hashType)).toBe(expected);
  });

  it('当路径分隔符与大小写不同时应得到相同哈希', () => {
    expect(hashString('sound/item/weapons/axe1h/M1HaxeHitWood1a.WAV', 1)).toBe(
      hashString('Sound\\Item\\Weapons\\Axe1H\\m1hAxeHitWood1A.wav', 1),
    );
  });
});

describe('MpqArchive', () => {
  const payload = Buffer.from('hello warcraft sound payload');

  it.each([
    ['stored', 'stored'],
    ['stored-single', 'stored-single'],
    ['zlib', 'zlib'],
  ] as const)('当文件以 %s 编码时应原样读回字节', async (_label, encoding) => {
    const data = encoding === 'zlib' ? Buffer.from('x'.repeat(2000)) : payload;
    const archive = await openFixture([{ name: 'Sound\\Test\\a.wav', data, encoding }]);
    expect(await archive.readFile('Sound\\Test\\a.wav')).toEqual(data);
  });

  it('当多扇区压缩且混合存储扇区时应还原完整文件', async () => {
    const data = Buffer.concat([
      Buffer.from('A'.repeat(512)),
      Buffer.from('B'.repeat(512)),
      Buffer.from('C'.repeat(176)),
    ]);
    const archive = await openFixture([
      { name: 'Sound\\Test\\big.wav', data, encoding: 'sectors' },
    ]);
    expect(await archive.readFile('Sound\\Test\\big.wav')).toEqual(data);
  });

  it('当查询路径大小写或分隔符不同时应仍能命中', async () => {
    const archive = await openFixture([{ name: 'Sound\\Test\\hello.wav', data: payload }]);
    expect(await archive.readFile('sound/test/HELLO.WAV')).toEqual(payload);
  });

  it('当多个文件名哈希到同一初始槽位时应按线性探测读回全部文件', async () => {
    // 2 个文件 → 哈希表 16 槽；挑出初始槽位相同的两个名字，验证冲突探测路径
    const bySlot = new Map<number, string[]>();
    for (
      let i = 0;
      bySlot.size < 2 || ![...bySlot.values()].some((names) => names.length > 1);
      i++
    ) {
      const name = `Sound\\Test\\collide${i}.wav`;
      const slot = hashString(name, 0) % 16;
      bySlot.set(slot, [...(bySlot.get(slot) ?? []), name]);
      if (i > 500) throw new Error('未找到哈希冲突用例');
    }
    const names = [...bySlot.values()].flat();
    const archive = await openFixture(names.map((name) => ({ name, data: Buffer.from(name) })));
    for (const name of names) {
      expect((await archive.readFile(name))?.toString()).toBe(name);
    }
  });

  it('当文件名不存在时应返回 null', async () => {
    const archive = await openFixture([{ name: 'Sound\\Test\\hello.wav', data: payload }]);
    expect(await archive.readFile('Sound\\Test\\missing.wav')).toBeNull();
  });

  it('当文件使用不支持的压缩掩码时应返回 null', async () => {
    const archive = await openFixture([
      { name: 'Sound\\Test\\x.wav', data: payload, encoding: 'unsupported-mask' },
    ]);
    expect(await archive.readFile('Sound\\Test\\x.wav')).toBeNull();
  });

  it('当文件带加密标志时应返回 null', async () => {
    const archive = await openFixture([
      { name: 'Sound\\Test\\x.wav', data: payload, encoding: 'encrypted' },
    ]);
    expect(await archive.readFile('Sound\\Test\\x.wav')).toBeNull();
  });

  it('当多个文件共存时应各自独立读取', async () => {
    const archive = await openFixture([
      { name: 'Sound\\A.wav', data: Buffer.from('alpha') },
      { name: 'Sound\\B.wav', data: Buffer.from('bravo'), encoding: 'zlib' },
      { name: 'Sound\\C.wav', data: Buffer.from('charlie'.repeat(20)) },
    ]);
    expect((await archive.readFile('Sound\\A.wav'))?.toString()).toBe('alpha');
    expect((await archive.readFile('Sound\\B.wav'))?.toString()).toBe('bravo');
    expect((await archive.readFile('Sound\\C.wav'))?.toString()).toBe('charlie'.repeat(20));
  });

  it('当 MPQ 头位于 0x200 偏移时应正常打开', async () => {
    const archive = await openFixture([{ name: 'Sound\\Test\\a.wav', data: payload }], {
      headerOffset: 0x200,
    });
    expect(await archive.readFile('Sound\\Test\\a.wav')).toEqual(payload);
  });

  it('当块表条目压缩长度越界时应返回 null 而不是触发原生读取崩溃', async () => {
    const archive = await openFixture([
      {
        name: 'Sound\\Test\\corrupt.wav',
        data: payload,
        blockOverride: { compressedSize: 0x904b420b },
      },
    ]);
    expect(await archive.readFile('Sound\\Test\\corrupt.wav')).toBeNull();
  });

  it('当块表条目文件位置越界时应返回 null', async () => {
    const archive = await openFixture([
      {
        name: 'Sound\\Test\\corrupt.wav',
        data: payload,
        blockOverride: { filePos: 0xffffff00, compressedSize: 16 },
      },
    ]);
    expect(await archive.readFile('Sound\\Test\\corrupt.wav')).toBeNull();
  });

  it('当块表条目声明超大解压尺寸时应返回 null', async () => {
    const archive = await openFixture([
      {
        name: 'Sound\\Test\\corrupt.wav',
        data: payload,
        blockOverride: { fileSize: 0x7fffffff },
      },
    ]);
    expect(await archive.readFile('Sound\\Test\\corrupt.wav')).toBeNull();
  });

  it('当文件不是有效 MPQ 时应抛错', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wowdb-mpq-'));
    tempDirs.push(dir);
    const path = join(dir, 'bad.MPQ');
    await writeFile(path, Buffer.alloc(1024, 0x41));
    await expect(MpqArchive.open(path)).rejects.toThrow('不是有效的 MPQ 归档');
  });
});

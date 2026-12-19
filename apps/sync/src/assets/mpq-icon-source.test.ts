import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Logger } from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildBlp } from '../../tests/helpers/blp-builder.js';
import { buildMpq } from '../../tests/helpers/mpq-builder.js';
import { openMpqIconSource } from './mpq-icon-source.js';
import type { WebpTranscoder } from './webp-transcoder.js';

const BONE_BASE = buildBlp({ width: 1, height: 1, bgra: Uint8Array.from([1, 2, 3, 255]) });
const BONE_PATCH = buildBlp({ width: 2, height: 2, bgra: new Uint8Array(16).fill(9) });
const FIRE = buildBlp({ width: 1, height: 2, bgra: new Uint8Array(8).fill(7) });

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function makeMpqDir(archives: Record<string, Buffer>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'mpq-icons-'));
  tempDirs.push(dir);
  for (const [name, data] of Object.entries(archives)) {
    await writeFile(join(dir, name), data);
  }
  return dir;
}

function listfileOf(...clientPaths: string[]): Buffer {
  return Buffer.from(clientPaths.join('\r\n'), 'latin1');
}

function fakeLogger(): Logger & { warn: ReturnType<typeof vi.fn> } {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as Logger & {
    warn: ReturnType<typeof vi.fn>;
  };
}

interface FakeTranscoder extends WebpTranscoder {
  readonly calls: Array<{ width: number; height: number; label: string }>;
}

function fakeTranscoder(): FakeTranscoder {
  const calls: FakeTranscoder['calls'] = [];
  return {
    calls,
    async toWebp(image, label) {
      calls.push({ width: image.width, height: image.height, label });
      return Buffer.from(`webp:${label}:${image.width}x${image.height}`);
    },
  };
}

describe('openMpqIconSource', () => {
  it('当 MPQ 目录没有任何可加载归档时应抛错', async () => {
    const dir = await makeMpqDir({ 'backup.MPQ': Buffer.from('x') });

    await expect(
      openMpqIconSource({ mpqDir: dir, transcoder: fakeTranscoder(), log: fakeLogger() }),
    ).rejects.toThrow('MPQ 目录中没有可用的归档');
  });

  it('当所有归档的 (listfile) 都不可读时应抛错', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([{ name: 'Interface\\Icons\\A.blp', data: FIRE }]),
    });

    await expect(
      openMpqIconSource({ mpqDir: dir, transcoder: fakeTranscoder(), log: fakeLogger() }),
    ).rejects.toThrow('所有归档的 (listfile) 都不可读');
  });

  it('当 listfile 路径大小写与分隔符不固定时应归一为小写图标名并跨归档去重', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([
        {
          name: '(listfile)',
          data: listfileOf('Interface\\Icons\\INV_Misc_Bone_01.blp'),
          encoding: 'zlib',
        },
      ]),
      'patch.MPQ': buildMpq([
        {
          name: '(listfile)',
          data: listfileOf(
            'interface/icons/inv_misc_bone_01.BLP',
            'Interface\\Icons\\Spell_Fire_Fire.blp',
          ),
        },
      ]),
    });
    const source = await openMpqIconSource({
      mpqDir: dir,
      transcoder: fakeTranscoder(),
      log: fakeLogger(),
    });
    try {
      expect(await source.listIcons()).toEqual(['inv_misc_bone_01', 'spell_fire_fire']);
    } finally {
      await source.close();
    }
  });

  it('当 base 与 patch 归档都有同一图标时应按后加载的 patch 字节转码', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([
        {
          name: '(listfile)',
          data: listfileOf('Interface\\Icons\\INV_Misc_Bone_01.blp'),
          encoding: 'zlib',
        },
        { name: 'Interface\\Icons\\INV_Misc_Bone_01.blp', data: BONE_BASE },
      ]),
      'patch.MPQ': buildMpq([
        { name: '(listfile)', data: listfileOf('Interface\\Icons\\inv_misc_bone_01.blp') },
        { name: 'Interface\\Icons\\inv_misc_bone_01.blp', data: BONE_PATCH, encoding: 'zlib' },
      ]),
    });
    const transcoder = fakeTranscoder();
    const source = await openMpqIconSource({ mpqDir: dir, transcoder, log: fakeLogger() });
    try {
      const result = await source.fetchIcon('INV_Misc_Bone_01');
      expect(result).toEqual(Buffer.from('webp:INV_Misc_Bone_01:2x2'));
      expect(transcoder.calls).toEqual([{ width: 2, height: 2, label: 'INV_Misc_Bone_01' }]);
    } finally {
      await source.close();
    }
  });

  it('当图标只存在于 base 归档时应正常读取', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([
        {
          name: '(listfile)',
          data: listfileOf('Interface\\Icons\\Spell_Fire_Fire.blp'),
          encoding: 'zlib',
        },
        { name: 'Interface\\Icons\\Spell_Fire_Fire.blp', data: FIRE, encoding: 'stored-single' },
      ]),
      'patch.MPQ': buildMpq([{ name: '(listfile)', data: listfileOf() }]),
    });
    const source = await openMpqIconSource({
      mpqDir: dir,
      transcoder: fakeTranscoder(),
      log: fakeLogger(),
    });
    try {
      expect(await source.fetchIcon('spell_fire_fire')).toEqual(
        Buffer.from('webp:spell_fire_fire:1x2'),
      );
    } finally {
      await source.close();
    }
  });

  it('当图标不在清单中时应返回 missing 且不转码', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([
        { name: '(listfile)', data: listfileOf('Interface\\Icons\\A.blp'), encoding: 'zlib' },
      ]),
    });
    const transcoder = fakeTranscoder();
    const source = await openMpqIconSource({ mpqDir: dir, transcoder, log: fakeLogger() });
    try {
      expect(await source.fetchIcon('not_listed')).toBe('missing');
      expect(transcoder.calls).toEqual([]);
    } finally {
      await source.close();
    }
  });

  it('当 listfile 列出但归档字节读不出（加密）时应返回 missing', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([
        { name: '(listfile)', data: listfileOf('Interface\\Icons\\A.blp'), encoding: 'zlib' },
        { name: 'Interface\\Icons\\A.blp', data: FIRE, encoding: 'encrypted' },
      ]),
    });
    const source = await openMpqIconSource({
      mpqDir: dir,
      transcoder: fakeTranscoder(),
      log: fakeLogger(),
    });
    try {
      expect(await source.fetchIcon('a')).toBe('missing');
    } finally {
      await source.close();
    }
  });

  it('当 BLP 解码失败时应告警并按 missing 处理', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([
        { name: '(listfile)', data: listfileOf('Interface\\Icons\\Broken.blp'), encoding: 'zlib' },
        { name: 'Interface\\Icons\\Broken.blp', data: Buffer.from('not-a-blp', 'latin1') },
      ]),
    });
    const log = fakeLogger();
    const source = await openMpqIconSource({ mpqDir: dir, transcoder: fakeTranscoder(), log });
    try {
      expect(await source.fetchIcon('broken')).toBe('missing');
      expect(log.warn).toHaveBeenCalledWith(
        { name: 'broken' },
        '图标 BLP 解码失败，按 missing 处理',
      );
    } finally {
      await source.close();
    }
  });

  it('当图标名非法时应抛错且不触碰归档', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([{ name: '(listfile)', data: listfileOf(), encoding: 'zlib' }]),
    });
    const source = await openMpqIconSource({
      mpqDir: dir,
      transcoder: fakeTranscoder(),
      log: fakeLogger(),
    });
    try {
      await expect(source.fetchIcon('../etc/passwd')).rejects.toThrow('非法图标名');
    } finally {
      await source.close();
    }
  });

  it('当调用 login 时应返回空令牌（MPQ 源无鉴权）', async () => {
    const dir = await makeMpqDir({
      'common.MPQ': buildMpq([{ name: '(listfile)', data: listfileOf(), encoding: 'zlib' }]),
    });
    const source = await openMpqIconSource({
      mpqDir: dir,
      transcoder: fakeTranscoder(),
      log: fakeLogger(),
    });
    try {
      expect(await source.login()).toBe('');
    } finally {
      await source.close();
    }
  });
});

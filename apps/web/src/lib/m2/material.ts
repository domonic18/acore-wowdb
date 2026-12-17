import * as THREE from 'three';
import type { M2Data, M2Material, M2SkinBatch, M2Texture } from './types';

export type M2BlendKind =
  'opaque' | 'alphaKey' | 'alpha' | 'additive' | 'additiveAlpha' | 'modulate';

export interface BatchMaterialDescriptor {
  blend: M2BlendKind;
  unlit: boolean;
  twoSided: boolean;
  transparent: boolean;
  depthWrite: boolean;
  alphaTest: number;
}

const M2_RENDER_FLAG_UNLIT = 0x1;
const M2_RENDER_FLAG_TWO_SIDED = 0x4;
const ALPHA_KEY_THRESHOLD = 0.5;

const BLEND_KINDS: readonly M2BlendKind[] = [
  'opaque',
  'alphaKey',
  'alpha',
  'additive',
  'additiveAlpha',
  'modulate',
  'modulate',
];

const TRANSPARENT_BLENDS = new Set<M2BlendKind>(['alpha', 'additive', 'additiveAlpha', 'modulate']);

/** 3.3.5a M2 材质语义 → 渲染描述（blend 枚举 / 光照 / 双面 / 透明与深度写入） */
export function describeBatchMaterial(
  material: M2Material | undefined,
  batch: Pick<M2SkinBatch, 'layer'>,
): BatchMaterialDescriptor {
  const renderFlags = material?.renderFlags ?? 0;
  const blendingMode = material?.blendingMode ?? 0;
  const blend = BLEND_KINDS[blendingMode] ?? 'opaque';
  const transparent = TRANSPARENT_BLENDS.has(blend);
  const alphaKey = blend === 'alphaKey';
  return {
    blend,
    unlit: (renderFlags & M2_RENDER_FLAG_UNLIT) !== 0,
    twoSided: (renderFlags & M2_RENDER_FLAG_TWO_SIDED) !== 0,
    transparent,
    depthWrite: !transparent && !(batch.layer > 0 && !alphaKey),
    alphaTest: alphaKey ? ALPHA_KEY_THRESHOLD : 0,
  };
}

export function createBatchMaterial(
  descriptor: BatchMaterialDescriptor,
  map: THREE.Texture | null,
): THREE.MeshBasicMaterial | THREE.MeshStandardMaterial {
  const blending = blendingParameters(descriptor.blend);
  const common = {
    color: 0xffffff,
    map,
    side: descriptor.twoSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: descriptor.transparent,
    depthWrite: descriptor.depthWrite,
    alphaTest: descriptor.alphaTest,
    ...blending,
  };
  if (descriptor.unlit) {
    return new THREE.MeshBasicMaterial(common);
  }
  return new THREE.MeshStandardMaterial({
    ...common,
    roughness: 0.68,
    metalness: 0.12,
    envMapIntensity: 0.7,
  });
}

function blendingParameters(blend: M2BlendKind): {
  blending: THREE.Blending;
  blendSrc?: THREE.BlendingSrcFactor;
  blendDst?: THREE.BlendingDstFactor;
  blendEquation?: THREE.BlendingEquation;
} {
  switch (blend) {
    case 'additive':
      return {
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquation: THREE.AddEquation,
      };
    case 'additiveAlpha':
      return { blending: THREE.AdditiveBlending };
    case 'modulate':
      return { blending: THREE.MultiplyBlending };
    default:
      return { blending: THREE.NormalBlending };
  }
}

export function resolveBatchTexture(
  m2: M2Data,
  batch: Pick<M2SkinBatch, 'textureLookup'>,
): { index: number; texture: M2Texture } | null {
  const lookupIndex = batch.textureLookup;
  if (lookupIndex < 0 || lookupIndex >= m2.textureLookups.length) {
    return null;
  }
  const textureIndex = m2.textureLookups[lookupIndex];
  if (textureIndex === undefined || textureIndex < 0 || textureIndex >= m2.textures.length) {
    return null;
  }
  const texture = m2.textures[textureIndex];
  if (!texture) return null;
  return { index: textureIndex, texture };
}

export function resolveTextureUrl(
  m2: M2Data,
  batch: M2SkinBatch,
  textureUrls: Record<number, string>,
): string | null {
  const resolved = resolveBatchTexture(m2, batch);
  return resolved ? (textureUrls[resolved.index] ?? null) : null;
}

/** 反射层（剑身附魔 / 水元素倒影等）需要球面环境映射，P0 先跳过，P1 单独着色 */
export function isEnvironmentReflectLayer(m2: M2Data, batch: M2SkinBatch): boolean {
  if (batch.layer === 0) return false;
  const resolved = resolveBatchTexture(m2, batch);
  return resolved !== null && /reflect/i.test(resolved.texture.filename);
}

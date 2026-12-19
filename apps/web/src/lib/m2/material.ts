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

export interface MaterialProfile {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
}

export const M2_MATERIAL_PROFILES: Record<M2MaterialProfileKind, MaterialProfile> = {
  // 物品（武器 / 护甲）表面多为抛光金属，压低粗糙度让三点高光与 IBL 更利落
  item: { roughness: 0.5, metalness: 0.3, envMapIntensity: 0.85 },
  // 生物皮毛 / 鳞片偏漫反射，避免整体发蜡
  creature: { roughness: 0.82, metalness: 0.05, envMapIntensity: 0.55 },
};

export type M2MaterialProfileKind = 'item' | 'creature';

export function materialProfileForModel(m2Key: string): MaterialProfile {
  return m2Key.startsWith('creature/') ? M2_MATERIAL_PROFILES.creature : M2_MATERIAL_PROFILES.item;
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
  profile: MaterialProfile = M2_MATERIAL_PROFILES.item,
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
    roughness: profile.roughness,
    metalness: profile.metalness,
    envMapIntensity: profile.envMapIntensity,
  });
}

/** 反射层（剑身附魔 / 水元素倒影）：在视图空间按反射向量采样球面贴图叠加到自发光 */
export function createEnvironmentReflectMaterial(
  descriptor: BatchMaterialDescriptor,
  map: THREE.Texture | null,
): THREE.MeshStandardMaterial {
  const blending = blendingParameters(descriptor.blend);
  const material = new THREE.MeshStandardMaterial({
    color: 0x000000,
    map: null,
    side: descriptor.twoSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0,
    ...blending,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.envReflectMap = { value: map };
    shader.uniforms.envReflectIntensity = { value: ENV_REFLECT_INTENSITY };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform sampler2D envReflectMap;',
          'uniform float envReflectIntensity;',
        ].join('\n'),
      )
      .replace(
        '#include <normal_fragment_begin>',
        [
          '#include <normal_fragment_begin>',
          'vec3 envReflectViewDir = normalize( vViewPosition );',
          'vec3 envReflectDir = reflect( -envReflectViewDir, normal );',
          'float envReflectM = 2.0 * sqrt( envReflectDir.x * envReflectDir.x + envReflectDir.y * envReflectDir.y + ( envReflectDir.z + 1.0 ) * ( envReflectDir.z + 1.0 ) );',
          'vec2 envReflectUv = envReflectDir.xy / max( envReflectM, 0.0001 ) + 0.5;',
          'vec4 envReflectSample = texture2D( envReflectMap, envReflectUv );',
          'totalEmissiveRadiance += envReflectSample.rgb * envReflectSample.a * envReflectIntensity;',
        ].join('\n'),
      );
  };
  return material;
}

const ENV_REFLECT_INTENSITY = 0.55;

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

/** 反射层（剑身附魔 / 水元素倒影等）：layer>0 且纹理名含 reflect，需走球面环境映射着色 */
export function isEnvironmentReflectLayer(m2: M2Data, batch: M2SkinBatch): boolean {
  if (batch.layer === 0) return false;
  const resolved = resolveBatchTexture(m2, batch);
  return resolved !== null && /reflect/i.test(resolved.texture.filename);
}

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import {
  createBatchMaterial,
  createEnvironmentReflectMaterial,
  describeBatchMaterial,
  isEnvironmentReflectLayer,
  M2_MATERIAL_PROFILES,
  materialProfileForModel,
  resolveBatchTexture,
} from './material';
import type { M2Data, M2Material, M2SkinBatch } from './types';

const opaque: M2Material = { renderFlags: 0, blendingMode: 0 };

function batch(overrides: Partial<M2SkinBatch> = {}): M2SkinBatch {
  return {
    flags: 16,
    shaderID: 0,
    submeshIndex: 0,
    submeshIndex2: 0,
    vertexColorAnimationIndex: -1,
    materialIndex: 0,
    layer: 0,
    opCount: 1,
    textureLookup: 0,
    textureMappingIndex: 0,
    transparencyAnimationLookup: 0,
    uvAnimationLookup: 0,
    ...overrides,
  };
}

describe('describeBatchMaterial', () => {
  it.each([
    [0, 'opaque', false, true, 0],
    [1, 'alphaKey', false, true, 0.5],
    [2, 'alpha', true, false, 0],
    [3, 'additive', true, false, 0],
    [4, 'additiveAlpha', true, false, 0],
    [5, 'modulate', true, false, 0],
    [6, 'modulate', true, false, 0],
    [99, 'opaque', false, true, 0],
  ] as const)(
    '当 blendingMode=%i 时应映射为 %s 混合且透明=%s 深度写入=%s alphaTest=%f',
    (blendingMode, blend, transparent, depthWrite, alphaTest) => {
      const descriptor = describeBatchMaterial({ renderFlags: 0, blendingMode }, batch());
      expect(descriptor).toMatchObject({ blend, transparent, depthWrite, alphaTest });
    },
  );

  it('当 renderFlags 含 0x1/0x4 时应分别标记 unlit 与双面', () => {
    const descriptor = describeBatchMaterial({ renderFlags: 0x1 | 0x4, blendingMode: 0 }, batch());
    expect(descriptor.unlit).toBe(true);
    expect(descriptor.twoSided).toBe(true);
  });

  it('当材质缺失时按不透明单面处理', () => {
    const descriptor = describeBatchMaterial(undefined, batch());
    expect(descriptor).toMatchObject({
      blend: 'opaque',
      unlit: false,
      twoSided: false,
      transparent: false,
      depthWrite: true,
    });
  });

  it('当叠加层为 alpha key 时应保留深度写入', () => {
    const descriptor = describeBatchMaterial(
      { renderFlags: 0, blendingMode: 1 },
      batch({ layer: 1 }),
    );
    expect(descriptor.depthWrite).toBe(true);
  });

  it('当叠加层为不透明时应关闭深度写入', () => {
    const descriptor = describeBatchMaterial(opaque, batch({ layer: 1 }));
    expect(descriptor.depthWrite).toBe(false);
  });
});

describe('createBatchMaterial', () => {
  it('当 unlit 时应构建不受光照的 Basic 材质', () => {
    const material = createBatchMaterial(
      describeBatchMaterial({ renderFlags: 1, blendingMode: 0 }, batch()),
      null,
    );
    expect(material).toBeInstanceOf(THREE.MeshBasicMaterial);
  });

  it('当受光时应构建 Standard 材质并应用双面 / alphaTest', () => {
    const material = createBatchMaterial(
      describeBatchMaterial({ renderFlags: 0x4, blendingMode: 1 }, batch()),
      null,
    );
    expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(material.side).toBe(THREE.DoubleSide);
    expect(material.alphaTest).toBe(0.5);
    expect(material.transparent).toBe(false);
  });

  it('当 additive 时应使用 One/One 叠加，additiveAlpha 时使用 AdditiveBlending', () => {
    const additive = createBatchMaterial(
      describeBatchMaterial({ renderFlags: 0, blendingMode: 3 }, batch()),
      null,
    );
    expect(additive.blending).toBe(THREE.CustomBlending);
    expect(additive.blendSrc).toBe(THREE.OneFactor);
    expect(additive.blendDst).toBe(THREE.OneFactor);
    expect(additive.depthWrite).toBe(false);

    const additiveAlpha = createBatchMaterial(
      describeBatchMaterial({ renderFlags: 0, blendingMode: 4 }, batch()),
      null,
    );
    expect(additiveAlpha.blending).toBe(THREE.AdditiveBlending);
  });

  it('当 twoSided 未置位时应剔除背面', () => {
    const material = createBatchMaterial(describeBatchMaterial(opaque, batch()), null);
    expect(material.side).toBe(THREE.FrontSide);
  });

  it('当传入材质档时应应用粗糙度 / 金属度 / 环境强度', () => {
    const material = createBatchMaterial(
      describeBatchMaterial(opaque, batch()),
      null,
      M2_MATERIAL_PROFILES.creature,
    );
    expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
    const standard = material as THREE.MeshStandardMaterial;
    expect(standard.roughness).toBe(M2_MATERIAL_PROFILES.creature.roughness);
    expect(standard.metalness).toBe(M2_MATERIAL_PROFILES.creature.metalness);
    expect(standard.envMapIntensity).toBe(M2_MATERIAL_PROFILES.creature.envMapIntensity);
  });
});

describe('materialProfileForModel', () => {
  it('生物模型应使用生物材质档，物品模型使用物品档', () => {
    expect(materialProfileForModel('creature/furbolg/furbolg')).toBe(M2_MATERIAL_PROFILES.creature);
    expect(materialProfileForModel('item/objectcomponents/weapon/sword_1h_short_a_02')).toBe(
      M2_MATERIAL_PROFILES.item,
    );
  });
});

describe('createEnvironmentReflectMaterial', () => {
  it('应构建透明叠加材质并向片元着色器注入反射采样', () => {
    const material = createEnvironmentReflectMaterial(
      describeBatchMaterial({ renderFlags: 16, blendingMode: 4 }, batch({ layer: 1 })),
      null,
    );
    expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(material.color.getHex()).toBe(0);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.blending).toBe(THREE.AdditiveBlending);

    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      fragmentShader: '#include <common>\n#include <normal_fragment_begin>',
    };
    material.onBeforeCompile(shader as never, {} as never);
    expect(shader.uniforms.envReflectMap).toBeDefined();
    expect(shader.fragmentShader).toContain('uniform sampler2D envReflectMap;');
    expect(shader.fragmentShader).toContain('reflect(');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance +=');
  });
});

describe('resolveBatchTexture', () => {
  const m2 = {
    textures: [
      { type: 2, flags: 0, filename: '' },
      { type: 0, flags: 0, filename: 'ARMORREFLECT3.BLP' },
    ],
    textureLookups: [0, 1],
  } as unknown as M2Data;

  it('当 lookup 与纹理索引合法时应解析出对应纹理', () => {
    const resolved = resolveBatchTexture(m2, batch({ textureLookup: 1 }));
    expect(resolved?.index).toBe(1);
    expect(resolved?.texture.filename).toBe('ARMORREFLECT3.BLP');
  });

  it('当 lookup 越界时应返回 null', () => {
    expect(resolveBatchTexture(m2, batch({ textureLookup: 5 }))).toBeNull();
  });
});

describe('isEnvironmentReflectLayer', () => {
  const m2 = {
    textures: [
      { type: 0, flags: 0, filename: 'SWORD.BLP' },
      { type: 0, flags: 0, filename: 'ITEM\\WEAPON\\ARMORREFLECT3.BLP' },
    ],
    textureLookups: [0, 1],
  } as unknown as M2Data;

  it('当 layer>0 且纹理名含 reflect 时应判定为环境反射层', () => {
    expect(isEnvironmentReflectLayer(m2, batch({ layer: 1, textureLookup: 1 }))).toBe(true);
  });

  it('当 layer=0 或纹理名不含 reflect 时不应判定为反射层', () => {
    expect(isEnvironmentReflectLayer(m2, batch({ layer: 0, textureLookup: 1 }))).toBe(false);
    expect(isEnvironmentReflectLayer(m2, batch({ layer: 1, textureLookup: 0 }))).toBe(false);
  });
});

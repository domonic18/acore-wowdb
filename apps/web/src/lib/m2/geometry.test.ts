import { describe, expect, it } from 'vitest';

import { buildSubmeshGeometry } from './geometry';
import type { M2Data, M2SkinData } from './types';

function vertex(position: [number, number, number], normal: [number, number, number]) {
  return {
    position: new Float32Array(position),
    boneWeights: new Uint8Array(4),
    boneIndices: new Uint8Array(4),
    normal: new Float32Array(normal),
    textureCoords: [new Float32Array([0, 0])],
  };
}

function buildTriangle() {
  const m2 = {
    vertices: [
      vertex([0, 0, 0], [1, 0, 0]),
      vertex([1, 0, 0], [1, 0, 0]),
      vertex([0, 0, 1], [1, 0, 0]),
    ],
    bones: [],
    boneLookups: [],
  } as unknown as M2Data;
  const skin = {
    indices: new Uint16Array([0, 1, 2]),
    triangles: new Uint16Array([0, 1, 2]),
    submeshes: [{ startTriangle: 0, triangleCount: 3, startBone: 0 }],
    skinBoneIndices: new Uint8Array(0),
  } as unknown as M2SkinData;
  return buildSubmeshGeometry(m2, skin, 0);
}

describe('buildSubmeshGeometry', () => {
  it('应保留 M2 原始法线而不是按三角形重算', () => {
    const built = buildTriangle();
    expect(built).not.toBeNull();
    const normals = built!.geometry.getAttribute('normal');
    expect(normals.count).toBe(3);
    for (let i = 0; i < normals.count; i++) {
      expect(normals.getX(i)).toBeCloseTo(1);
      expect(normals.getY(i)).toBeCloseTo(0);
      expect(normals.getZ(i)).toBeCloseTo(0);
    }
  });

  it('应把 M2 坐标转换为 three 坐标并翻转 V', () => {
    const built = buildTriangle();
    const position = built!.geometry.getAttribute('position');
    expect(position.getX(2)).toBeCloseTo(0);
    expect(position.getY(2)).toBeCloseTo(1);
    expect(position.getZ(2)).toBeCloseTo(0);
    const uv = built!.geometry.getAttribute('uv');
    expect(uv.getX(0)).toBeCloseTo(0);
    expect(uv.getY(0)).toBeCloseTo(1);
  });
});

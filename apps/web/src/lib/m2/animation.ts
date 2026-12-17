import * as THREE from 'three';

import {
  ALIAS_NEXT_TERMINATOR,
  BYTES_PER_FLOAT32,
  BYTES_PER_INT16,
  BYTES_PER_UINT32,
  COMPONENTS_PER_QUATERNION,
  COMPONENTS_PER_VECTOR,
  MAX_TRACK_ENTRY_COUNT,
  MILLISECONDS_PER_SECOND,
  NORMALIZATION_EPSILON,
  QUATERNION_INT16_MAX,
  QUATERNION_INT16_OFFSET,
  QUATERNION_VALUE_SIZE_BYTES,
  SEQUENCE_ALIAS_FLAG,
  SEQUENCE_EXTERNAL_ANIM_MASK,
  VECTOR_VALUE_SIZE_BYTES,
} from './constants';
import { convertM2Position } from './coordinates';
import type { M2Sequence, M2Track, ParsedM2, SequenceTrackData } from './types';

export function isExternalSequence(sequence: M2Sequence): boolean {
  // 0x20 / 0x10 / 0x100 任一置位表示动画数据内嵌在 M2 中，否则需外链 .anim
  return (sequence.flags & SEQUENCE_EXTERNAL_ANIM_MASK) === 0;
}

interface ResolvedSequence {
  index: number;
  sequence: M2Sequence;
}

function resolveSequence(m2: ParsedM2['m2'], animId: number): ResolvedSequence | null {
  let sequenceIndex = -1;

  if (animId >= 0 && animId < m2.animationLookup.length) {
    sequenceIndex = m2.animationLookup[animId]!;
  }

  if (sequenceIndex < 0 || sequenceIndex >= m2.sequences.length) {
    // 部分重制模型 lookuptable 损坏，sequence.id 仍与动画 ID 一致
    const directIndex = m2.sequences.findIndex((seq) => seq.id === animId);
    if (directIndex >= 0) {
      sequenceIndex = directIndex;
    } else {
      return null;
    }
  }

  let resolvedIndex = sequenceIndex;
  let sequence = m2.sequences[resolvedIndex]!;
  const visited = new Set<number>([resolvedIndex]);
  while (
    (sequence.flags & SEQUENCE_ALIAS_FLAG) !== 0 &&
    sequence.aliasNext !== ALIAS_NEXT_TERMINATOR &&
    sequence.aliasNext < m2.sequences.length &&
    !visited.has(sequence.aliasNext)
  ) {
    resolvedIndex = sequence.aliasNext;
    sequence = m2.sequences[resolvedIndex]!;
    visited.add(resolvedIndex);
  }

  return { index: resolvedIndex, sequence };
}

function readTrackTimestamps(
  buffer: ArrayBuffer,
  track: M2Track,
  sequenceIndex: number,
): Uint32Array {
  const view = new DataView(buffer);
  if (sequenceIndex < 0 || track.timestampsCount <= 0 || sequenceIndex >= track.timestampsCount) {
    return new Uint32Array(0);
  }

  const outerOffset = track.timestampsOffset + sequenceIndex * 8;
  if (outerOffset + 8 > buffer.byteLength) {
    return new Uint32Array(0);
  }

  const count = view.getUint32(outerOffset, true);
  const offset = view.getUint32(outerOffset + BYTES_PER_UINT32, true);
  if (count === 0 || offset === 0 || count > MAX_TRACK_ENTRY_COUNT) {
    return new Uint32Array(0);
  }

  const dataByteLength = count * BYTES_PER_UINT32;
  if (offset + dataByteLength > buffer.byteLength) {
    return new Uint32Array(0);
  }

  const result = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    result[i] = view.getUint32(offset + i * BYTES_PER_UINT32, true);
  }
  return result;
}

function readTrackValues(
  buffer: ArrayBuffer,
  track: M2Track,
  sequenceIndex: number,
  valueSizeBytes: number,
): Float32Array | Int16Array {
  const empty = (): Float32Array | Int16Array =>
    valueSizeBytes === QUATERNION_VALUE_SIZE_BYTES ? new Int16Array(0) : new Float32Array(0);

  const view = new DataView(buffer);
  if (sequenceIndex < 0 || track.valuesCount <= 0 || sequenceIndex >= track.valuesCount) {
    return empty();
  }

  const outerOffset = track.valuesOffset + sequenceIndex * 8;
  if (outerOffset + 8 > buffer.byteLength) {
    return empty();
  }

  const count = view.getUint32(outerOffset, true);
  const offset = view.getUint32(outerOffset + BYTES_PER_UINT32, true);
  if (count === 0 || offset === 0 || count > MAX_TRACK_ENTRY_COUNT) {
    return empty();
  }

  if (valueSizeBytes === QUATERNION_VALUE_SIZE_BYTES) {
    const total = count * COMPONENTS_PER_QUATERNION;
    if (offset + total * BYTES_PER_INT16 > buffer.byteLength) {
      return empty();
    }
    const result = new Int16Array(total);
    for (let i = 0; i < total; i++) {
      result[i] = view.getInt16(offset + i * BYTES_PER_INT16, true);
    }
    return result;
  }

  const total = count * COMPONENTS_PER_VECTOR;
  if (offset + total * BYTES_PER_FLOAT32 > buffer.byteLength) {
    return empty();
  }
  const result = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    result[i] = view.getFloat32(offset + i * BYTES_PER_FLOAT32, true);
  }
  return result;
}

function readM2SequenceTrackData(
  buffer: ArrayBuffer,
  track: M2Track,
  sequenceIndex: number,
  valueSizeBytes: number,
): SequenceTrackData {
  return {
    timestamps: readTrackTimestamps(buffer, track, sequenceIndex),
    values: readTrackValues(buffer, track, sequenceIndex, valueSizeBytes),
  };
}

function decompressComponent(value: number): number {
  return (
    (value < 0 ? value + QUATERNION_INT16_OFFSET : value - QUATERNION_INT16_MAX) /
    QUATERNION_INT16_MAX
  );
}

export function decompressM2Quaternion(values: Int16Array, index: number): number[] {
  const offset = index * 4;
  return [
    decompressComponent(values[offset] ?? 0),
    decompressComponent(values[offset + 1] ?? 0),
    decompressComponent(values[offset + 2] ?? 0),
    decompressComponent(values[offset + 3] ?? 0),
  ];
}

function convertM2Scale(scale: Float32Array): [number, number, number] {
  return [scale[0]!, scale[2]!, scale[1]!];
}

function convertM2Quaternion(q: number[]): [number, number, number, number] {
  // M2 → Three.js 是绕 X 轴 -90°，四元数向量部分做同样的旋转
  return [q[0]!, q[2]!, -q[1]!, q[3]!];
}

interface VectorKeyframe {
  time: number;
  value: [number, number, number];
}

function buildVectorKeyframes(
  timestamps: Uint32Array,
  values: Float32Array,
  converter?: (v: Float32Array) => [number, number, number],
): number[] | null {
  if (values.length < timestamps.length * 3) {
    return null;
  }

  const keyframes: VectorKeyframe[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const time = timestamps[i]! / MILLISECONDS_PER_SECOND;
    if (!Number.isFinite(time)) continue;

    const x = values[i * 3]!;
    const y = values[i * 3 + 1]!;
    const z = values[i * 3 + 2]!;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    const converted = converter
      ? converter(new Float32Array([x, y, z]))
      : ([x, y, z] as [number, number, number]);
    keyframes.push({ time, value: converted });
  }

  if (keyframes.length === 0) {
    return null;
  }

  keyframes.sort((a, b) => a.time - b.time);

  const result: number[] = [];
  for (const { time, value } of keyframes) {
    result.push(time, value[0], value[1], value[2]);
  }
  return result;
}

interface QuaternionKeyframe {
  time: number;
  value: [number, number, number, number];
}

function buildQuaternionKeyframes(timestamps: Uint32Array, values: Int16Array): number[] | null {
  if (values.length < timestamps.length * 4) {
    return null;
  }

  const keyframes: QuaternionKeyframe[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const time = timestamps[i]! / MILLISECONDS_PER_SECOND;
    if (!Number.isFinite(time)) continue;

    const q = decompressM2Quaternion(values, i);
    if (!q.every(Number.isFinite)) continue;
    const q0 = q[0]!;
    const q1 = q[1]!;
    const q2 = q[2]!;
    const q3 = q[3]!;
    const magnitude = Math.sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3);
    if (magnitude <= NORMALIZATION_EPSILON) continue;
    const converted = convertM2Quaternion([
      q0 / magnitude,
      q1 / magnitude,
      q2 / magnitude,
      q3 / magnitude,
    ]);
    keyframes.push({ time, value: converted });
  }

  if (keyframes.length === 0) {
    return null;
  }

  keyframes.sort((a, b) => a.time - b.time);

  const result: number[] = [];
  for (const { time, value } of keyframes) {
    result.push(time, value[0], value[1], value[2], value[3]);
  }
  return result;
}

export function buildAnimationClip(
  parsed: ParsedM2,
  m2Buffer: ArrayBuffer,
  animId: number,
): THREE.AnimationClip | null {
  const { m2 } = parsed;

  const resolved = resolveSequence(m2, animId);
  if (!resolved) {
    return null;
  }

  const { index: resolvedIndex, sequence } = resolved;
  // 只支持内嵌动画；外链 .anim 不在资产清单内，无动画时回退 bind pose
  if (isExternalSequence(sequence)) {
    return null;
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const duration = sequence.length / MILLISECONDS_PER_SECOND;

  for (let boneIndex = 0; boneIndex < m2.bones.length; boneIndex++) {
    const bone = m2.bones[boneIndex]!;
    const boneName = `bone_${boneIndex}`;

    const rawPivot = bone.pivotPoint;
    const parentPivot =
      bone.parentID >= 0 && bone.parentID < m2.bones.length
        ? m2.bones[bone.parentID]!.pivotPoint
        : new Float32Array([0, 0, 0]);
    const basePosition = convertM2Position(
      new Float32Array([
        rawPivot[0]! - parentPivot[0]!,
        rawPivot[1]! - parentPivot[1]!,
        rawPivot[2]! - parentPivot[2]!,
      ]),
    );

    const translationData = readM2SequenceTrackData(
      m2Buffer,
      bone.translation,
      resolvedIndex,
      VECTOR_VALUE_SIZE_BYTES,
    );
    const rotationData = readM2SequenceTrackData(
      m2Buffer,
      bone.rotation,
      resolvedIndex,
      QUATERNION_VALUE_SIZE_BYTES,
    );
    const scalingData = readM2SequenceTrackData(
      m2Buffer,
      bone.scaling,
      resolvedIndex,
      VECTOR_VALUE_SIZE_BYTES,
    );

    if (translationData.timestamps.length > 0 && translationData.values.length > 0) {
      const keyframes = buildVectorKeyframes(
        translationData.timestamps,
        translationData.values as Float32Array,
        convertM2Position,
      );
      if (keyframes) {
        // M2 平移轨是相对骨骼 pivot 的偏移，Three.js 关键帧需要相对父骨骼的绝对局部位移
        for (let i = 1; i < keyframes.length; i += 4) {
          keyframes[i] = keyframes[i]! + basePosition[0];
          keyframes[i + 1] = keyframes[i + 1]! + basePosition[1];
          keyframes[i + 2] = keyframes[i + 2]! + basePosition[2];
        }
        tracks.push(
          new THREE.VectorKeyframeTrack(
            `${boneName}.position`,
            keyframes.filter((_, i) => i % 4 === 0),
            keyframes.filter((_, i) => i % 4 !== 0),
          ),
        );
      }
    }

    if (rotationData.timestamps.length > 0 && rotationData.values.length > 0) {
      const keyframes = buildQuaternionKeyframes(
        rotationData.timestamps,
        rotationData.values as Int16Array,
      );
      if (keyframes) {
        tracks.push(
          new THREE.QuaternionKeyframeTrack(
            `${boneName}.quaternion`,
            keyframes.filter((_, i) => i % 5 === 0),
            keyframes.filter((_, i) => i % 5 !== 0),
          ),
        );
      }
    }

    if (scalingData.timestamps.length > 0 && scalingData.values.length > 0) {
      const keyframes = buildVectorKeyframes(
        scalingData.timestamps,
        scalingData.values as Float32Array,
        convertM2Scale,
      );
      if (keyframes) {
        tracks.push(
          new THREE.VectorKeyframeTrack(
            `${boneName}.scale`,
            keyframes.filter((_, i) => i % 4 === 0),
            keyframes.filter((_, i) => i % 4 !== 0),
          ),
        );
      }
    }
  }

  if (tracks.length === 0) {
    return null;
  }

  return new THREE.AnimationClip(`anim_${animId}`, duration, tracks);
}

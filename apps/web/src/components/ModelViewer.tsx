import type { EntityModel } from '@acore-wowdb/shared';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';
import type { MessageKey } from '../lib/i18n/messages.zh-CN';
import { buildAnimationClip } from '../lib/m2/animation';
import {
  ANIMATION_CANONICAL,
  ANIMATION_RETRO_PORT,
  resolveAnimationId,
  type AnimationState,
} from '../lib/m2/animationIds';
import { decodeBlp } from '../lib/m2/blp';
import { buildSubmeshGeometry } from '../lib/m2/geometry';
import { parseM2WithSkin } from '../lib/m2/parser';
import { buildSkeleton } from '../lib/m2/skeleton';

const CAMERA_FOV = 50;
const AMBIENT_LIGHT_INTENSITY = 0.8;
const DIRECTIONAL_LIGHT_INTENSITY = 1.2;
const AUTO_ROTATE_SPEED = 1.5;

const ANIMATION_STATES: readonly AnimationState[] = ['stand', 'walk', 'run'];

const ANIMATION_LABEL_KEYS: Record<'stand' | 'walk' | 'run', MessageKey> = {
  stand: 'models.animation.stand',
  walk: 'models.animation.walk',
  run: 'models.animation.run',
};

interface ModelViewerHandle {
  readonly states: readonly AnimationState[];
  setWireframe(value: boolean): void;
  setAutoRotate(value: boolean): void;
  playAnimation(state: AnimationState): void;
  resetCamera(): void;
  dispose(): void;
}

async function fetchBinary(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.arrayBuffer();
}

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

async function loadTextures(
  model: EntityModel,
  base: string,
): Promise<Record<number, THREE.DataTexture>> {
  const result: Record<number, THREE.DataTexture> = {};
  await Promise.all(
    model.textures.map(async ({ slot, key }) => {
      try {
        const buffer = await fetchBinary(`${base}/models/${key}.blp`);
        const decoded = decodeBlp(buffer);
        if (!decoded) return;
        const texture = new THREE.DataTexture(
          decoded.rgba,
          decoded.width,
          decoded.height,
          THREE.RGBAFormat,
        );
        texture.flipY = false;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        result[slot] = texture;
      } catch {
        // 单个纹理缺失 / 解码失败只跳过该槽位，不阻塞模型渲染
      }
    }),
  );
  return result;
}

async function createViewer(
  container: HTMLDivElement,
  model: EntityModel,
): Promise<ModelViewerHandle> {
  if (!isWebGLAvailable()) {
    throw new Error('WEBGL_UNAVAILABLE');
  }

  const base = env.assetBaseUrl.replace(/\/+$/, '');
  const [m2Buffer, skinBuffer] = await Promise.all([
    fetchBinary(`${base}/models/${model.m2Key}.m2`),
    fetchBinary(`${base}/models/${model.skinKey}.skin`),
  ]);
  const parsed = await parseM2WithSkin(m2Buffer, skinBuffer);
  const textures = await loadTextures(model, base);
  const { m2, skin } = parsed;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const width = container.clientWidth || 480;
  const height = container.clientHeight || 320;
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, AMBIENT_LIGHT_INTENSITY));
  const directional = new THREE.DirectionalLight(0xffffff, DIRECTIONAL_LIGHT_INTENSITY);
  directional.position.set(5, 5, 5);
  scene.add(directional);

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.01, 1000);

  const materials: THREE.MeshStandardMaterial[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const meshes: THREE.Mesh[] = [];
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  const skeletonResult = buildSkeleton(m2.bones);
  const skeleton = skeletonResult?.skeleton ?? null;
  const rootBone = skeletonResult?.rootBone ?? null;

  if (rootBone) scene.add(rootBone);

  for (let index = 0; index < skin.submeshes.length; index++) {
    let built;
    try {
      built = buildSubmeshGeometry(m2, skin, index);
    } catch {
      continue;
    }
    if (!built || (built.geometry.attributes.position?.count ?? 0) === 0) {
      built?.geometry.dispose();
      continue;
    }

    let texture: THREE.DataTexture | null = null;
    const batch = skin.batches.find(
      (item) => item.submeshIndex === index || item.submeshIndex2 === index,
    );
    if (batch) {
      const lookupIndex = batch.textureLookup;
      if (lookupIndex >= 0 && lookupIndex < m2.textureLookups.length) {
        const textureIndex = m2.textureLookups[lookupIndex];
        if (textureIndex !== undefined && textureIndex >= 0) {
          texture = textures[textureIndex] ?? null;
        }
      }
    }

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.7,
      metalness: 0.1,
      side: THREE.DoubleSide,
      wireframe: false,
      map: texture,
      transparent: texture !== null,
    });
    materials.push(material);
    geometries.push(built.geometry);

    if (built.hasSkinning && skeleton) {
      const mesh = new THREE.SkinnedMesh(built.geometry, material);
      scene.add(mesh);
      meshes.push(mesh);
      skinnedMeshes.push(mesh);
    } else {
      const mesh = new THREE.Mesh(built.geometry, material);
      scene.add(mesh);
      meshes.push(mesh);
    }
  }

  if (rootBone && skeleton) {
    rootBone.updateMatrixWorld(true);
    skeleton.calculateInverses();
    for (const mesh of skinnedMeshes) {
      mesh.bind(skeleton);
    }
  }

  const bounds = new THREE.Box3();
  for (const geometry of geometries) {
    geometry.computeBoundingBox();
    if (geometry.boundingBox) bounds.union(geometry.boundingBox);
  }
  if (bounds.isEmpty()) {
    bounds.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotateSpeed = AUTO_ROTATE_SPEED;

  const frameModel = () => {
    camera.near = maxDim / 100;
    camera.far = maxDim * 100;
    camera.position.set(center.x + maxDim, center.y + maxDim, center.z + maxDim);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
  };
  frameModel();

  const mixer = rootBone ? new THREE.AnimationMixer(rootBone) : null;
  const availableIds = new Set<number>();
  m2.animationLookup.forEach((sequenceIndex, animId) => {
    if (sequenceIndex >= 0 && sequenceIndex < m2.sequences.length) {
      availableIds.add(animId);
    }
  });
  m2.sequences.forEach((sequence) => availableIds.add(sequence.id));

  const animationStates = ANIMATION_STATES.filter(
    (state) => resolveAnimationId(state, availableIds) !== null,
  );

  const buildClipForState = (state: AnimationState): THREE.AnimationClip | null => {
    const resolved = resolveAnimationId(state, availableIds);
    const candidates = [ANIMATION_CANONICAL[state], ANIMATION_RETRO_PORT[state], resolved].filter(
      (id): id is number => id !== undefined && id !== null && availableIds.has(id),
    );
    let sparse: THREE.AnimationClip | null = null;
    for (const id of new Set(candidates)) {
      const clip = buildAnimationClip(parsed, m2Buffer, id);
      if (!clip) continue;
      if (clip.tracks.length >= 3) return clip;
      sparse ??= clip;
    }
    return sparse;
  };

  const clipCache = new Map<AnimationState, THREE.AnimationClip | null>();
  const getClip = (state: AnimationState): THREE.AnimationClip | null => {
    if (!clipCache.has(state)) {
      clipCache.set(state, buildClipForState(state));
    }
    return clipCache.get(state) ?? null;
  };

  const playAnimation = (state: AnimationState) => {
    if (!mixer) return;
    mixer.stopAllAction();
    const clip = getClip(state);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
  };
  playAnimation('stand');

  let disposed = false;
  let frameId = 0;
  const clock = new THREE.Clock();
  const renderFrame = () => {
    if (disposed) return;
    frameId = requestAnimationFrame(renderFrame);
    mixer?.update(clock.getDelta());
    controls.update();
    renderer.render(scene, camera);
  };
  renderFrame();

  const resize = () => {
    const nextWidth = container.clientWidth;
    const nextHeight = container.clientHeight;
    if (nextWidth <= 0 || nextHeight <= 0) return;
    renderer.setSize(nextWidth, nextHeight);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  resizeObserver?.observe(container);

  return {
    states: animationStates,
    setWireframe(value) {
      for (const material of materials) material.wireframe = value;
    },
    setAutoRotate(value) {
      controls.autoRotate = value;
    },
    playAnimation(state) {
      playAnimation(state);
    },
    resetCamera() {
      frameModel();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      controls.dispose();
      mixer?.stopAllAction();
      for (const mesh of meshes) {
        scene.remove(mesh);
      }
      if (rootBone) scene.remove(rootBone);
      skeleton?.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      for (const texture of Object.values(textures)) texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export default function ModelViewer({ model }: { readonly model: EntityModel }) {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<ModelViewerHandle | null>(null);
  const wireframeRef = useRef(false);
  const autoRotateRef = useRef(true);
  const animationRef = useRef<AnimationState>('stand');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorKind, setErrorKind] = useState<'webgl' | 'load'>('load');
  const [reloadToken, setReloadToken] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [animation, setAnimation] = useState<AnimationState>('stand');
  const [states, setStates] = useState<readonly AnimationState[]>([]);

  useEffect(() => {
    wireframeRef.current = wireframe;
    viewerRef.current?.setWireframe(wireframe);
  }, [wireframe]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    viewerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    animationRef.current = animation;
    viewerRef.current?.playAnimation(animation);
  }, [animation]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    viewerRef.current = null;
    setStatus('loading');
    setStates([]);

    createViewer(container, model)
      .then((viewer) => {
        if (cancelled) {
          viewer.dispose();
          return;
        }
        viewerRef.current = viewer;
        viewer.setWireframe(wireframeRef.current);
        viewer.setAutoRotate(autoRotateRef.current);
        viewer.playAnimation(animationRef.current);
        setStates(viewer.states);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setErrorKind(
          error instanceof Error && error.message === 'WEBGL_UNAVAILABLE' ? 'webgl' : 'load',
        );
        setStatus('error');
      });

    return () => {
      cancelled = true;
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [model, reloadToken]);

  return (
    <div className="space-y-2">
      {status === 'loading' && (
        <div className="flex h-80 items-center justify-center rounded border border-[#2a2d33] bg-[#0b0d10] text-sm text-[#a39f93]">
          {t('models.loading')}
        </div>
      )}
      {status === 'error' && (
        <div className="flex h-80 flex-col items-center justify-center gap-2 rounded border border-[#2a2d33] bg-[#0b0d10] text-sm text-[#a39f93]">
          <p>{errorKind === 'webgl' ? t('models.webglUnavailable') : t('models.error')}</p>
          {errorKind === 'load' && (
            <button
              type="button"
              className="rounded border border-[#4a4d55] bg-[#1e2127] px-3 py-1 text-xs text-[#e5dcc0] hover:border-[#ffd100]"
              onClick={() => setReloadToken((token) => token + 1)}
            >
              {t('models.retry')}
            </button>
          )}
        </div>
      )}
      <div
        ref={containerRef}
        className={`h-80 w-full overflow-hidden rounded border border-[#2a2d33] bg-[#0b0d10] ${status === 'ready' ? '' : 'hidden'}`}
      />
      {status === 'ready' && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#a39f93]">
          {states.length > 0 && (
            <label className="flex items-center gap-1.5">
              <span>{t('models.controls.animation')}</span>
              <select
                aria-label={t('models.controls.animation')}
                className="rounded border border-[#4a4d55] bg-[#0b0d10] px-1.5 py-0.5 text-xs text-[#e5dcc0]"
                value={animation}
                onChange={(event) => setAnimation(event.target.value as AnimationState)}
              >
                {states.map((state) => (
                  <option key={state} value={state}>
                    {t(ANIMATION_LABEL_KEYS[state as 'stand' | 'walk' | 'run'])}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={autoRotate}
              onChange={(event) => setAutoRotate(event.target.checked)}
            />
            <span>{t('models.controls.autoRotate')}</span>
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={wireframe}
              onChange={(event) => setWireframe(event.target.checked)}
            />
            <span>{t('models.controls.wireframe')}</span>
          </label>
          <button
            type="button"
            className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#e5dcc0] hover:border-[#ffd100]"
            onClick={() => viewerRef.current?.resetCamera()}
          >
            {t('models.controls.reset')}
          </button>
        </div>
      )}
    </div>
  );
}

import type { EntityModel } from '@acore-wowdb/shared';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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
import { decodeBlp, type DecodedBlp } from '../lib/m2/blp';
import { buildSubmeshGeometry } from '../lib/m2/geometry';
import {
  createBatchMaterial,
  createEnvironmentReflectMaterial,
  describeBatchMaterial,
  isEnvironmentReflectLayer,
  materialProfileForModel,
  resolveBatchTexture,
} from '../lib/m2/material';
import { parseM2WithSkin } from '../lib/m2/parser';
import { buildSkeleton } from '../lib/m2/skeleton';

const CAMERA_FOV = 45;
const CAMERA_FIT_MARGIN = 1.15;
const VIEW_DIRECTION = new THREE.Vector3(0.8, 0.45, 1).normalize();
const TONE_MAPPING_EXPOSURE = 1.1;
const MAX_ANISOTROPY = 8;
const AUTO_ROTATE_SPEED = 1.5;

const HEMISPHERE_SKY_COLOR = 0xfff4e2;
const HEMISPHERE_GROUND_COLOR = 0x1b2230;
const HEMISPHERE_INTENSITY = 0.6;

const DIRECTIONAL_LIGHTS = [
  { color: 0xfff1dc, intensity: 2.4, offset: new THREE.Vector3(3, 4.5, 5) },
  { color: 0x9db8ff, intensity: 0.9, offset: new THREE.Vector3(-4, 1.5, 2) },
  { color: 0xffffff, intensity: 1.1, offset: new THREE.Vector3(-1, 3, -5) },
] as const;

const CONTACT_SHADOW_SIZE = 256;
const ANIMATION_FADE_SECONDS = 0.2;
const MAX_PIXEL_RATIO = 2;
const FRAME_SAMPLE_COUNT = 60;
const FRAME_SAMPLE_WARMUP = 60;
const FRAME_TIME_BUDGET_SECONDS = 1 / 30;
const PIXEL_RATIO_STEP = 0.25;
const DECODED_TEXTURE_CACHE_BYTES = 32 * 1024 * 1024;

const decodedTextureCache = new Map<string, DecodedBlp>();
let decodedTextureCacheBytes = 0;

function decodeTextureCached(url: string): Promise<DecodedBlp | null> {
  const cached = decodedTextureCache.get(url);
  if (cached) {
    decodedTextureCache.delete(url);
    decodedTextureCache.set(url, cached);
    return Promise.resolve(cached);
  }
  return fetchBinary(url)
    .then((buffer) => decodeBlp(buffer))
    .catch(() => null)
    .then((decoded) => {
      if (!decoded) return null;
      decodedTextureCache.set(url, decoded);
      decodedTextureCacheBytes += decoded.rgba.byteLength;
      while (decodedTextureCacheBytes > DECODED_TEXTURE_CACHE_BYTES) {
        const oldest = decodedTextureCache.keys().next().value;
        if (oldest === undefined) break;
        const evicted = decodedTextureCache.get(oldest);
        decodedTextureCache.delete(oldest);
        decodedTextureCacheBytes -= evicted?.rgba.byteLength ?? 0;
      }
      return decoded;
    });
}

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
  anisotropy: number,
): Promise<Record<number, THREE.DataTexture>> {
  const result: Record<number, THREE.DataTexture> = {};
  await Promise.all(
    model.textures.map(async ({ slot, key }) => {
      const decoded = await decodeTextureCached(`${base}/models/${key}.blp`);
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
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = anisotropy;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      result[slot] = texture;
    }),
  );
  return result;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = CONTACT_SHADOW_SIZE;
  canvas.height = CONTACT_SHADOW_SIZE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const half = CONTACT_SHADOW_SIZE / 2;
  const gradient = context.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
  gradient.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, CONTACT_SHADOW_SIZE, CONTACT_SHADOW_SIZE);
  return new THREE.CanvasTexture(canvas);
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

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  let environmentTarget: THREE.WebGLRenderTarget | null = null;
  let shadowTexture: THREE.CanvasTexture | null = null;

  try {
    const width = container.clientWidth || 480;
    const height = container.clientHeight || 320;
    let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const parsed = await parseM2WithSkin(m2Buffer, skinBuffer);
    const textures = await loadTextures(
      model,
      base,
      Math.min(MAX_ANISOTROPY, renderer.capabilities.getMaxAnisotropy()),
    );
    const { m2, skin } = parsed;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.01, 1000);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const environmentScene = new RoomEnvironment(renderer);
    environmentTarget = pmrem.fromScene(environmentScene, 0.04);
    environmentScene.dispose();
    pmrem.dispose();
    scene.environment = environmentTarget.texture;

    const materials: (THREE.MeshBasicMaterial | THREE.MeshStandardMaterial)[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const meshes: THREE.Mesh[] = [];
    const skinnedMeshes: THREE.SkinnedMesh[] = [];
    const skeletonResult = buildSkeleton(m2.bones);
    const skeleton = skeletonResult?.skeleton ?? null;
    const rootBone = skeletonResult?.rootBone ?? null;

    if (rootBone) scene.add(rootBone);

    const submeshGeometries = new Map<number, ReturnType<typeof buildSubmeshGeometry>>();
    for (let index = 0; index < skin.submeshes.length; index++) {
      const built = buildSubmeshGeometry(m2, skin, index);
      submeshGeometries.set(index, built);
      if (built) geometries.push(built.geometry);
    }

    const attachMesh = (
      built: NonNullable<ReturnType<typeof buildSubmeshGeometry>>,
      material: THREE.Material,
      renderOrder: number,
    ) => {
      const mesh =
        built.hasSkinning && skeleton
          ? new THREE.SkinnedMesh(built.geometry, material)
          : new THREE.Mesh(built.geometry, material);
      mesh.renderOrder = renderOrder;
      scene.add(mesh);
      meshes.push(mesh);
      if (mesh instanceof THREE.SkinnedMesh) skinnedMeshes.push(mesh);
    };

    const profile = materialProfileForModel(model.m2Key);
    const renderedSubmeshes = new Set<number>();
    for (const batch of skin.batches) {
      const built = submeshGeometries.get(batch.submeshIndex);
      if (!built || (built.geometry.attributes.position?.count ?? 0) === 0) continue;

      const resolved = resolveBatchTexture(m2, batch);
      const texture = resolved ? (textures[resolved.index] ?? null) : null;
      const descriptor = describeBatchMaterial(m2.materials[batch.materialIndex], batch);
      let material: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
      if (isEnvironmentReflectLayer(m2, batch)) {
        if (!texture) continue;
        material = createEnvironmentReflectMaterial(descriptor, texture);
      } else {
        material = createBatchMaterial(descriptor, texture, profile);
      }
      materials.push(material);
      renderedSubmeshes.add(batch.submeshIndex);
      attachMesh(built, material, batch.layer);
    }

    for (let index = 0; index < skin.submeshes.length; index++) {
      if (renderedSubmeshes.has(index)) continue;
      const built = submeshGeometries.get(index);
      if (!built || (built.geometry.attributes.position?.count ?? 0) === 0) continue;
      const material = createBatchMaterial(
        describeBatchMaterial(undefined, { layer: 0 }),
        null,
        profile,
      );
      materials.push(material);
      attachMesh(built, material, 0);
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
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const center = sphere.center.clone();
    const radius = Math.max(sphere.radius, 0.01);

    scene.add(
      new THREE.HemisphereLight(
        HEMISPHERE_SKY_COLOR,
        HEMISPHERE_GROUND_COLOR,
        HEMISPHERE_INTENSITY,
      ),
    );
    for (const light of DIRECTIONAL_LIGHTS) {
      const directional = new THREE.DirectionalLight(light.color, light.intensity);
      directional.position
        .copy(center)
        .addScaledVector(light.offset.clone().normalize(), radius * 4);
      directional.target.position.copy(center);
      scene.add(directional);
      scene.add(directional.target);
    }

    shadowTexture = createContactShadowTexture();
    const shadowSize = radius * 2.6;
    const shadowMaterial = new THREE.MeshBasicMaterial({
      ...(shadowTexture ? { map: shadowTexture } : {}),
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(shadowSize, shadowSize), shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(center.x, bounds.min.y + radius * 0.002, center.z);
    shadow.renderOrder = -1;
    scene.add(shadow);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = AUTO_ROTATE_SPEED;

    const fitCamera = () => {
      const halfVerticalFov = THREE.MathUtils.degToRad(CAMERA_FOV) / 2;
      const tanVertical = Math.tan(halfVerticalFov);
      const tanHorizontal = tanVertical * camera.aspect;
      const right = new THREE.Vector3()
        .crossVectors(new THREE.Vector3(0, 1, 0), VIEW_DIRECTION)
        .normalize();
      const up = new THREE.Vector3().crossVectors(VIEW_DIRECTION, right).normalize();
      const corner = new THREE.Vector3();
      const relative = new THREE.Vector3();
      let distance = 0;
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            corner.set(x, y, z);
            relative.subVectors(corner, center);
            const depthOffset = relative.dot(VIEW_DIRECTION);
            distance = Math.max(
              distance,
              Math.abs(relative.dot(right)) / tanHorizontal + depthOffset,
              Math.abs(relative.dot(up)) / tanVertical + depthOffset,
            );
          }
        }
      }
      distance = Math.max(distance * CAMERA_FIT_MARGIN, radius * 0.5);
      camera.near = Math.max(radius / 100, 0.001);
      camera.far = Math.max(radius * 100, 10);
      camera.position.copy(center).addScaledVector(VIEW_DIRECTION, distance);
      camera.updateProjectionMatrix();
      controls.target.copy(center);
      controls.update();
    };
    fitCamera();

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

    let currentAction: THREE.AnimationAction | null = null;
    let currentState: AnimationState | null = null;
    const playAnimation = (state: AnimationState) => {
      if (!mixer) return;
      if (currentState === state) return;
      const clip = getClip(state);
      if (!clip) return;
      const next = mixer.clipAction(clip);
      next.reset();
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.play();
      if (currentAction && currentAction !== next) {
        next.crossFadeFrom(currentAction, ANIMATION_FADE_SECONDS, false);
      }
      currentAction = next;
      currentState = state;
    };
    playAnimation('stand');

    container.appendChild(renderer.domElement);

    let disposed = false;
    let frameId = 0;
    let running = false;
    let onScreen = true;
    const clock = new THREE.Clock();
    let warmupFrames = FRAME_SAMPLE_WARMUP;
    let sampleFrames = 0;
    let sampleSeconds = 0;

    const renderFrame = () => {
      if (disposed || !running) return;
      frameId = requestAnimationFrame(renderFrame);
      const delta = clock.getDelta();
      mixer?.update(delta);
      controls.update();
      renderer.render(scene, camera);

      if (pixelRatio <= 1) return;
      if (warmupFrames > 0) {
        warmupFrames--;
        return;
      }
      sampleFrames++;
      sampleSeconds += Math.min(delta, 0.1);
      if (sampleFrames < FRAME_SAMPLE_COUNT) return;
      const average = sampleSeconds / sampleFrames;
      sampleFrames = 0;
      sampleSeconds = 0;
      if (average > FRAME_TIME_BUDGET_SECONDS) {
        pixelRatio = Math.max(1, pixelRatio - PIXEL_RATIO_STEP);
        renderer.setPixelRatio(pixelRatio);
      }
    };
    const pause = () => {
      if (!running) return;
      running = false;
      cancelAnimationFrame(frameId);
    };
    const resume = () => {
      if (disposed || running || document.hidden || !onScreen) return;
      running = true;
      clock.getDelta();
      frameId = requestAnimationFrame(renderFrame);
    };
    const handleVisibilityChange = () => {
      if (document.hidden) pause();
      else resume();
    };
    const intersectionObserver =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1];
            if (!entry) return;
            onScreen = entry.isIntersecting;
            if (onScreen) resume();
            else pause();
          });
    intersectionObserver?.observe(container);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    resume();

    let framed = container.clientWidth > 0 && container.clientHeight > 0;
    const resize = () => {
      const nextWidth = container.clientWidth;
      const nextHeight = container.clientHeight;
      if (nextWidth <= 0 || nextHeight <= 0) return;
      renderer.setSize(nextWidth, nextHeight);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      if (!framed) {
        framed = true;
        fitCamera();
      }
    };
    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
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
        fitCamera();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        running = false;
        cancelAnimationFrame(frameId);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        intersectionObserver?.disconnect();
        resizeObserver?.disconnect();
        controls.dispose();
        mixer?.stopAllAction();
        for (const mesh of meshes) {
          scene.remove(mesh);
        }
        if (rootBone) scene.remove(rootBone);
        skeleton?.dispose();
        for (const geometry of geometries) geometry.dispose();
        shadow.geometry.dispose();
        shadowMaterial.dispose();
        shadowTexture?.dispose();
        for (const material of materials) {
          material.map?.dispose();
          material.dispose();
        }
        for (const texture of Object.values(textures)) texture.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        environmentTarget?.dispose();
      },
    };
  } catch (error) {
    shadowTexture?.dispose();
    environmentTarget?.dispose();
    renderer.dispose();
    throw error;
  }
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
        className={`h-80 w-full overflow-hidden rounded border border-[#2a2d33] bg-[#0b0d10] bg-[radial-gradient(ellipse_at_50%_38%,#1b2230_0%,#0b0d10_72%)] ${status === 'ready' ? '' : 'hidden'}`}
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

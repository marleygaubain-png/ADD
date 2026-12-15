import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import {
  ArrowRight,
  ExternalLink,
  MousePointerClick,
  Move3d,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  MONITOR_SCREEN_HEIGHT,
  MONITOR_SCREEN_WIDTH,
  buildHeroScene,
  type BuiltHeroScene,
} from '../lib/heroSceneBuilder';
import {
  MATERIAL_FINISHES,
  SCENE_CAMERA_PRESETS,
  type SceneModuleId,
} from '../lib/scene3d';
import type { MarketingPage } from '../types';

interface HeroScene3DProps {
  onNavigatePage: (page: MarketingPage) => void;
}

const CSS_PIXELS_PER_UNIT = 300;
const SCREEN_CSS_W = Math.round(MONITOR_SCREEN_WIDTH * CSS_PIXELS_PER_UNIT); // 1206px
const SCREEN_CSS_H = Math.round(MONITOR_SCREEN_HEIGHT * CSS_PIXELS_PER_UNIT); // 636px
const SCREEN_CHROME_H = 30;
const SCREEN_VIEWPORT_H = SCREEN_CSS_H - SCREEN_CHROME_H; // 606px

// Pre-allocated scratch vectors for zero-GC render loop
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _screenPos = new THREE.Vector3();
const _screenQuat = new THREE.Quaternion();
const _screenScale = new THREE.Vector3();
const _screenForward = new THREE.Vector3();
const _toCamera = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function HeroScene3D({ onNavigatePage }: HeroScene3DProps) {
  const cssMountRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);

  const [activePreset, setActivePreset] = useState<SceneModuleId>('overview');
  const [monitorInteractive, setMonitorInteractive] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const stateRef = useRef({
    activePreset: 'overview' as SceneModuleId,
    cameraAnimating: false,
    monitorInteractive: false,
  });

  const sceneApiRef = useRef<{
    applyPreset: (id: SceneModuleId) => void;
    setScreenInteractive: (interactive: boolean) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    const cssMount = cssMountRef.current;
    if (!mount || !cssMount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: true,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 360);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    renderer.domElement.setAttribute('data-testid', 'hero-3d-canvas');
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D Aubain Design and Digital Computer Workstation'
    );

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    // Synchronized CSS3DRenderer for the live-scrolling https://www.skiptheshop.site/ monitor screen
    const cssRenderer = new CSS3DRenderer();
    cssRenderer.setSize(width, height);
    cssRenderer.domElement.style.position = 'absolute';
    cssRenderer.domElement.style.inset = '0';
    cssRenderer.domElement.style.width = '100%';
    cssRenderer.domElement.style.height = '100%';
    cssRenderer.domElement.style.overflow = 'hidden';
    cssRenderer.domElement.style.pointerEvents = 'none';
    cssMount.innerHTML = '';
    cssMount.appendChild(cssRenderer.domElement);

    // Build live skiptheshop.site screen DOM element inside CSS3DObject
    const screenWrapper = document.createElement('div');
    screenWrapper.style.width = `${SCREEN_CSS_W}px`;
    screenWrapper.style.height = `${SCREEN_CSS_H}px`;
    screenWrapper.style.background = '#111317';
    screenWrapper.style.overflow = 'hidden';
    screenWrapper.style.display = 'flex';
    screenWrapper.style.flexDirection = 'column';
    screenWrapper.style.pointerEvents = 'none';
    screenWrapper.style.backfaceVisibility = 'hidden';
    screenWrapper.setAttribute('data-testid', 'monitor-live-site-screen');

    // Crisp dark browser chrome bar
    const chromeBar = document.createElement('div');
    chromeBar.style.height = `${SCREEN_CHROME_H}px`;
    chromeBar.style.background = '#0B0D11';
    chromeBar.style.borderBottom = '1px solid #262C38';
    chromeBar.style.display = 'flex';
    chromeBar.style.alignItems = 'center';
    chromeBar.style.justifyContent = 'space-between';
    chromeBar.style.padding = '0 14px';
    chromeBar.style.fontFamily = '"JetBrains Mono", monospace';
    chromeBar.style.fontSize = '12px';
    chromeBar.style.color = '#E2E8F0';
    chromeBar.style.flexShrink = '0';
    chromeBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:7px;">
        <span style="width:9px;height:9px;border-radius:9999px;background:#EF4444;display:inline-block;"></span>
        <span style="width:9px;height:9px;border-radius:9999px;background:#F59E0B;display:inline-block;"></span>
        <span style="width:9px;height:9px;border-radius:9999px;background:#10B981;display:inline-block;"></span>
        <span style="margin-left:10px;color:#10B981;font-weight:700;">● LIVE</span>
        <span style="color:#F8FAFC;font-weight:600;">https://www.skiptheshop.site</span>
      </div>
      <span style="color:#38BDF8;font-size:11px;font-weight:700;">BUILT BY ADD</span>
    `;
    screenWrapper.appendChild(chromeBar);

    // Clipped viewport showing live scrolling skiptheshop.site iframe
    const screenViewport = document.createElement('div');
    screenViewport.style.width = `${SCREEN_CSS_W}px`;
    screenViewport.style.height = `${SCREEN_VIEWPORT_H}px`;
    screenViewport.style.overflow = 'hidden';
    screenViewport.style.position = 'relative';
    screenViewport.style.background = '#111317';
    screenWrapper.appendChild(screenViewport);

    const scrollTrack = document.createElement('div');
    scrollTrack.className = 'sts-live-scroll-track';
    scrollTrack.style.width = `${SCREEN_CSS_W}px`;
    scrollTrack.style.height = '2260px';
    screenViewport.appendChild(scrollTrack);

    const liveIframe = document.createElement('iframe');
    liveIframe.src = 'https://www.skiptheshop.site/';
    liveIframe.title = 'Skip The Shop L.L.C. Live Website on 3D Monitor';
    liveIframe.loading = 'eager';
    liveIframe.referrerPolicy = 'no-referrer';
    liveIframe.style.width = `${SCREEN_CSS_W}px`;
    liveIframe.style.height = '2260px';
    liveIframe.style.border = '0';
    liveIframe.style.display = 'block';
    liveIframe.style.background = '#111317';
    liveIframe.style.pointerEvents = 'none';
    scrollTrack.appendChild(liveIframe);

    const cssScene = new THREE.Scene();
    const cssScreenObj = new CSS3DObject(screenWrapper);
    cssScene.add(cssScreenObj);

    const applyScreenInteractiveMode = (interactive: boolean) => {
      stateRef.current.monitorInteractive = interactive;
      if (interactive) {
        cssMount.style.zIndex = '15';
        cssRenderer.domElement.style.pointerEvents = 'auto';
        screenWrapper.style.pointerEvents = 'auto';
        scrollTrack.className = '';
        scrollTrack.style.transform = 'none';
        scrollTrack.style.height = `${SCREEN_VIEWPORT_H}px`;
        liveIframe.style.height = `${SCREEN_VIEWPORT_H}px`;
        liveIframe.style.pointerEvents = 'auto';
      } else {
        cssMount.style.zIndex = '1';
        cssRenderer.domElement.style.pointerEvents = 'none';
        screenWrapper.style.pointerEvents = 'none';
        scrollTrack.className = 'sts-live-scroll-track';
        scrollTrack.style.transform = '';
        scrollTrack.style.height = '2260px';
        liveIframe.style.height = '2260px';
        liveIframe.style.pointerEvents = 'none';
      }
    };

    // Scene + Fog (keep scene.background = null so alpha cutout reveals the CSS3D live screen!)
    const scene = new THREE.Scene();
    const bgHex = MATERIAL_FINISHES.obsidian_cobalt.backgroundHex;
    scene.background = null;
    scene.fog = new THREE.FogExp2(bgHex, 0.032);

    // Studio PBR Environment Map on EVERY device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    const initialPreset = SCENE_CAMERA_PRESETS.overview;
    camera.position.set(
      initialPreset.position.x,
      initialPreset.position.y,
      initialPreset.position.z
    );

    // Warm / Cool 3-Point Studio Lighting Rig (<= 1 Shadow Caster)
    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.5);
    keyLight.position.set(6, 9, 7);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const hemiFill = new THREE.HemisphereLight(0x38bdf8, 0x0a1020, 1.15);
    scene.add(hemiFill);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.85);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    const coreAccentLight = new THREE.PointLight(0x2563eb, 4.5, 14, 1.6);
    coreAccentLight.position.set(0, 1.2, 2.2);
    scene.add(coreAccentLight);

    // Frame & software-WebGL pacing engine
    let disposed = false;
    let frameId = 0;
    let timeoutId = 0;
    let lastTime = performance.now();
    let renderBusy = false;
    let renderDirty = false;

    let built!: BuiltHeroScene;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const syncCssMonitorScreen = () => {
      built.screenMesh.updateWorldMatrix(true, false);
      built.screenMesh.matrixWorld.decompose(_screenPos, _screenQuat, _screenScale);

      cssScreenObj.position.copy(_screenPos);
      cssScreenObj.quaternion.copy(_screenQuat);
      cssScreenObj.scale.set(
        _screenScale.x / CSS_PIXELS_PER_UNIT,
        _screenScale.y / CSS_PIXELS_PER_UNIT,
        _screenScale.z / CSS_PIXELS_PER_UNIT
      );

      // Hide live CSS3D iframe smoothly when viewing the back of the monitor
      _screenForward.set(0, 0, 1).applyQuaternion(_screenQuat);
      _toCamera.subVectors(camera.position, _screenPos).normalize();
      const facingFront = _screenForward.dot(_toCamera) > 0.04;
      cssScreenObj.visible = facingFront;
      screenWrapper.style.visibility = facingFront ? 'visible' : 'hidden';
    };

    // Build Procedural 3D Computer Workstation
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    built = buildHeroScene(scene, maxAnisotropy, isSoftwareGl, () => {
      if (!disposed && isSoftwareGl) requestRender();
    });

    // Responsive camera framing shift so desktop keeps room on the left for Hero headline in Overview
    const applyCameraOffset = (w: number, presetId: SceneModuleId) => {
      const p = SCENE_CAMERA_PRESETS[presetId];
      const desktopOverviewShiftX = w >= 1024 && presetId === 'overview' ? -2.55 : 0;
      const mobileZoomOut = w < 1024 && presetId === 'overview' ? 2.1 : 0;
      _camGoal.set(
        p.position.x + desktopOverviewShiftX,
        p.position.y,
        p.position.z + mobileZoomOut
      );
      _targetGoal.set(p.target.x + desktopOverviewShiftX, p.target.y, p.target.z);
    };

    applyCameraOffset(width, 'overview');
    camera.position.copy(_camGoal);

    // OrbitControls: Click-and-hold drag to orbit ONLY — scroll wheel ALWAYS scrolls the page!
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_targetGoal);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.enableRotate = true;
    controls.enableZoom = false; // Never hijack mouse-wheel scrolling!
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.rotateSpeed = 0.75;
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onControlStart = () => {
      stateRef.current.cameraAnimating = false;
    };
    controls.addEventListener('start', onControlStart);

    // Raycasting on simplified invisible hit meshes for clicking 3D computer sections
    const raycaster = new THREE.Raycaster();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverCheck = 0;

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 55) return;
      lastHoverCheck = now;
      updatePointer(e);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(built.interactables, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moveDist > 6) return; // User orbited by dragging, not clicking a section
      updatePointer(e);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(built.interactables, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.moduleId as SceneModuleId | undefined;
        if (hitId) {
          if (hitId !== 'core' && stateRef.current.monitorInteractive) {
            applyScreenInteractiveMode(false);
            setMonitorInteractive(false);
          }
          stateRef.current.activePreset = hitId;
          applyCameraOffset(renderer.domElement.clientWidth, hitId);
          stateRef.current.cameraAnimating = true;
          built.setHighlight(hitId);
          setActivePreset(hitId);
          requestRender();
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const stepScene = (dt: number) => {
      // Every PC cooling fan rotor spins purely around its own local Z spindle!
      if (!reducedMotion) {
        for (let f = 0; f < built.gpuFans.length; f++) {
          built.gpuFans[f].rotation.z += dt * 7.2;
        }
      }

      for (let i = 0; i < built.satellites.length; i++) {
        const sat = built.satellites[i];
        const targetScale = (sat.group.userData.targetScale as number) || 1;
        const nextScale = THREE.MathUtils.damp(sat.group.scale.x, targetScale, 8, dt);
        sat.group.scale.setScalar(nextScale);
      }

      if (stateRef.current.cameraAnimating) {
        const camAlpha = isSoftwareGl ? 1 : 1 - Math.exp(-6.2 * dt);
        camera.position.lerp(_camGoal, camAlpha);
        controls.target.lerp(_targetGoal, camAlpha);
        if (
          camera.position.distanceToSquared(_camGoal) < 0.0008 &&
          controls.target.distanceToSquared(_targetGoal) < 0.0008
        ) {
          camera.position.copy(_camGoal);
          controls.target.copy(_targetGoal);
          stateRef.current.cameraAnimating = false;
        }
      }

      controls.update();
      syncCssMonitorScreen();
    };

    function requestRender() {
      if (disposed) return;
      if (!isSoftwareGl) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.016, (now - lastTime) / 1000));
        lastTime = now;
        stepScene(dt);
        renderer.render(scene, camera);
        cssRenderer.render(cssScene, camera);
        afterDraw(() => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        });
      });
    }

    const onControlChange = () => {
      syncCssMonitorScreen();
      cssRenderer.render(cssScene, camera);
      if (isSoftwareGl) requestRender();
    };
    controls.addEventListener('change', onControlChange);

    sceneApiRef.current = {
      applyPreset: (id: SceneModuleId) => {
        if (id !== 'core' && stateRef.current.monitorInteractive) {
          applyScreenInteractiveMode(false);
          setMonitorInteractive(false);
        }
        stateRef.current.activePreset = id;
        applyCameraOffset(renderer.domElement.clientWidth, id);
        stateRef.current.cameraAnimating = true;
        built.setHighlight(id);
        requestRender();
      },
      setScreenInteractive: (interactive: boolean) => {
        applyScreenInteractiveMode(interactive);
        requestRender();
      },
      requestRender,
    };

    const tickGpu = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      stepScene(dt);
      renderer.render(scene, camera);
      cssRenderer.render(cssScene, camera);
      frameId = requestAnimationFrame(tickGpu);
    };

    if (isSoftwareGl) {
      requestRender();
    } else {
      frameId = requestAnimationFrame(tickGpu);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(Math.round(entry.contentRect.width), 320);
      const nextH = Math.max(Math.round(entry.contentRect.height), 360);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      cssRenderer.setSize(nextW, nextH);
      applyCameraOffset(nextW, stateRef.current.activePreset);
      syncCssMonitorScreen();
      cssRenderer.render(cssScene, camera);
      if (isSoftwareGl) requestRender();
    });
    resizeObserver.observe(mount);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timeoutId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      built.dispose();
      envTarget.dispose();
      renderer.dispose();
      cssMount.innerHTML = '';
      sceneApiRef.current = null;
    };
  }, []);

  const handleResetView = () => {
    setMonitorInteractive(false);
    setActivePreset('overview');
    sceneApiRef.current?.setScreenInteractive(false);
    sceneApiRef.current?.applyPreset('overview');
  };

  const handleToggleMonitorInteractive = () => {
    const next = !monitorInteractive;
    setMonitorInteractive(next);
    sceneApiRef.current?.setScreenInteractive(next);
  };

  const currentInfo = SCENE_CAMERA_PRESETS[activePreset];
  const isInspectingModule = activePreset !== 'overview';

  const heroCopyBlock = (
    <div className="max-w-lg space-y-4 sm:space-y-5">
      <div className="flex items-center gap-3.5 sm:gap-4">
        <img
          src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
          alt="Aubain Design and Digital gaming emblem logo"
          referrerPolicy="no-referrer"
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover ring-1 ring-[#38BDF8]/55 bg-[#070B14] shadow-lg shrink-0"
        />
        <div className="min-w-0">
          <p className="font-display font-extrabold text-2xl sm:text-3xl lg:text-[34px] tracking-tight text-white leading-tight">
            Aubain Design <span className="text-[#38BDF8]">and Digital</span>
          </p>
          <p className="text-[11px] sm:text-xs font-mono font-semibold uppercase tracking-widest text-slate-300 mt-0.5">
            ADD · Interactive Quoting &amp; Booking Systems
          </p>
        </div>
      </div>

      <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[48px] tracking-tight text-white leading-[1.08]">
        Stop Quoting Clients in Text Messages.{' '}
        <span className="text-[#38BDF8] block mt-1.5">
          Fill Your Calendar on Autopilot.
        </span>
      </h1>

      <p className="text-sm sm:text-base text-slate-200 max-w-md leading-relaxed">
        Custom booking &amp; quoting web apps for any business type—with tailored pricing math,
        flexible 1-hour or 2-hour booking blocks, Day-One branding kits, and a private owner portal
        like{' '}
        <a
          href="https://skiptheshop.site"
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto text-white underline decoration-[#38BDF8] underline-offset-4 hover:text-[#38BDF8]"
        >
          skiptheshop.site
        </a>
        .
      </p>

      <div className="pointer-events-auto flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => onNavigatePage('pricing')}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm transition-colors whitespace-nowrap"
        >
          <span>View Plans &amp; Founding Rates</span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onNavigatePage('simulator')}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-white font-semibold text-sm transition-colors whitespace-nowrap"
        >
          <Sliders className="w-4 h-4 text-[#38BDF8]" />
          <span>Live Quote Simulator</span>
        </button>
      </div>
    </div>
  );

  return (
    <section
      aria-label="Interactive 3D Computer Workstation Showcase"
      data-testid="hero-3d-stage"
      data-active-preset={activePreset}
      className="relative w-full bg-[#070B14] border-b border-[#1E293B] overflow-hidden"
    >
      {/* Mobile & Tablet (< lg): Crisp Hero Copy ABOVE the 3D Stage */}
      <div className="lg:hidden px-4 sm:px-6 pt-7 pb-6 bg-[#070B14] border-b border-[#1E293B]/80">
        {heroCopyBlock}
      </div>

      {/* Interactive 3D Viewport Container (No bottom 3D controls bar!) */}
      <div className="relative w-full h-[440px] sm:h-[520px] lg:h-[700px] select-none overflow-hidden bg-[#070B14]">
        {/* Layer 1: Synchronized CSS3D Live skiptheshop.site Monitor Screen */}
        <div
          ref={cssMountRef}
          className="absolute inset-0 w-full h-full"
          style={{ zIndex: 1 }}
        />

        {/* Layer 2: WebGL 3D Computer Workstation (with depth-preserving monitor cutout) */}
        <div
          ref={canvasMountRef}
          className="absolute inset-0 w-full h-full"
          style={{ zIndex: 2 }}
        />

        {/* Graceful Static Fallback if WebGL is unavailable */}
        {webglUnavailable && (
          <div className="absolute inset-0 z-10 bg-dark-grid flex items-center justify-center p-6">
            <div className="text-center space-y-4 max-w-md">
              <img
                src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
                alt="Aubain Design and Digital gaming emblem logo"
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-2xl mx-auto ring-1 ring-[#38BDF8]/40"
              />
              <p className="text-sm text-slate-300">
                Interactive 3D WebGL view is paused on this browser. Explore our live quoting engine
                and plans using the tabs above.
              </p>
            </div>
          </div>
        )}

        {/* Desktop Left Contrast Scrim (Fades out when inspecting a clicked 3D component) */}
        <div
          aria-hidden="true"
          className={`hidden lg:block pointer-events-none absolute inset-y-0 left-0 z-10 w-[48%] bg-gradient-to-r from-[#070B14]/94 via-[#070B14]/70 to-transparent transition-opacity duration-300 ${
            isInspectingModule ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Desktop Left Semantic Hero Copy (or Clean Back Button when inspecting a clicked 3D section) */}
        <div className="hidden lg:flex pointer-events-none relative z-20 max-w-7xl mx-auto h-full px-8 flex-col justify-center">
          {!isInspectingModule && heroCopyBlock}
        </div>

        {/* Quiet Top-Right Interaction Hint (Only in Desk View) */}
        {!isInspectingModule && (
          <div className="hidden sm:flex pointer-events-none absolute top-5 right-6 z-20 items-center gap-2 px-3 py-1.5 rounded-lg bg-[#070B14]/88 border border-[#1E293B] text-[11px] text-slate-300 font-mono">
            <Move3d className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Click &amp; hold to rotate · Click any part to inspect</span>
          </div>
        )}

        {/* Minimal Contextual Inspection Bar (Appears ONLY when user clicks a 3D section) */}
        {isInspectingModule && (
          <div
            data-testid="hero-3d-inspect-bar"
            className="pointer-events-none absolute inset-x-0 top-4 z-30 flex justify-center px-3 sm:px-6"
          >
            <div className="pointer-events-auto w-full max-w-4xl rounded-2xl bg-[#070B14]/95 border border-[#1E293B] shadow-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-bold text-white transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Desk View</span>
                </button>
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#38BDF8] font-bold">
                    {currentInfo.eyebrow}
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-white truncate">
                    {currentInfo.title}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activePreset === 'core' && (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleMonitorInteractive}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        monitorInteractive
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-[#0F172A] hover:bg-[#1E293B] border border-[#38BDF8]/50 text-[#38BDF8]'
                      }`}
                    >
                      <MousePointerClick className="w-3.5 h-3.5" />
                      <span>
                        {monitorInteractive ? 'Resume Live Auto-Scroll' : 'Scroll Live Site'}
                      </span>
                    </button>
                    <a
                      href="https://www.skiptheshop.site/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-semibold text-slate-200 whitespace-nowrap"
                    >
                      <span>skiptheshop.site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onNavigatePage(currentInfo.ctaTarget)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold whitespace-nowrap transition-colors"
                >
                  <span>{currentInfo.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

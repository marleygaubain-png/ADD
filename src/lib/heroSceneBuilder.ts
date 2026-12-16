import * as THREE from 'three';
const addLogoAssetUrl = '/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg';
import {
  MATERIAL_FINISHES,
  type MaterialFinishId,
  type SceneModuleId,
  type Vec3Tuple,
} from './scene3d';

export interface SatelliteRef {
  id: SceneModuleId;
  group: THREE.Group;
  basePosition: Vec3Tuple;
  explodeDir: Vec3Tuple;
  explodeDistance: number;
  detailLayers: { obj: THREE.Object3D; basePos: THREE.Vector3; explodeOffset: THREE.Vector3 }[];
}

export interface BuiltHeroScene {
  root: THREE.Group;
  screenMesh: THREE.Mesh;
  satellites: SatelliteRef[];
  interactables: THREE.Object3D[];
  gpuFans: THREE.Object3D[];
  applyFinish: (finishId: MaterialFinishId, scene: THREE.Scene) => void;
  setHighlight: (activeId: SceneModuleId) => void;
  dispose: () => void;
}

const DESK_Y = -1.25;
export const MONITOR_SCREEN_WIDTH = 4.02;
export const MONITOR_SCREEN_HEIGHT = 2.12;

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7e8ba0';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const shade = 116 + ((y * 19) % 28);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    ctx.fillRect(0, y, 512, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createMotherboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1322';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const x = 28 + i * 26;
    ctx.beginPath();
    ctx.moveTo(x, 20);
    ctx.lineTo(x, 180 + (i % 4) * 35);
    ctx.lineTo(x + 20, 205 + (i % 4) * 35);
    ctx.lineTo(x + 20, 490);
    ctx.stroke();
  }
  ctx.fillStyle = '#38bdf8';
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.arc(48 + (i % 8) * 56, 60 + Math.floor(i / 8) * 380, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#162238';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.fillRect(300, 320, 140, 120);
  ctx.strokeRect(300, 320, 140, 120);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 26px "JetBrains Mono", monospace';
  ctx.fillText('ADD CORE', 316, 390);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Die-cut vinyl sticker featuring the authentic Skip The Shop L.L.C. logo
 * (crimson oil-drop + chrome wrench badge from skiptheshop.site/favicon.svg).
 */
function createSkipTheShopStickerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Outer die-cut white vinyl sticker backing with soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  drawRoundedRect(ctx, 22, 22, 468, 468, 92);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.restore();

  // Inner dark metallic automotive badge (matches skiptheshop.site/favicon.svg)
  const bgGrad = ctx.createLinearGradient(44, 44, 468, 468);
  bgGrad.addColorStop(0, '#1E242E');
  bgGrad.addColorStop(1, '#0B0D11');
  drawRoundedRect(ctx, 42, 42, 428, 428, 76);
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#D62828';
  ctx.stroke();

  // Inner subtle chrome hairline ring
  drawRoundedRect(ctx, 64, 64, 384, 384, 58);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.stroke();

  // Draw the authentic SVG oil drop + chrome wrench centered in upper portion
  ctx.save();
  ctx.translate(106, 62);
  ctx.scale(4.7, 4.7);

  // Crimson Oil Drop
  const dropGrad = ctx.createLinearGradient(32, 10.5, 32, 54.5);
  dropGrad.addColorStop(0, '#EF4444');
  dropGrad.addColorStop(1, '#B01E1E');
  const dropPath = new Path2D(
    'M32 10.5C32 10.5 16.5 28.2 16.5 39.2C16.5 47.9 23.4 54.5 32 54.5C40.6 54.5 47.5 47.9 47.5 39.2C47.5 28.2 32 10.5 32 10.5Z'
  );
  ctx.fillStyle = dropGrad;
  ctx.fill(dropPath);

  // Oil Drop Specular Highlight Arc
  const highlightPath = new Path2D('M22.2 36.2C22.8 31.8 25.3 26.8 28.4 22.6');
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke(highlightPath);

  // Chrome Mechanic Wrench inside the drop
  ctx.save();
  ctx.translate(-5.2, 2.6);
  const wrenchGrad = ctx.createLinearGradient(29, 29, 45, 45);
  wrenchGrad.addColorStop(0, '#FFFFFF');
  wrenchGrad.addColorStop(1, '#D4DAE2');
  const wrenchPath = new Path2D(
    'M37.9 30.8C36.6 29.5 34.7 29.1 33 29.7L35.4 32.1C35.8 32.5 35.8 33.2 35.4 33.6L33.6 35.4C33.2 35.8 32.5 35.8 32.1 35.4L29.7 33C29.1 34.7 29.5 36.6 30.8 37.9C32 39.1 33.7 39.5 35.3 39.1L40.8 44.6C41.7 45.5 43.2 45.5 44.1 44.6L44.6 44.1C45.5 43.2 45.5 41.7 44.6 40.8L39.1 35.3C39.5 33.7 39.1 32 37.9 30.8Z'
  );
  ctx.fillStyle = wrenchGrad;
  ctx.fill(wrenchPath);
  ctx.restore();
  ctx.restore();

  // Crisp Vinyl Decal Label Ribbon
  drawRoundedRect(ctx, 84, 344, 344, 72, 20);
  ctx.fillStyle = '#D62828';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 34px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SKIP THE SHOP', 256, 376);
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FEE2E2';
  ctx.fillText('SKIPTHESHOP.SITE', 256, 404);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Die-cut vinyl sticker featuring the Aubain Design and Digital (ADD) 3D logo.
 * Draws an immediate crisp vector frame, then composites the real ADD 3D logo JPG as soon as it loads.
 */
function createAddLogoStickerTexture(
  maxAnisotropy: number,
  onAsyncTextureReady?: () => void
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const drawStickerBase = (logoImg?: HTMLImageElement) => {
    ctx.clearRect(0, 0, size, size);

    // Outer die-cut white vinyl border
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    drawRoundedRect(ctx, 22, 22, 468, 468, 92);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.restore();

    // Inner cobalt-obsidian badge
    const bgGrad = ctx.createLinearGradient(42, 42, 470, 470);
    bgGrad.addColorStop(0, '#0F172A');
    bgGrad.addColorStop(1, '#070B14');
    drawRoundedRect(ctx, 42, 42, 428, 428, 76);
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#38BDF8';
    ctx.stroke();

    if (logoImg) {
      ctx.save();
      drawRoundedRect(ctx, 74, 62, 364, 272, 42);
      ctx.clip();
      ctx.drawImage(logoImg, 74, 48, 364, 300);
      ctx.restore();

      drawRoundedRect(ctx, 74, 62, 364, 272, 42);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.stroke();
    } else {
      // Crisp immediate fallback monogram while JPG loads
      const innerGrad = ctx.createLinearGradient(120, 80, 390, 320);
      innerGrad.addColorStop(0, '#38BDF8');
      innerGrad.addColorStop(1, '#2563EB');
      ctx.fillStyle = innerGrad;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 132px "Outfit", sans-serif';
      ctx.fillText('ADD', 256, 204);
    }

    // Crisp Bottom Vinyl Ribbon
    drawRoundedRect(ctx, 76, 348, 360, 74, 20);
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 28px "Outfit", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('AUBAIN DESIGN', 256, 376);
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillStyle = '#BAE6FD';
    ctx.fillText('AND DIGITAL · ADD', 256, 405);
  };

  drawStickerBase();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawStickerBase(img);
    tex.needsUpdate = true;
    onAsyncTextureReady?.();
  };
  img.src = addLogoAssetUrl;

  return tex;
}

function createTabletLaunchKitTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 512, 680);
  bg.addColorStop(0, '#070b14');
  bg.addColorStop(1, '#101c34');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 680);

  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, 512, 16);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 17px "JetBrains Mono", monospace';
  ctx.fillText('ADD · DAY-ONE LAUNCH KIT', 36, 62);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Out-the-Door Ready', 36, 108);

  const items = [
    { name: '3D Logo & Favicon Pack', price: '+$149', color: '#38bdf8' },
    { name: 'QR Business Card Print', price: '+$89', color: '#38bdf8' },
    { name: 'Google Business & SEO', price: '+$149', color: '#38bdf8' },
    { name: 'Priority Express Build', price: '+$150', color: '#10b981' },
  ];
  items.forEach((item, i) => {
    const iy = 138 + i * 82;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, iy, 440, 68);
    ctx.strokeStyle = i === 3 ? '#10b981' : '#1e293b';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, iy, 440, 68);

    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('✓', 56, iy + 41);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "Inter", sans-serif';
    ctx.fillText(item.name, 90, iy + 41);

    ctx.fillStyle = item.color;
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText(item.price, 392, iy + 41);
  });

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(36, 480, 440, 164);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 480, 440, 164);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(58, 502, 120, 120);
  ctx.fillStyle = '#070b14';
  const qrBits = [
    [1, 1, 1, 0, 1, 1, 1],
    [1, 0, 1, 1, 0, 0, 1],
    [1, 1, 1, 0, 1, 0, 1],
    [0, 1, 0, 1, 0, 1, 0],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 1, 0, 0, 1, 1, 0],
    [1, 1, 1, 0, 1, 0, 1],
  ];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      if (qrBits[r][c]) {
        ctx.fillRect(68 + c * 14, 512 + r * 14, 11, 11);
      }
    }
  }

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.fillText('INSTANT BOOKING QR', 202, 536);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Aubain Design', 202, 568);
  ctx.fillText('and Digital', 202, 594);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px "JetBrains Mono", monospace';
  ctx.fillText('Ready on Day One', 202, 622);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createBusinessCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 512, 300);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 280);

  ctx.fillStyle = '#2563eb';
  ctx.fillRect(36, 40, 84, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ADD', 43, 94);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Aubain Design', 142, 74);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('and Digital', 142, 110);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px "JetBrains Mono", monospace';
  ctx.fillText('BOOKING SYSTEMS · 3D BRANDING', 36, 198);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px "JetBrains Mono", monospace';
  ctx.fillText('WWW.AUBAINDESIGN.DIGITAL', 36, 240);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Builds an axial PC cooling fan lying cleanly in the XY plane (spindle along local Z).
 * The outer `mount` group holds the static chassis orientation, while the inner `rotor`
 * group has ZERO initial X/Y rotation so `rotor.rotation.z += dt * speed` ALWAYS spins
 * cleanly in-plane around the true center hub with zero wobble or tumbling.
 */
function createCoolingFanAssembly(
  radius: number,
  bladeCount: number,
  frameMat: THREE.Material,
  bladeMat: THREE.Material,
  accentMat: THREE.Material,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T
): { mount: THREE.Group; rotor: THREE.Group } {
  const mount = new THREE.Group();

  // Static circular shroud ring in XY plane
  const shroudRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(radius, 0.014, 10, 28)),
    accentMat
  );
  mount.add(shroudRing);

  // Static rear mounting cross-struts
  const strutGeo = track(new THREE.BoxGeometry(radius * 1.92, 0.016, 0.012));
  const strut1 = new THREE.Mesh(strutGeo, frameMat);
  strut1.position.z = -0.022;
  mount.add(strut1);

  const strut2 = new THREE.Mesh(strutGeo, frameMat);
  strut2.rotation.z = Math.PI / 2;
  strut2.position.z = -0.022;
  mount.add(strut2);

  // Spinning rotor centered at (0, 0, 0) — spins strictly around local Z axis!
  const rotor = new THREE.Group();
  mount.add(rotor);

  const hubRadius = radius * 0.28;
  const hubGeo = track(new THREE.CylinderGeometry(hubRadius, hubRadius, 0.032, 20));
  hubGeo.rotateX(Math.PI / 2); // Align cylinder spindle with local Z axis
  const hub = new THREE.Mesh(hubGeo, accentMat);
  rotor.add(hub);

  const bladeLen = radius * 0.64;
  const bladeWidth = radius * 0.24;
  const bladeGeo = track(new THREE.BoxGeometry(bladeWidth, bladeLen, 0.012));
  for (let b = 0; b < bladeCount; b++) {
    const angle = (b / bladeCount) * Math.PI * 2;
    const arm = new THREE.Group();
    arm.rotation.z = angle;

    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(0, hubRadius + bladeLen * 0.48, 0);
    blade.rotation.y = 0.44; // Realistic axial pitch angle
    arm.add(blade);
    rotor.add(arm);
  }

  return { mount, rotor };
}

/**
 * Places a glossy die-cut vinyl sticker flush on a flat side panel with clean in-plane tilt.
 */
function createTowerStickerDecal(
  texture: THREE.Texture,
  size: number,
  tiltZ: number,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T
): THREE.Group {
  const holder = new THREE.Group();
  const stickerMat = track(
    new THREE.MeshPhysicalMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(size, size)), stickerMat);
  mesh.rotation.z = tiltZ;
  holder.add(mesh);
  return holder;
}

export function buildHeroScene(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  onAsyncTextureReady?: () => void
): BuiltHeroScene {
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  scene.add(root);

  const initFinish = MATERIAL_FINISHES.obsidian_cobalt;
  const brushedMap = track(createBrushedMetalTexture(maxAnisotropy));
  const shadowTex = track(createContactShadowTexture());
  const moboTex = track(createMotherboardTexture(maxAnisotropy));
  const tabletTex = track(createTabletLaunchKitTexture(maxAnisotropy));
  const cardTex = track(createBusinessCardTexture(maxAnisotropy));
  const stsStickerTex = track(createSkipTheShopStickerTexture(maxAnisotropy));
  const addStickerTex = track(
    createAddLogoStickerTexture(maxAnisotropy, onAsyncTextureReady)
  );

  // Shared Studio PBR Materials
  const chassisMat = track(
    new THREE.MeshStandardMaterial({
      color: initFinish.chassisHex,
      metalness: initFinish.chassisMetalness,
      roughness: initFinish.chassisRoughness,
      bumpMap: brushedMap,
      bumpScale: 0.008,
    })
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b1120,
      metalness: 0.45,
      roughness: 0.42,
    })
  );

  const fanBladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.35,
      roughness: 0.32,
    })
  );

  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: initFinish.trimHex,
      metalness: initFinish.trimMetalness,
      roughness: initFinish.trimRoughness,
    })
  );

  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: initFinish.accentHex,
      emissive: initFinish.emissiveHex,
      emissiveIntensity: 1.45,
      metalness: 0.25,
      roughness: 0.2,
    })
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: initFinish.glassHex,
      metalness: 0.05,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.26 : 0.85,
      ior: 1.48,
      thickness: 0.12,
    })
  );

  const deskSurfaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x101829,
      metalness: 0.32,
      roughness: 0.52,
      bumpMap: brushedMap,
      bumpScale: 0.004,
    })
  );

  const deskMatFabric = track(
    new THREE.MeshStandardMaterial({
      color: 0x0a0f1d,
      metalness: 0.08,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );

  const addContactShadow = (
    parent: THREE.Object3D,
    w: number,
    d: number,
    x: number,
    y: number,
    z: number
  ) => {
    const geo = track(new THREE.PlaneGeometry(w, d));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, shadowMat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
  };

  // =========================================================================
  // STUDIO DESK, DESK MAT, LEGS & ROUTED CABLES
  // =========================================================================
  const deskGroup = new THREE.Group();
  root.add(deskGroup);

  const floorGrid = new THREE.GridHelper(28, 28, 0x1e3a5f, 0x0f1a2e);
  floorGrid.position.y = DESK_Y - 2.35;
  deskGroup.add(floorGrid);

  const deskTopGeo = track(new THREE.BoxGeometry(9.2, 0.2, 4.4));
  const deskTop = new THREE.Mesh(deskTopGeo, deskSurfaceMat);
  deskTop.position.set(0.05, DESK_Y - 0.1, 0.05);
  deskTop.receiveShadow = !isSoftwareGl;
  deskGroup.add(deskTop);

  const frontLipGeo = track(new THREE.BoxGeometry(9.22, 0.045, 0.05));
  const frontLip = new THREE.Mesh(frontLipGeo, trimMat);
  frontLip.position.set(0.05, DESK_Y - 0.025, 2.25);
  deskGroup.add(frontLip);

  const rearLightGeo = track(new THREE.BoxGeometry(8.6, 0.04, 0.04));
  const rearLight = new THREE.Mesh(rearLightGeo, accentMat);
  rearLight.position.set(0.05, DESK_Y - 0.03, -2.14);
  deskGroup.add(rearLight);

  const legGeo = track(new THREE.BoxGeometry(0.18, 2.2, 0.22));
  const legPositions: [number, number][] = [
    [-4.1, -1.7],
    [4.2, -1.7],
    [-4.1, 1.7],
    [4.2, 1.7],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, darkTrimMat);
    leg.position.set(lx, DESK_Y - 1.28, lz);
    deskGroup.add(leg);
  }

  const crossbarGeo = track(new THREE.BoxGeometry(8.2, 0.12, 0.12));
  const crossbar = new THREE.Mesh(crossbarGeo, darkTrimMat);
  crossbar.position.set(0.05, DESK_Y - 1.7, -1.7);
  deskGroup.add(crossbar);

  const matGeo = track(new THREE.BoxGeometry(5.15, 0.022, 2.45));
  const deskMat = new THREE.Mesh(matGeo, deskMatFabric);
  deskMat.position.set(0.05, DESK_Y + 0.011, 0.72);
  deskMat.receiveShadow = !isSoftwareGl;
  deskGroup.add(deskMat);

  const matBorderGeo = track(new THREE.BoxGeometry(5.19, 0.014, 2.49));
  const matBorder = new THREE.Mesh(matBorderGeo, trimMat);
  matBorder.position.set(0.05, DESK_Y + 0.006, 0.72);
  deskGroup.add(matBorder);

  const cableMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.35,
      roughness: 0.6,
    })
  );
  const cablePaths = [
    [
      new THREE.Vector3(-0.15, DESK_Y + 0.28, -0.9),
      new THREE.Vector3(0.85, DESK_Y + 0.05, -1.38),
      new THREE.Vector3(2.2, DESK_Y + 0.05, -1.48),
      new THREE.Vector3(2.9, DESK_Y + 0.48, -1.25),
    ],
    [
      new THREE.Vector3(-0.35, DESK_Y + 0.08, 0.68),
      new THREE.Vector3(-0.35, DESK_Y + 0.05, 0.25),
      new THREE.Vector3(0.45, DESK_Y + 0.04, -0.25),
      new THREE.Vector3(1.65, DESK_Y + 0.04, -1.12),
    ],
    [
      new THREE.Vector3(-2.5, DESK_Y + 0.14, -0.15),
      new THREE.Vector3(-1.85, DESK_Y + 0.04, -0.78),
      new THREE.Vector3(-0.55, DESK_Y + 0.05, -0.92),
    ],
  ];
  for (const pts of cablePaths) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = track(new THREE.TubeGeometry(curve, 24, 0.024, 8, false));
    const tube = new THREE.Mesh(tubeGeo, cableMat);
    deskGroup.add(tube);
  }

  const satellites: SatelliteRef[] = [];
  const interactables: THREE.Object3D[] = [];
  const gpuFans: THREE.Object3D[] = [];

  // =========================================================================
  // MODULE 1 (core): ULTRAWIDE 3D STUDIO MONITOR (LIVE SKIPTHESHOP.SITE SCREEN)
  // =========================================================================
  const monitorBase: Vec3Tuple = { x: -0.15, y: DESK_Y, z: -0.55 };
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(monitorBase.x, monitorBase.y, monitorBase.z);
  root.add(monitorGroup);

  addContactShadow(monitorGroup, 2.2, 1.35, 0, 0.015, 0.02);

  const footShape = createRoundedRectShape(1.52, 0.88, 0.12);
  const footGeo = track(
    new THREE.ExtrudeGeometry(footShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
    })
  );
  footGeo.rotateX(Math.PI / 2);
  const monitorFoot = new THREE.Mesh(footGeo, chassisMat);
  monitorFoot.position.set(0, 0.075, 0.05);
  monitorFoot.castShadow = !isSoftwareGl;
  monitorGroup.add(monitorFoot);

  const standNeckGroup = new THREE.Group();
  monitorGroup.add(standNeckGroup);

  const neckGeo = track(new THREE.BoxGeometry(0.32, 1.65, 0.1));
  const neckMesh = new THREE.Mesh(neckGeo, chassisMat);
  neckMesh.position.set(0, 0.88, -0.24);
  neckMesh.rotation.x = 0.14;
  neckMesh.castShadow = !isSoftwareGl;
  standNeckGroup.add(neckMesh);

  const vesaArmGeo = track(new THREE.BoxGeometry(0.46, 0.36, 0.16));
  const vesaArm = new THREE.Mesh(vesaArmGeo, darkTrimMat);
  vesaArm.position.set(0, 1.72, -0.12);
  standNeckGroup.add(vesaArm);

  const displayPivot = new THREE.Group();
  displayPivot.position.set(0, 1.92, 0.02);
  displayPivot.rotation.x = -0.04;
  monitorGroup.add(displayPivot);

  const frameShape = createRoundedRectShape(4.25, 2.38, 0.11);
  const frameGeo = track(
    new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    })
  );
  frameGeo.center();
  const monitorFrame = new THREE.Mesh(frameGeo, chassisMat);
  monitorFrame.castShadow = !isSoftwareGl;
  displayPivot.add(monitorFrame);

  const frontDisplayLayer = new THREE.Group();
  frontDisplayLayer.position.set(0, 0, 0.068);
  displayPivot.add(frontDisplayLayer);

  const bezelGeo = track(new THREE.BoxGeometry(4.18, 2.3, 0.02));
  const bezelMesh = new THREE.Mesh(bezelGeo, darkTrimMat);
  frontDisplayLayer.add(bezelMesh);

  // Depth-preserving transparent cutout panel that reveals the synchronized live
  // CSS3D skiptheshop.site iframe directly behind the monitor bezel with true 3D occlusion!
  const screenGeo = track(new THREE.PlaneGeometry(MONITOR_SCREEN_WIDTH, MONITOR_SCREEN_HEIGHT));
  const screenCutoutMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      opacity: 0,
      blending: THREE.NoBlending,
      side: THREE.FrontSide,
    })
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenCutoutMat);
  screenMesh.position.set(0, 0.03, 0.014);
  frontDisplayLayer.add(screenMesh);

  const chinTrimGeo = track(new THREE.BoxGeometry(4.18, 0.05, 0.024));
  const chinTrim = new THREE.Mesh(chinTrimGeo, trimMat);
  chinTrim.position.set(0, -1.14, 0.005);
  frontDisplayLayer.add(chinTrim);

  const powerLedGeo = track(new THREE.BoxGeometry(0.14, 0.016, 0.03));
  const powerLed = new THREE.Mesh(powerLedGeo, accentMat);
  powerLed.position.set(0, -1.09, 0.014);
  frontDisplayLayer.add(powerLed);

  const rearBiasGroup = new THREE.Group();
  rearBiasGroup.position.set(0, 0, -0.075);
  displayPivot.add(rearBiasGroup);

  const rearPlateGeo = track(new THREE.BoxGeometry(2.6, 1.3, 0.04));
  const rearPlate = new THREE.Mesh(rearPlateGeo, darkTrimMat);
  rearBiasGroup.add(rearPlate);

  const biasBarGeo = track(new THREE.BoxGeometry(2.35, 0.06, 0.05));
  const biasBarTop = new THREE.Mesh(biasBarGeo, accentMat);
  biasBarTop.position.set(0, 0.56, -0.02);
  rearBiasGroup.add(biasBarTop);

  const biasBarBottom = new THREE.Mesh(biasBarGeo, accentMat);
  biasBarBottom.position.set(0, -0.56, -0.02);
  rearBiasGroup.add(biasBarBottom);

  const monitorHit = new THREE.Mesh(track(new THREE.BoxGeometry(4.45, 3.3, 0.95)), hitMat);
  monitorHit.position.set(0, 1.65, 0);
  monitorHit.userData.moduleId = 'core';
  monitorGroup.add(monitorHit);
  interactables.push(monitorHit);

  satellites.push({
    id: 'core',
    group: monitorGroup,
    basePosition: monitorBase,
    explodeDir: { x: 0, y: 0.45, z: -0.25 },
    explodeDistance: 0.45,
    detailLayers: [
      {
        obj: frontDisplayLayer,
        basePos: frontDisplayLayer.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0, 0.42),
      },
      {
        obj: rearBiasGroup,
        basePos: rearBiasGroup.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0, -0.45),
      },
      {
        obj: standNeckGroup,
        basePos: standNeckGroup.position.clone(),
        explodeOffset: new THREE.Vector3(0, -0.18, -0.25),
      },
    ],
  });

  // =========================================================================
  // MODULE 2 (quote_engine): GAMING PC TOWER WITH FIXED FANS + VINYL STICKERS
  // =========================================================================
  const towerBase: Vec3Tuple = { x: 2.95, y: DESK_Y, z: -0.35 };
  const towerGroup = new THREE.Group();
  towerGroup.position.set(towerBase.x, towerBase.y, towerBase.z);
  towerGroup.rotation.y = -0.24; // Angled slightly so stickers, tempered glass & front intake fans shine
  root.add(towerGroup);

  addContactShadow(towerGroup, 1.75, 2.65, 0, 0.015, 0);

  const towerFootGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 16));
  const towerFootCoords: [number, number][] = [
    [-0.44, -0.85],
    [0.44, -0.85],
    [-0.44, 0.85],
    [0.44, 0.85],
  ];
  for (const [fx, fz] of towerFootCoords) {
    const f = new THREE.Mesh(towerFootGeo, trimMat);
    f.position.set(fx, 0.045, fz);
    towerGroup.add(f);
  }

  const towerH = 2.48;
  const towerW = 1.16;
  const towerD = 2.12;
  const shellThickness = 0.07;

  const bottomPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(towerW, shellThickness, towerD)),
    chassisMat
  );
  bottomPlate.position.set(0, 0.1 + shellThickness / 2, 0);
  towerGroup.add(bottomPlate);

  const psuShroud = new THREE.Mesh(
    track(new THREE.BoxGeometry(towerW - 0.1, 0.54, towerD - 0.16)),
    darkTrimMat
  );
  psuShroud.position.set(0.02, 0.41, -0.02);
  towerGroup.add(psuShroud);

  const topPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(towerW, shellThickness, towerD)),
    chassisMat
  );
  topPlate.position.set(0, 0.1 + towerH - shellThickness / 2, 0);
  topPlate.castShadow = !isSoftwareGl;
  towerGroup.add(topPlate);

  const topVent = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.02, 1.38)), darkTrimMat);
  topVent.position.set(0, 2.585, -0.1);
  towerGroup.add(topVent);

  const powerRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.055, 0.012, 10, 24)),
    accentMat
  );
  powerRing.rotation.x = Math.PI / 2;
  powerRing.position.set(-0.28, 2.59, 0.86);
  towerGroup.add(powerRing);

  // Right Solid Side Panel (+X)
  const rightPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(shellThickness, towerH, towerD)),
    chassisMat
  );
  rightPanel.position.set(towerW / 2 - shellThickness / 2, 0.1 + towerH / 2, 0);
  rightPanel.castShadow = !isSoftwareGl;
  towerGroup.add(rightPanel);

  // Large vinyl stickers on the Right Solid Side Panel (+X outward)
  const rightAddSticker = createTowerStickerDecal(addStickerTex, 0.78, 0.06, track);
  rightAddSticker.position.set(towerW / 2 + 0.008, 1.72, 0.34);
  rightAddSticker.rotation.y = Math.PI / 2;
  towerGroup.add(rightAddSticker);

  const rightStsSticker = createTowerStickerDecal(stsStickerTex, 0.78, -0.08, track);
  rightStsSticker.position.set(towerW / 2 + 0.008, 0.92, -0.34);
  rightStsSticker.rotation.y = Math.PI / 2;
  towerGroup.add(rightStsSticker);

  // Rear Panel (-Z)
  const rearPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(towerW, towerH, shellThickness)),
    chassisMat
  );
  rearPanel.position.set(0, 0.1 + towerH / 2, -towerD / 2 + shellThickness / 2);
  towerGroup.add(rearPanel);

  // Front Louvered Bezel (+Z) with 2 properly spinning Front Intake Fans!
  const frontBezelGroup = new THREE.Group();
  frontBezelGroup.position.set(0, 0.1 + towerH / 2, towerD / 2);
  towerGroup.add(frontBezelGroup);

  const frontPillarsGeo = track(new THREE.BoxGeometry(0.14, towerH, 0.09));
  const frontLeftPillar = new THREE.Mesh(frontPillarsGeo, chassisMat);
  frontLeftPillar.position.set(-towerW / 2 + 0.07, 0, -0.02);
  frontBezelGroup.add(frontLeftPillar);

  const frontRightPillar = new THREE.Mesh(frontPillarsGeo, chassisMat);
  frontRightPillar.position.set(towerW / 2 - 0.07, 0, -0.02);
  frontBezelGroup.add(frontRightPillar);

  const frontLedStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.032, towerH - 0.24, 0.04)),
    accentMat
  );
  frontLedStrip.position.set(-towerW / 2 + 0.025, 0, 0.025);
  frontBezelGroup.add(frontLedStrip);

  const slatGeo = track(new THREE.BoxGeometry(towerW - 0.28, 0.052, 0.065));
  for (let s = 0; s < 8; s++) {
    const slat = new THREE.Mesh(slatGeo, darkTrimMat);
    slat.position.set(0, -0.88 + s * 0.25, -0.01);
    slat.rotation.x = 0.25;
    frontBezelGroup.add(slat);
  }

  // Two spinning front intake cooling fans behind front louvers (spindle cleanly along Z!)
  for (const iy of [-0.32, 0.44]) {
    const intakeFan = createCoolingFanAssembly(
      0.32,
      9,
      darkTrimMat,
      fanBladeMat,
      accentMat,
      track
    );
    intakeFan.mount.position.set(0, iy, -0.14);
    frontBezelGroup.add(intakeFan.mount);
    gpuFans.push(intakeFan.rotor);
  }

  // INTERNAL PC COMPONENTS
  const moboMat = track(
    new THREE.MeshStandardMaterial({
      map: moboTex,
      roughness: 0.48,
      metalness: 0.35,
    })
  );
  const moboMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 1.72, 1.56)), moboMat);
  moboMesh.position.set(0.36, 1.58, -0.14);
  towerGroup.add(moboMesh);

  const cpuRamGroup = new THREE.Group();
  cpuRamGroup.position.set(0.18, 1.92, -0.12);
  towerGroup.add(cpuRamGroup);

  const cpuBlock = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.36, 0.36)), chassisMat);
  cpuBlock.position.set(0, 0, -0.14);
  cpuRamGroup.add(cpuBlock);

  const cpuRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.018, 10, 24)), accentMat);
  cpuRing.rotation.y = Math.PI / 2;
  cpuRing.position.set(-0.145, 0, -0.14);
  cpuRamGroup.add(cpuRing);

  const ramStickGeo = track(new THREE.BoxGeometry(0.12, 0.42, 0.04));
  const ramBarGeo = track(new THREE.BoxGeometry(0.025, 0.4, 0.042));
  for (let r = 0; r < 2; r++) {
    const rz = 0.18 + r * 0.095;
    const ram = new THREE.Mesh(ramStickGeo, darkTrimMat);
    ram.position.set(0.04, 0.02, rz);
    cpuRamGroup.add(ram);

    const ramGlow = new THREE.Mesh(ramBarGeo, accentMat);
    ramGlow.position.set(-0.022, 0.02, rz);
    cpuRamGroup.add(ramGlow);
  }

  // Flagship Graphics Card (GPU) with 2 properly spinning underside cooling fans
  const gpuGroup = new THREE.Group();
  gpuGroup.position.set(0.06, 1.24, -0.1);
  towerGroup.add(gpuGroup);

  const gpuShroud = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.2, 1.28)), chassisMat);
  gpuGroup.add(gpuShroud);

  const gpuLedBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.045, 1.12)), accentMat);
  gpuLedBar.position.set(-0.285, 0.045, 0);
  gpuGroup.add(gpuLedBar);

  // Twin underside GPU cooling fans: mount rotated PI/2 around X so rotor spins horizontally in XZ!
  for (const fz of [-0.32, 0.32]) {
    const gpuFan = createCoolingFanAssembly(
      0.21,
      7,
      darkTrimMat,
      fanBladeMat,
      accentMat,
      track
    );
    gpuFan.mount.rotation.x = Math.PI / 2;
    gpuFan.mount.position.set(-0.05, -0.115, fz);
    gpuGroup.add(gpuFan.mount);
    gpuFans.push(gpuFan.rotor);
  }

  // Rear exhaust cooling fan visible through tempered glass (spindle cleanly along Z!)
  const rearFan = createCoolingFanAssembly(
    0.26,
    9,
    darkTrimMat,
    fanBladeMat,
    accentMat,
    track
  );
  rearFan.mount.position.set(0.02, 1.98, -0.94);
  towerGroup.add(rearFan.mount);
  gpuFans.push(rearFan.rotor);

  // Tempered-Glass Left Side Panel (-X) WITH Skip The Shop + ADD Vinyl Stickers!
  const glassSideGroup = new THREE.Group();
  glassSideGroup.position.set(-towerW / 2 + 0.02, 0.1 + towerH / 2, 0);
  towerGroup.add(glassSideGroup);

  const glassPane = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.03, towerH - 0.14, towerD - 0.14)),
    glassMat
  );
  glassSideGroup.add(glassPane);

  // Skip The Shop L.L.C. & ADD Die-Cut Vinyl Stickers on the visible left side of the gaming tower!
  const leftStsSticker = createTowerStickerDecal(stsStickerTex, 0.64, 0.08, track);
  leftStsSticker.position.set(-0.022, -0.78, 0.44);
  leftStsSticker.rotation.y = -Math.PI / 2;
  glassSideGroup.add(leftStsSticker);

  const leftAddSticker = createTowerStickerDecal(addStickerTex, 0.64, -0.07, track);
  leftAddSticker.position.set(-0.022, -0.76, -0.36);
  leftAddSticker.rotation.y = -Math.PI / 2;
  glassSideGroup.add(leftAddSticker);

  const screwGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 12));
  screwGeo.rotateZ(Math.PI / 2);
  const screwCoords: [number, number][] = [
    [-1.06, -0.9],
    [-1.06, 0.9],
    [1.06, -0.9],
    [1.06, 0.9],
  ];
  for (const [sy, sz] of screwCoords) {
    const screw = new THREE.Mesh(screwGeo, trimMat);
    screw.position.set(-0.015, sy, sz);
    glassSideGroup.add(screw);
  }

  const towerHit = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 2.7, 2.35)), hitMat);
  towerHit.position.set(0, 1.35, 0);
  towerHit.userData.moduleId = 'quote_engine';
  towerGroup.add(towerHit);
  interactables.push(towerHit);

  satellites.push({
    id: 'quote_engine',
    group: towerGroup,
    basePosition: towerBase,
    explodeDir: { x: 0.45, y: 0.18, z: 0.12 },
    explodeDistance: 0.55,
    detailLayers: [
      {
        obj: glassSideGroup,
        basePos: glassSideGroup.position.clone(),
        explodeOffset: new THREE.Vector3(-0.78, 0.04, 0.12),
      },
      {
        obj: gpuGroup,
        basePos: gpuGroup.position.clone(),
        explodeOffset: new THREE.Vector3(-0.42, -0.04, 0.08),
      },
      {
        obj: cpuRamGroup,
        basePos: cpuRamGroup.position.clone(),
        explodeOffset: new THREE.Vector3(-0.28, 0.08, 0.05),
      },
      {
        obj: frontBezelGroup,
        basePos: frontBezelGroup.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0, 0.34),
      },
    ],
  });

  // =========================================================================
  // MODULE 3 (time_blocks): 3D MECHANICAL KEYBOARD & WIRELESS MOUSE
  // =========================================================================
  const inputBase: Vec3Tuple = { x: 0.15, y: DESK_Y + 0.022, z: 1.12 };
  const inputGroup = new THREE.Group();
  inputGroup.position.set(inputBase.x, inputBase.y, inputBase.z);
  root.add(inputGroup);

  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.5, 0, 0);
  inputGroup.add(kbGroup);

  addContactShadow(kbGroup, 2.65, 1.05, 0, 0.008, 0);

  const kbBody = new THREE.Group();
  kbBody.rotation.x = 0.095;
  kbBody.position.set(0, 0.075, 0);
  kbGroup.add(kbBody);

  const kbCaseGeo = track(new THREE.BoxGeometry(2.46, 0.11, 0.88));
  const kbCase = new THREE.Mesh(kbCaseGeo, chassisMat);
  kbCase.castShadow = !isSoftwareGl;
  kbBody.add(kbCase);

  const switchPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.32, 0.024, 0.75)),
    accentMat
  );
  switchPlate.position.set(0, 0.052, 0);
  kbBody.add(switchPlate);

  const keycapGroup = new THREE.Group();
  keycapGroup.position.set(0, 0.095, 0);
  kbBody.add(keycapGroup);

  const keycapGeo = track(new THREE.BoxGeometry(0.132, 0.062, 0.122));
  const keycapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.12,
    })
  );

  interface KeySpec {
    x: number;
    z: number;
    scaleX: number;
    accent: 'base' | 'cobalt' | 'cyan';
  }
  const keySpecs: KeySpec[] = [];
  const startX = -1.04;
  const stepX = 0.162;
  const startZ = -0.29;
  const stepZ = 0.145;

  for (let row = 0; row < 5; row++) {
    const z = startZ + row * stepZ;
    if (row === 4) {
      keySpecs.push({ x: startX, z, scaleX: 1.1, accent: 'base' });
      keySpecs.push({ x: startX + stepX * 1.15, z, scaleX: 1.1, accent: 'base' });
      keySpecs.push({ x: startX + stepX * 2.3, z, scaleX: 1.1, accent: 'base' });
      keySpecs.push({ x: -0.05, z, scaleX: 4.5, accent: 'cobalt' });
      keySpecs.push({ x: 0.5, z, scaleX: 1.0, accent: 'base' });
      keySpecs.push({ x: 0.67, z, scaleX: 1.0, accent: 'cyan' });
      keySpecs.push({ x: 0.84, z, scaleX: 1.0, accent: 'cyan' });
      keySpecs.push({ x: 1.01, z, scaleX: 1.0, accent: 'cyan' });
    } else {
      const cols = row === 0 ? 13 : 14;
      for (let col = 0; col < cols; col++) {
        const x = startX + col * stepX;
        let accent: 'base' | 'cobalt' | 'cyan' = 'base';
        if (row === 0 && col === 0) accent = 'cyan';
        if (row === 2 && col === cols - 1) accent = 'cobalt';
        if (row === 3 && (col === 0 || col === cols - 2)) accent = 'cobalt';
        keySpecs.push({ x, z, scaleX: 1, accent });
      }
    }
  }

  const keyInstanced = new THREE.InstancedMesh(keycapGeo, keycapMat, keySpecs.length);
  const dummy = new THREE.Object3D();
  const baseKeyColor = new THREE.Color(0x162033);
  const cobaltKeyColor = new THREE.Color(0x2563eb);
  const cyanKeyColor = new THREE.Color(0x38bdf8);

  keySpecs.forEach((k, idx) => {
    dummy.position.set(k.x, 0, k.z);
    dummy.scale.set(k.scaleX, 1, 1);
    dummy.updateMatrix();
    keyInstanced.setMatrixAt(idx, dummy.matrix);
    keyInstanced.setColorAt(
      idx,
      k.accent === 'cyan' ? cyanKeyColor : k.accent === 'cobalt' ? cobaltKeyColor : baseKeyColor
    );
  });
  keyInstanced.instanceMatrix.needsUpdate = true;
  if (keyInstanced.instanceColor) keyInstanced.instanceColor.needsUpdate = true;
  keyInstanced.computeBoundingSphere();
  keycapGroup.add(keyInstanced);

  const knobMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.075, 0.08, 0.095, 20)),
    trimMat
  );
  knobMesh.position.set(1.06, 0.095, -0.29);
  kbBody.add(knobMesh);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(1.22, 0, 0.02);
  inputGroup.add(mouseGroup);

  addContactShadow(mouseGroup, 0.62, 0.88, 0, 0.008, 0);

  const mouseBasePlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.36, 0.04, 0.62)),
    darkTrimMat
  );
  mouseBasePlate.position.set(0, 0.025, 0);
  mouseGroup.add(mouseBasePlate);

  const mouseShellGroup = new THREE.Group();
  mouseShellGroup.position.set(0, 0.055, 0);
  mouseGroup.add(mouseShellGroup);

  const mouseDomeGeo = track(
    new THREE.SphereGeometry(0.22, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55)
  );
  mouseDomeGeo.scale(0.92, 0.68, 1.52);
  const mouseShell = new THREE.Mesh(mouseDomeGeo, chassisMat);
  mouseShell.castShadow = !isSoftwareGl;
  mouseShellGroup.add(mouseShell);

  const scrollWheel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.032, 0.048, 16)),
    accentMat
  );
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.115, -0.14);
  mouseShellGroup.add(scrollWheel);

  const inputHit = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.65, 1.25)), hitMat);
  inputHit.position.set(0.05, 0.22, 0);
  inputHit.userData.moduleId = 'time_blocks';
  inputGroup.add(inputHit);
  interactables.push(inputHit);

  satellites.push({
    id: 'time_blocks',
    group: inputGroup,
    basePosition: inputBase,
    explodeDir: { x: 0, y: 0.16, z: 0.45 },
    explodeDistance: 0.45,
    detailLayers: [
      {
        obj: keycapGroup,
        basePos: keycapGroup.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0.38, 0),
      },
      {
        obj: mouseShellGroup,
        basePos: mouseShellGroup.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0.26, 0),
      },
    ],
  });

  // =========================================================================
  // MODULE 4 (launch_kit): ANGLED SIDE STUDIO TABLET & 3D BUSINESS CARD DOCK
  // =========================================================================
  const tabletBase: Vec3Tuple = { x: -2.88, y: DESK_Y, z: 0.25 };
  const tabletGroup = new THREE.Group();
  tabletGroup.position.set(tabletBase.x, tabletBase.y, tabletBase.z);
  tabletGroup.rotation.y = 0.36;
  root.add(tabletGroup);

  addContactShadow(tabletGroup, 1.85, 1.45, 0.05, 0.015, 0.08);

  const easelBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 0.055, 0.85)), chassisMat);
  easelBase.position.set(-0.08, 0.028, 0);
  tabletGroup.add(easelBase);

  const easelArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.85, 0.07)), chassisMat);
  easelArm.position.set(-0.08, 0.44, -0.2);
  easelArm.rotation.x = 0.28;
  tabletGroup.add(easelArm);

  const tabletPivot = new THREE.Group();
  tabletPivot.position.set(-0.08, 0.92, 0.05);
  tabletPivot.rotation.x = -0.32;
  tabletGroup.add(tabletPivot);

  const tabletFrameShape = createRoundedRectShape(1.38, 1.82, 0.08);
  const tabletFrameGeo = track(
    new THREE.ExtrudeGeometry(tabletFrameShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    })
  );
  tabletFrameGeo.center();
  const tabletChassis = new THREE.Mesh(tabletFrameGeo, chassisMat);
  tabletChassis.castShadow = !isSoftwareGl;
  tabletPivot.add(tabletChassis);

  const tabletScreenLayer = new THREE.Group();
  tabletScreenLayer.position.set(0, 0, 0.042);
  tabletPivot.add(tabletScreenLayer);

  const tabletBezel = new THREE.Mesh(track(new THREE.BoxGeometry(1.32, 1.76, 0.015)), darkTrimMat);
  tabletScreenLayer.add(tabletBezel);

  const tabletScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: tabletTex,
      emissiveMap: tabletTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.78,
      roughness: 0.48,
      metalness: 0.02,
    })
  );
  const tabletScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.22, 1.64)),
    tabletScreenMat
  );
  tabletScreen.position.set(0, 0, 0.011);
  tabletScreenLayer.add(tabletScreen);

  const stylusGroup = new THREE.Group();
  stylusGroup.position.set(0.75, 0.05, 0.02);
  tabletPivot.add(stylusGroup);

  const stylusBody = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.024, 1.12, 12)),
    trimMat
  );
  stylusGroup.add(stylusBody);

  const stylusTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.024, 0.08, 12)), accentMat);
  stylusTip.rotation.x = Math.PI;
  stylusTip.position.y = -0.6;
  stylusGroup.add(stylusTip);

  const cardDockGroup = new THREE.Group();
  cardDockGroup.position.set(0.68, 0.02, 0.56);
  cardDockGroup.rotation.y = -0.22;
  tabletGroup.add(cardDockGroup);

  const cardHolder = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.08, 0.24)), chassisMat);
  cardHolder.position.y = 0.04;
  cardDockGroup.add(cardHolder);

  const bizCardMat = track(
    new THREE.MeshStandardMaterial({
      map: cardTex,
      roughness: 0.25,
      metalness: 0.18,
    })
  );
  const bizCardMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.36, 0.014)), bizCardMat);
  bizCardMesh.position.set(0, 0.22, -0.02);
  bizCardMesh.rotation.x = -0.22;
  cardDockGroup.add(bizCardMesh);

  const tabletHit = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 2.0, 1.4)), hitMat);
  tabletHit.position.set(0.08, 0.95, 0.15);
  tabletHit.userData.moduleId = 'launch_kit';
  tabletGroup.add(tabletHit);
  interactables.push(tabletHit);

  satellites.push({
    id: 'launch_kit',
    group: tabletGroup,
    basePosition: tabletBase,
    explodeDir: { x: -0.42, y: 0.22, z: 0.16 },
    explodeDistance: 0.52,
    detailLayers: [
      {
        obj: tabletScreenLayer,
        basePos: tabletScreenLayer.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0, 0.34),
      },
      {
        obj: stylusGroup,
        basePos: stylusGroup.position.clone(),
        explodeOffset: new THREE.Vector3(0.32, 0.12, 0.12),
      },
      {
        obj: bizCardMesh,
        basePos: bizCardMesh.position.clone(),
        explodeOffset: new THREE.Vector3(0, 0.28, 0.1),
      },
    ],
  });

  // =========================================================================
  // FINISH SWITCHER & HIGHLIGHT HELPER
  // =========================================================================
  const applyFinish = (finishId: MaterialFinishId, targetScene: THREE.Scene) => {
    const f = MATERIAL_FINISHES[finishId];
    chassisMat.color.setHex(f.chassisHex);
    chassisMat.metalness = f.chassisMetalness;
    chassisMat.roughness = f.chassisRoughness;

    trimMat.color.setHex(f.trimHex);
    trimMat.metalness = f.trimMetalness;
    trimMat.roughness = f.trimRoughness;

    accentMat.color.setHex(f.accentHex);
    accentMat.emissive.setHex(f.emissiveHex);

    glassMat.color.setHex(f.glassHex);

    if (targetScene.background instanceof THREE.Color) {
      targetScene.background.setHex(f.backgroundHex);
    }
    if (targetScene.fog instanceof THREE.FogExp2) {
      targetScene.fog.color.setHex(f.backgroundHex);
    }
  };

  const setHighlight = (activeId: SceneModuleId) => {
    for (const sat of satellites) {
      sat.group.userData.targetScale = activeId === sat.id ? 1.03 : 1.0;
    }
  };

  const dispose = () => {
    for (const item of disposables) {
      item.dispose();
    }
    scene.remove(root);
  };

  return {
    root,
    screenMesh,
    satellites,
    interactables,
    gpuFans,
    applyFinish,
    setHighlight,
    dispose,
  };
}

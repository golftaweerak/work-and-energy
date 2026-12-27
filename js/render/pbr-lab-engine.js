/**
 * Work & Energy 3D Lab Apparatus Engine
 * Consumes shared offline engine: ../../share/realworld/physics-lab-core.js?v=10
 *   - True 1:1 Retina DPR compositing (zero blur/aliasing)
 *   - ACESFilmicToneMapping + PCFSoftShadowMap on Matte Dark Slate Bench
 *   - Zero chunky 3D cylinder/cone arrows: projects TikZ Stealth vectors via projectVec3D
 *   - 4 lazy-initialized 3D apparatus scenes:
 *       1. Angled Pull Block / Variable Force Rail
 *       2. Spring Launcher on Hinged Rough Incline
 *       3. Twin Stainless-Steel Loop-the-Loop Roller Coaster with Detachment Trajectory
 *       4. Motor Winch Hoist (Vertical 90° or Incline 30°)
 */

import * as THREE from '../../share/vendor/three.module.min.js';
import { clamp } from '../../share/realworld/diorama-core.js?v=10';
import {
  getPhysicsRenderer,
  getPhysicsStudioEnvMap,
  compositeRetinaWebGL,
  createLabStudioLights,
  createLabBenchSurface,
  setBenchTheme,
  makeHighResRulerTexture,
  makeWoodTexture,
  makeCarbonWeaveTexture,
  createDynamicHelicalCoil,
  createBrassMassStack,
  positionOrbitCamera,
  projectPoint,
  disposePhysicsLabCore
} from '../../share/realworld/physics-lab-core.js?v=10';

import { RAMP_START_RATIO, RAMP_FLAT_RATIO, EXIT_END_RATIO } from '../core/physics-coaster.js?v=3';
const DEG2RAD = Math.PI / 180;

function projectVec3D(camera, rect, origin3, dir3, worldLen, extra = {}) {
  if (!Number.isFinite(worldLen) || worldLen < 0.06) return null;
  const dLen = Math.hypot(dir3[0], dir3[1], dir3[2]);
  if (dLen < 1e-5) return null;
  const ux = dir3[0] / dLen;
  const uy = dir3[1] / dLen;
  const uz = dir3[2] / dLen;
  const p0 = projectPoint(camera, rect, origin3[0], origin3[1], origin3[2]);
  const p1 = projectPoint(camera, rect, origin3[0] + ux * worldLen, origin3[1] + uy * worldLen, origin3[2] + uz * worldLen);
  if (!p0 || !p1) return null;
  if (Math.hypot(p1.sx - p0.sx, p1.sy - p0.sy) < 5) return null;
  return { sx0: p0.sx, sy0: p0.sy, sx1: p1.sx, sy1: p1.sy, ...extra };
}

const scenes = {
  work: null,
  springIncline: null,
  coaster: null,
  powerWinch: null
};

// =========================================================================
// SCENE 1: ANGLED PULL BLOCK & VARIABLE FORCE RAIL
// =========================================================================
function getWorkScene(renderer) {
  if (scenes.work) return scenes.work;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.2 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 9, y: -0.78 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const alumMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.90, roughness: 0.20 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.30 });
  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(renderer), metalness: 0.08, roughness: 0.62 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.16 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.14 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0x7c2d12, emissiveIntensity: 0.15, roughness: 0.48, metalness: 0.22 });

  const rail = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 1.4), alumMat);
  rail.position.set(0, -0.11, 0);
  rail.receiveShadow = true;
  rail.castShadow = true;
  const ruler = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 0.20), new THREE.MeshBasicMaterial({ map: makeHighResRulerTexture(renderer) }));
  ruler.position.set(0, -0.11, 0.71);
  scene.add(rail, ruler);

  [-2.8, 0, 2.8].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 1.05), darkSteel);
    leg.position.set(lx, -0.49, 0);
    leg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.38), darkSteel);
    foot.position.set(lx, -0.75, 0);
    foot.receiveShadow = true;
    scene.add(leg, foot);
  });

  // Block + brass stack
  const blockGroup = new THREE.Group();
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.52, 0.76), woodMat);
  block.position.y = 0.26;
  block.castShadow = true;
  block.receiveShadow = true;
  const massStack = createBrassMassStack(brassMat);
  massStack.position.set(0, 0.52, 0);
  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 12, 20), brassMat);
  hookRing.position.set(0.50, 0.30, 0);
  blockGroup.add(block, massStack, hookRing);
  scene.add(blockGroup);

  // Angled cable + pull ring (Mode 1A)
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 10), ropeMat);
  cable.rotation.z = -Math.PI / 2;
  const pullRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 12, 20), brassMat);
  scene.add(cable, pullRing);

  // Wall stop & helical spring (Mode 1B spring profile)
  const wallStop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 1.32), darkSteel);
  wallStop.position.set(-3.36, 0.42, 0);
  wallStop.castShadow = true;
  const coil = createDynamicHelicalCoil({ coils: 7, radius: 0.14, wireRadius: 0.024, length: 1.2, material: springMat });
  coil.mesh.position.set(-3.24, 0.28, 0);
  scene.add(wallStop, coil.mesh);

  scenes.work = { scene, camera, bench, blockGroup, massStack, cable, pullRing, wallStop, coil };
  return scenes.work;
}

export function renderWorkLab3D(ctx, rect, simData, state, cam, isDark = true, isVarMode = false) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getWorkScene(renderer);
  setBenchTheme(s.bench, isDark);

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = {};

  if (isVarMode) {
    const L = Math.max(2, simData.L || 8);
    const frac = clamp((simData.x || 0) / L, 0, 1);
    const bx = -2.2 + frac * 4.6;
    s.blockGroup.position.set(bx, 0, 0);
    s.massStack.scale.setScalar(clamp(0.6 + (simData.massKg || 5) * 0.07, 0.55, 1.5));
    s.cable.visible = false;
    s.pullRing.visible = false;
    const isSpring = simData.profile === 'spring';
    s.wallStop.visible = isSpring;
    s.coil.mesh.visible = isSpring;
    if (isSpring) {
      const len = clamp((bx - 0.46) - (-3.24), 0.22, 5.2);
      s.coil.updateLength(len);
    }

    positionOrbitCamera(s.camera, [0, 0.42, 0], cam, 6.6, rect, 1.72);
    compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);

    const vLen = clamp((simData.vMs || 0) * 0.22, 0, 1.55);
    if (layers.showVelocityVec !== false && vLen > 0.08) {
      const vVec = projectVec3D(s.camera, rect, [bx + 0.15, 0.92, 0.36], [1, 0, 0], vLen, { kind: 'v', originDot: true });
      if (vVec) { vectors.push(vVec); anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 }; }
    }
    const fVal = simData.fNow || 0;
    const fLen = clamp(Math.abs(fVal) / 48, 0, 1.65);
    if (layers.showForceVec !== false && fLen > 0.08) {
      const fDir = fVal >= 0 ? [1, 0, 0] : [-1, 0, 0];
      const fVec = projectVec3D(s.camera, rect, [bx + (fVal >= 0 ? 0.48 : -0.48), 0.34, 0.32], fDir, fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
      if (fVec) { vectors.push(fVec); anchors.forceTip = { sx: fVec.sx1, sy: fVec.sy1 }; }
    }
    if (state.showFBD) {
      const cm = [bx, 0.30, 0.42];
      const nVec = projectVec3D(s.camera, rect, cm, [0, 1, 0], 0.72, { kind: 'n', originDot: true, lineWidth: 2.0 });
      const mgVec = projectVec3D(s.camera, rect, cm, [0, -1, 0], 0.72, { kind: 'mg', lineWidth: 2.0 });
      if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 12, sy: nVec.sy1, kind: 'n' }); }
      if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 14, sy: mgVec.sy1, kind: 'mg' }); }
    }
    anchors.block = projectPoint(s.camera, rect, bx, -0.52, 0.56);
    return { rendered: true, vectors, fbdLabels, anchors };
  }

  // Mode 1A: Constant Angled Force
  const sol = simData.solution;
  const xNorm = clamp(simData.xM / Math.max(1, sol.targetDist), 0, 1);
  const bx = -1.75 + xNorm * 3.5;
  const by = sol.isLifted ? clamp(simData.yM * 0.32, 0, 1.35) : 0;
  s.blockGroup.position.set(bx, by, 0);
  s.massStack.scale.setScalar(clamp(0.55 + sol.massKg * 0.08, 0.55, 1.55));
  s.wallStop.visible = false;
  s.coil.mesh.visible = false;

  const th = sol.pullAngleDeg * DEG2RAD;
  const ropeLen = clamp(0.8 + sol.pullForceN * 0.012, 0.9, 1.85);
  const hx = bx + 0.50;
  const hy = by + 0.30;
  const tx = hx + Math.cos(th) * ropeLen;
  const ty = hy + Math.sin(th) * ropeLen;
  s.cable.visible = sol.pullForceN > 0.5;
  s.pullRing.visible = sol.pullForceN > 0.5;
  s.cable.scale.set(1, ropeLen, 1);
  s.cable.position.set((hx + tx) * 0.5, (hy + ty) * 0.5, 0);
  s.cable.rotation.set(0, 0, th - Math.PI * 0.5);
  s.pullRing.position.set(tx, ty, 0);

  positionOrbitCamera(s.camera, [-0.15, 0.42, 0], cam, 7.2, rect, 1.72);
  compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);

  // Pull force vector F along rope
  const fLen = clamp(sol.pullForceN / 44, 0.35, 1.75);
  if (layers.showForceVec !== false && sol.pullForceN > 0.5) {
    const fVec = projectVec3D(s.camera, rect, [hx, hy, 0.14], [Math.cos(th), Math.sin(th), 0], fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
    if (fVec) { vectors.push(fVec); anchors.forceTip = { sx: fVec.sx1, sy: fVec.sy1 }; }
  }

  // Velocity vector raised clear above brass stack & pull rope
  const vLen = clamp(simData.vMs * 0.24, 0, 1.55);
  if (layers.showVelocityVec !== false && vLen > 0.08) {
    const vxOff = state.showFBD ? bx + 0.30 : bx;
    const vVec = projectVec3D(s.camera, rect, [vxOff, by + 1.18, 0.34], [simData.vx, simData.vy, 0], vLen, { kind: 'v', originDot: true });
    if (vVec) { vectors.push(vVec); anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 }; }
  }

  if (state.showFBD) {
    const cm = [bx, by + 0.30, 0.40];
    const mgLen = clamp(0.55 + sol.massKg * 0.04, 0.62, 0.95);
    const nLen = sol.mg > 1e-6 ? clamp(1.05 * (sol.N / sol.mg), 0.38, 1.18) : 0;
    const mgVec = projectVec3D(s.camera, rect, cm, [0, -1, 0], mgLen, { kind: 'mg', lineWidth: 2.0 });
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 14, sy: mgVec.sy1, kind: 'mg' }); }
    if (nLen > 0.06) {
      const nVec = projectVec3D(s.camera, rect, [bx, by + 0.36, 0.40], [0, 1, 0], nLen, { kind: 'n', originDot: true, lineWidth: 2.0 });
      if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 12, sy: nVec.sy1 - 10, kind: 'n' }); }
    }
    if (sol.fk > 0.5) {
      const fkLen = clamp(sol.fk / 36, 0.28, 1.05);
      const fkVec = projectVec3D(s.camera, rect, [bx - 0.46, by + 0.08, 0.42], [-1, 0, 0], fkLen, { kind: 'f', originDot: true, lineWidth: 2.0 });
      if (fkVec) { vectors.push(fkVec); fbdLabels.push({ text: 'fk', sx: fkVec.sx1 - 12, sy: fkVec.sy1 - 10, kind: 'f' }); }
    }
  }
  anchors.block = projectPoint(s.camera, rect, bx, -0.52, 0.56);
  anchors.pullRing = projectPoint(s.camera, rect, tx, ty + 0.14, 0);
  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 2: SPRING LAUNCHER ON HINGED ROUGH INCLINE
// =========================================================================
function getSpringInclineScene(renderer) {
  if (scenes.springIncline) return scenes.springIncline;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.5 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 10, y: -1.15 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const alumMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.88, roughness: 0.22 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.30 });
  const carbonMat = new THREE.MeshStandardMaterial({ map: makeCarbonWeaveTexture(renderer), metalness: 0.35, roughness: 0.38 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.14 });
  const gliderMat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, metalness: 0.55, roughness: 0.24 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.15 });
  const heatMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.0 });

  // Pivoted ramp group anchored at (-2.4, -1.0, 0)
  const rampPivot = new THREE.Group();
  rampPivot.position.set(-2.4, -1.0, 0);
  const rampLen = 6.2;
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.20, 1.38), alumMat);
  rampMesh.position.set(rampLen * 0.5, -0.10, 0);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;

  const surfaceStrip = new THREE.Mesh(new THREE.BoxGeometry(rampLen - 0.1, 0.03, 1.24), carbonMat);
  surfaceStrip.position.set(rampLen * 0.5, 0.015, 0);
  surfaceStrip.receiveShadow = true;

  const heatStrip = new THREE.Mesh(new THREE.PlaneGeometry(rampLen - 0.6, 0.22), heatMat);
  heatStrip.rotation.x = -Math.PI / 2;
  heatStrip.position.set(rampLen * 0.5, 0.035, 0);

  const stopBlock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 1.36), darkSteel);
  stopBlock.position.set(0.09, 0.33, 0);
  stopBlock.castShadow = true;

  const coil = createDynamicHelicalCoil({ coils: 7, radius: 0.14, wireRadius: 0.025, length: 0.85, material: springMat });
  coil.mesh.position.set(0.18, 0.26, 0);

  const glider = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.72), gliderMat);
  body.position.y = 0.20;
  body.castShadow = true;
  const massStack = createBrassMassStack(brassMat);
  massStack.position.set(0, 0.38, 0);
  glider.add(body, massStack);

  rampPivot.add(rampMesh, surfaceStrip, heatStrip, stopBlock, coil.mesh, glider);
  scene.add(rampPivot);

  // Support prop pillar
  const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.0, 16), darkSteel);
  prop.castShadow = true;
  scene.add(prop);

  scenes.springIncline = { scene, camera, bench, rampPivot, rampLen, coil, glider, massStack, prop, heatMat };
  return scenes.springIncline;
}

export function renderSpringIncline3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getSpringInclineScene(renderer);
  setBenchTheme(s.bench, isDark);

  const sol = simData.solution;
  const alpha = sol.alphaRad;
  s.rampPivot.rotation.z = alpha;

  // Adjust vertical support prop under ramp end xLocal = 4.9
  const pxLocal = 4.9;
  const propTopY = -1.0 + Math.sin(alpha) * pxLocal - 0.12;
  const propH = Math.max(0.18, propTopY - (-1.15));
  s.prop.scale.set(1, propH / 2.0, 1);
  s.prop.position.set(-2.4 + Math.cos(alpha) * pxLocal, -1.15 + propH * 0.5, 0);

  // Map physical coordinate s ∈ [0, max(sMax, x0*1.4)] onto ramp local X
  const sMaxPlot = Math.max(sol.springX0 * 2.2, sol.sMax * 1.12, 3.0);
  const scaleS = 4.65 / sMaxPlot;
  const xBase = 0.24;
  const springVisual = clamp(0.45 + (sol.springX0 - simData.springCompressionM) * scaleS * 1.15 + (simData.sM >= sol.springX0 ? 0.52 : 0), 0.28, 1.35);
  const restSpringLen = clamp(0.45 + sol.springX0 * scaleS * 1.15 + 0.52, 0.90, 1.35);
  const blockX = simData.sM < sol.springX0
    ? xBase + springVisual + 0.34
    : xBase + restSpringLen + 0.34 + (simData.sM - sol.springX0) * scaleS;
  const clampedBlockX = clamp(blockX, 0.65, s.rampLen - 0.45);
  s.glider.position.set(clampedBlockX, 0.02, 0);
  s.massStack.scale.setScalar(clamp(0.55 + sol.massKg * 0.14, 0.55, 1.5));

  const coilLen = Math.min(restSpringLen, Math.max(0.24, clampedBlockX - 0.34 - 0.18));
  s.coil.updateLength(coilLen);
  s.heatMat.opacity = clamp((simData.eThermalNow / Math.max(1, sol.e0)) * 0.55, 0, 0.55);

  positionOrbitCamera(s.camera, [0.4, 0.1, 0], cam, 7.2, rect, 1.72);
  compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);

  // World position of glider center
  const localToWorld = (lx, ly, lz = 0) => [
    -2.4 + lx * Math.cos(alpha) - ly * Math.sin(alpha),
    -1.0 + lx * Math.sin(alpha) + ly * Math.cos(alpha),
    lz
  ];
  const cmW = localToWorld(clampedBlockX, 0.26, 0.42);
  const tDir = [Math.cos(alpha), Math.sin(alpha), 0];
  const nDir = [-Math.sin(alpha), Math.cos(alpha), 0];

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = { block: projectPoint(s.camera, rect, ...localToWorld(clampedBlockX, -0.35, 0.5)) };

  if (layers.showVelocityVec !== false && Math.abs(simData.vMs) > 0.08) {
    const dir = simData.vMs >= 0 ? tDir : [-tDir[0], -tDir[1], 0];
    const vLen = clamp(Math.abs(simData.vMs) * 0.26, 0.28, 1.55);
    const vOrg = localToWorld(clampedBlockX, 0.88, 0.34);
    const vVec = projectVec3D(s.camera, rect, vOrg, dir, vLen, { kind: 'v', originDot: true });
    if (vVec) { vectors.push(vVec); anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 }; }
  }

  if (state.showFBD) {
    const fScale = 0.82 / Math.max(1, sol.mg);
    const nVec = projectVec3D(s.camera, rect, cmW, nDir, clamp(sol.N * fScale, 0.42, 0.88), { kind: 'n', originDot: true, lineWidth: 2.0 });
    const mgVec = projectVec3D(s.camera, rect, cmW, [0, -1, 0], clamp(sol.mg * fScale, 0.52, 0.96), { kind: 'mg', lineWidth: 2.0 });
    if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 12, sy: nVec.sy1, kind: 'n' }); }
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 14, sy: mgVec.sy1, kind: 'mg' }); }
    if (simData.forces.Fs > 0.5) {
      const fsLen = clamp(simData.forces.Fs / Math.max(40, sol.springK * sol.springX0) * 1.15, 0.28, 1.25);
      const fsVec = projectVec3D(s.camera, rect, localToWorld(clampedBlockX - 0.34, 0.26, 0.38), tDir, fsLen, { kind: 'f', originDot: true, lineWidth: 2.2 });
      if (fsVec) { vectors.push(fsVec); fbdLabels.push({ text: 'Fs', sx: fsVec.sx1 + 12, sy: fsVec.sy1 - 10, kind: 'f' }); }
    }
    if (simData.forces.fk > 0.4) {
      const fkDir = simData.forces.fkDir >= 0 ? tDir : [-tDir[0], -tDir[1], 0];
      const fkLen = clamp(simData.forces.fk / Math.max(5, sol.mg) * 1.15, 0.28, 0.92);
      const fkVec = projectVec3D(s.camera, rect, localToWorld(clampedBlockX, 0.08, 0.44), fkDir, fkLen, { kind: 'f', originDot: true, lineWidth: 2.0 });
      if (fkVec) { vectors.push(fkVec); fbdLabels.push({ text: 'fk', sx: fkVec.sx1 + 10 * fkDir[0], sy: fkVec.sy1 + 12, kind: 'f' }); }
    }
  }

  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 3: ROLLER COASTER & STAINLESS-STEEL LOOP-THE-LOOP (2.5R)
// =========================================================================
function getCoasterScene(renderer) {
  if (scenes.coaster) return scenes.coaster;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 6.5 });
  const bench = createLabBenchSurface(renderer, { width: 18, depth: 11, y: -1.65 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 70);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd8e1ed, metalness: 0.94, roughness: 0.16 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.30 });
  const cartMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.42, roughness: 0.24 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.90, roughness: 0.20 });

  const trackGroup = new THREE.Group();
  scene.add(trackGroup);

  const cart = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.36), cartMat);
  body.position.y = 0.17;
  body.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.30), goldMat);
  canopy.position.set(-0.04, 0.35, 0);
  cart.add(body, canopy);
  scene.add(cart);

  // Dashed projectile detachment arc line
  const projLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const projLine = new THREE.Line(projLineGeo, new THREE.LineDashedMaterial({ color: 0xf87171, dashSize: 0.18, gapSize: 0.12 }));
  projLine.visible = false;
  scene.add(projLine);

  // Reference height marker at y = 2.5R
  const critLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.5, 0, -0.45), new THREE.Vector3(0.4, 0, -0.45)]);
  const critLine = new THREE.Line(critLineGeo, new THREE.LineDashedMaterial({ color: 0x34d399, dashSize: 0.20, gapSize: 0.14 }));
  scene.add(critLine);

  scenes.coaster = {
    scene, camera, bench, trackGroup, steelMat, darkSteel, cart, projLine, critLine,
    cachedKey: ''
  };
  return scenes.coaster;
}

function rebuildCoasterGeometry(s, sol) {
  const key = `${sol.R.toFixed(2)}:${sol.hRatio.toFixed(2)}`;
  if (s.cachedKey === key) return;
  s.cachedKey = key;

  while (s.trackGroup.children.length > 0) {
    const child = s.trackGroup.children.pop();
    child.geometry?.dispose?.();
  }

  const sc = 0.56; // world units per meter
  const yFloor = -1.60;
  const pts3 = [];
  const R = sol.R;
  const h0 = sol.h0;
  const xStart = RAMP_START_RATIO * R;
  const xFlat = RAMP_FLAT_RATIO * R;
  const Lramp = xFlat - xStart;

  // C1 cosine descent strictly outside loop circle at z = -0.22
  for (let i = 0; i <= 36; i += 1) {
    const u = i / 36;
    const x = xStart + Lramp * u;
    const y = h0 * 0.5 * (1 + Math.cos(Math.PI * u));
    pts3.push(new THREE.Vector3(x * sc, yFloor + y * sc, -0.22));
  }
  // Horizontal lead-in at y = 0 to loop entry (0, 0)
  for (let i = 1; i <= 10; i += 1) {
    const x = xFlat + (0 - xFlat) * (i / 10);
    pts3.push(new THREE.Vector3(x * sc, yFloor, -0.22));
  }
  // Helical circular loop z: -0.22 -> +0.22 (entry/exit never intersect!)
  for (let i = 1; i <= 56; i += 1) {
    const th = (i / 56) * Math.PI * 2;
    const x = R * Math.sin(th);
    const y = R * (1 - Math.cos(th));
    const z = -0.22 + (i / 56) * 0.44;
    pts3.push(new THREE.Vector3(x * sc, yFloor + y * sc, z));
  }
  // Exit straightaway at z = +0.22
  for (let i = 1; i <= 12; i += 1) {
    const x = (i / 12) * EXIT_END_RATIO * R;
    pts3.push(new THREE.Vector3(x * sc, yFloor, 0.22));
  }

  const curve = new THREE.CatmullRomCurve3(pts3);
  const railGeoL = new THREE.TubeGeometry(curve, 140, 0.042, 10, false);
  const railL = new THREE.Mesh(railGeoL, s.steelMat);
  railL.position.z = -0.14;
  railL.castShadow = true;

  const railR = railL.clone();
  railR.position.z = 0.14;
  s.trackGroup.add(railL, railR);

  // Support stanchions placed clear behind the loop/ramp
  const stanchions = [
    [xStart, h0],
    [(xStart + xFlat) * 0.5, h0 * 0.5],
    [xFlat, 0.06],
    [0, 2 * R]
  ];
  stanchions.forEach(([px, py]) => {
    const h = Math.max(0.25, py * sc);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, h, 10), s.darkSteel);
    post.position.set(px * sc, yFloor + h * 0.5, -0.36);
    post.castShadow = true;
    s.trackGroup.add(post);
  });

  // Update 2.5R critical dashed line
  const yCrit = yFloor + 2.5 * R * sc;
  const pos = s.critLine.geometry.attributes.position;
  pos.setXYZ(0, xStart * sc - 0.25, yCrit, -0.30);
  pos.setXYZ(1, R * sc * 0.45, yCrit, -0.30);
  pos.needsUpdate = true;
  s.critLine.computeLineDistances();

  // Detachment projectile preview line
  if (sol.detached && sol.detachInfo) {
    const d = sol.detachInfo;
    const pPts = [];
    for (let i = 0; i <= 24; i += 1) {
      const tau = (i / 24) * d.tFall;
      const x = d.x + d.vx * tau;
      const y = Math.max(0, d.y + d.vy * tau - 0.5 * 9.81 * tau * tau);
      pPts.push(new THREE.Vector3(x * sc, yFloor + y * sc, 0));
    }
    s.projLine.geometry.setFromPoints(pPts);
    s.projLine.computeLineDistances();
    s.projLine.visible = true;
  } else {
    s.projLine.visible = false;
  }
}

export function renderCoasterLab3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getCoasterScene(renderer);
  setBenchTheme(s.bench, isDark);
  const sol = simData.solution;
  rebuildCoasterGeometry(s, sol);

  const sc = 0.56;
  const yFloor = -1.60;
  const zCart = simData.seg === 'loop'
    ? (-0.22 + (simData.theta / (Math.PI * 2)) * 0.44)
    : (simData.seg === 'exit' ? 0.22 : (simData.seg === 'projectile' ? 0.0 : -0.22));

  const cx = simData.x * sc;
  const cy = yFloor + simData.y * sc;
  s.cart.position.set(cx, cy, zCart);
  const rotZ = Math.atan2(simData.ty, simData.tx);
  s.cart.rotation.set(0, 0, rotZ);

  positionOrbitCamera(s.camera, [-0.55, yFloor + sol.R * sc * 1.15, 0], cam, 8.4, rect, 1.68);
  compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = {};

  const origin = [cx, cy + 0.12, zCart + 0.25];
  if (layers.showVelocityVec !== false && simData.vMs > 0.2) {
    const vLen = clamp(simData.vMs * 0.11, 0.35, 1.45);
    const vVec = projectVec3D(s.camera, rect, origin, [simData.tx, simData.ty, 0], vLen, { kind: 'v', originDot: true });
    if (vVec) { vectors.push(vVec); anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 }; }
  }

  if (state.showFBD) {
    const fScale = 0.68 / Math.max(1, sol.mg);
    const mgLen = clamp(sol.mg * fScale, 0.52, 0.85);
    // Offset N slightly left when pointing straight down at loop top so N and mg never overlap!
    const atTop = simData.seg === 'loop' && Math.abs(simData.theta - Math.PI) < 0.35;
    const mgOrig = atTop ? [origin[0] + 0.10, origin[1], origin[2]] : origin;
    const nOrig = atTop ? [origin[0] - 0.10, origin[1], origin[2]] : origin;

    const mgVec = projectVec3D(s.camera, rect, mgOrig, [0, -1, 0], mgLen, { kind: 'mg', originDot: true, lineWidth: 2.1 });
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 14, sy: mgVec.sy1, kind: 'mg' }); }

    if (simData.N > 0.25) {
      const nLen = clamp(simData.N * fScale, 0.26, 1.25);
      const nVec = projectVec3D(s.camera, rect, nOrig, [simData.nx, simData.ny, 0], nLen, { kind: 'n', originDot: true, lineWidth: 2.1 });
      if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 14, sy: nVec.sy1, kind: 'n' }); }
    }
  }

  anchors.cart = projectPoint(s.camera, rect, cx, cy - 0.26, zCart + 0.3);
  return { rendered: true, vectors, fbdLabels, anchors };
}

// =========================================================================
// SCENE 4: MOTOR WINCH HOIST (VERTICAL 90° OR INCLINE 30°)
// =========================================================================
function getPowerWinchScene(renderer) {
  if (scenes.powerWinch) return scenes.powerWinch;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 5.5 });
  const bench = createLabBenchSurface(renderer, { width: 15, depth: 9, y: -1.45 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
  const alumMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.88, roughness: 0.20 });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x9a3412, emissiveIntensity: 0.0, metalness: 0.56, roughness: 0.28 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.16 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.25 });

  // Vertical hoist gantry
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.1, 0.22), steelMat);
  postL.position.set(-0.95, 0.60, 0); postL.castShadow = true;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.20, 0.30), steelMat);
  beam.position.set(0.25, 2.65, 0); beam.castShadow = true;
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.5), alumMat);
  basePlate.position.set(0.3, -1.38, 0); basePlate.receiveShadow = true;

  // Motor & winch drum
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.68, 22), motorMat);
  motor.rotation.x = Math.PI / 2;
  motor.position.set(-1.35, -0.82, 0);
  motor.castShadow = true;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 20), brassMat);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(-1.35, -0.82, 0.42);
  scene.add(postL, beam, basePlate, motor, drum);

  // Overhead brass pulley
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 24), brassMat);
  pulley.rotation.x = Math.PI / 2;
  pulley.position.set(1.05, 2.35, 0);
  pulley.castShadow = true;
  scene.add(pulley);

  // Incline ramp (shown only when angle < 89°)
  const inclineMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.2), alumMat);
  inclineMesh.castShadow = true;
  inclineMesh.receiveShadow = true;
  scene.add(inclineMesh);

  // Cargo mass stack
  const cargo = createBrassMassStack(brassMat);
  cargo.scale.setScalar(1.85);
  scene.add(cargo);

  // Cables
  const cableVert = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1, 10), cableMat);
  const cableDrive = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 10), cableMat);
  scene.add(cableVert, cableDrive);

  scenes.powerWinch = { scene, camera, bench, motorMat, drum, pulley, inclineMesh, cargo, cableVert, cableDrive };
  return scenes.powerWinch;
}

export function renderPowerWinch3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getPowerWinchScene(renderer);
  setBenchTheme(s.bench, isDark);
  const sol = simData.solution;
  const isVert = sol.angleDeg >= 89;

  // Motor subtle heat glow proportional to loss (1 - η)
  s.motorMat.emissiveIntensity = clamp((1 - sol.eta) * 1.15 * (simData.pOutW / Math.max(1, sol.pMaxW)), 0, 0.85);
  s.drum.rotation.y = simData.sM * 2.1;
  s.pulley.rotation.y = simData.sM * 1.8;

  const pFrac = clamp(simData.sM / Math.max(1, sol.distM), 0, 1);
  let cx; let cy;
  let cableDir;
  if (isVert) {
    s.inclineMesh.visible = false;
    cx = 1.05;
    cy = -1.15 + pFrac * 2.75;
    cableDir = [0, 1, 0];
    const ropeH = Math.max(0.18, 2.35 - (cy + 0.32));
    s.cableVert.scale.set(1, ropeH, 1);
    s.cableVert.rotation.set(0, 0, 0);
    s.cableVert.position.set(1.05, cy + 0.32 + ropeH * 0.5, 0);
    s.cargo.rotation.set(0, 0, 0);
  } else {
    const a = sol.angleRad;
    s.inclineMesh.visible = true;
    s.inclineMesh.rotation.z = a;
    s.inclineMesh.position.set(-0.2, 0.05, 0);
    const localS = -1.6 + pFrac * 3.1;
    cx = -0.2 + localS * Math.cos(a) - 0.16 * Math.sin(a);
    cy = 0.05 + localS * Math.sin(a) + 0.16 * Math.cos(a);
    const dx = 1.05 - cx;
    const dy = 2.35 - cy;
    const dLen = Math.hypot(dx, dy) || 1;
    cableDir = [dx / dLen, dy / dLen, 0];
    s.cableVert.scale.set(1, dLen, 1);
    s.cableVert.rotation.set(0, 0, Math.atan2(dy, dx) - Math.PI * 0.5);
    s.cableVert.position.set((cx + 1.05) * 0.5, (cy + 2.35) * 0.5, 0);
    s.cargo.rotation.set(0, 0, a);
  }
  s.cargo.position.set(cx, cy, 0);

  // Drive cable from winch drum to overhead pulley
  const dxD = 1.05 - (-1.35);
  const dyD = 2.35 - (-0.82);
  const lenD = Math.hypot(dxD, dyD);
  s.cableDrive.scale.set(1, lenD, 1);
  s.cableDrive.rotation.set(0, 0, Math.atan2(dyD, dxD) - Math.PI * 0.5);
  s.cableDrive.position.set((-1.35 + 1.05) * 0.5, (-0.82 + 2.35) * 0.5, 0);

  positionOrbitCamera(s.camera, [0.15, 0.45, 0], cam, 7.2, rect, 1.68);
  compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const anchors = { cargo: projectPoint(s.camera, rect, cx - 0.68, cy + 0.16, 0.28) };

  if (layers.showVelocityVec !== false && simData.vMs > 0.08) {
    const vLen = clamp(simData.vMs * 0.34, 0.32, 1.35);
    const vOrig = [cx + 0.52, cy + 0.18, 0.30];
    const vVec = projectVec3D(s.camera, rect, vOrig, cableDir, vLen, { kind: 'v', originDot: true });
    if (vVec) { vectors.push(vVec); anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 }; }
  }

  if (state.showFBD) {
    const fScale = 0.85 / Math.max(1, sol.mg);
    const cm = [cx, cy + 0.16, 0.38];
    const mgVec = projectVec3D(s.camera, rect, cm, [0, -1, 0], clamp(sol.mg * fScale, 0.55, 0.92), { kind: 'mg', originDot: true, lineWidth: 2.0 });
    const tVec = projectVec3D(s.camera, rect, cm, cableDir, clamp(simData.T * fScale, 0.45, 1.25), { kind: 't', originDot: true, lineWidth: 2.1 });
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 16, sy: mgVec.sy1 + 2, kind: 'mg' }); }
    if (tVec) { vectors.push(tVec); fbdLabels.push({ text: 'T', sx: tVec.sx1 - 18, sy: tVec.sy1 + 2, kind: 't' }); }
  }

  return { rendered: true, vectors, fbdLabels, anchors };
}

export function disposeWorkEnergyLab3D() {
  disposePhysicsLabCore();
  Object.keys(scenes).forEach((k) => {
    const entry = scenes[k];
    if (entry?.scene) {
      entry.scene.traverse((obj) => {
        obj.geometry?.dispose?.();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m?.dispose?.());
        else obj.material?.dispose?.();
      });
    }
    scenes[k] = null;
  });
}

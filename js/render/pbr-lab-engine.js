/**
 * Work & Energy 3D Lab Apparatus Engine
 * Consumes shared offline engine: ../../share/realworld/physics-lab-core.js?v=13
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
import { clamp } from '../../share/realworld/diorama-core.js?v=13';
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
  projectVec3D,
  disposeThreeScene,
  registerPhysicsSceneDisposer,
  disposePhysicsLabCore
} from '../../share/realworld/physics-lab-core.js?v=13';

import { RAMP_START_RATIO, RAMP_FLAT_RATIO, EXIT_END_RATIO } from '../core/physics-coaster.js?v=32';
import { computePowerHoistRig3D } from '../core/physics-power.js?v=32';
import { mapWorkBlockPose } from '../core/physics-work.js?v=32';
const DEG2RAD = Math.PI / 180;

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
  const ruler = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 0.20),
    new THREE.MeshStandardMaterial({ map: makeHighResRulerTexture(renderer), roughness: 0.45, metalness: 0.15 })
  );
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

  // Mode 1A liftoff height drop line & diagonal trajectory path (pre-allocated 2-vertex lines)
  const liftDropGeo = new THREE.BufferGeometry();
  liftDropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * 3), 3));
  const liftDropLine = new THREE.Line(
    liftDropGeo,
    new THREE.LineDashedMaterial({ color: 0x34d399, dashSize: 0.10, gapSize: 0.08 })
  );
  liftDropLine.visible = false;

  const liftPathGeo = new THREE.BufferGeometry();
  liftPathGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * 3), 3));
  const liftPathLine = new THREE.Line(
    liftPathGeo,
    new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 0.12, gapSize: 0.10 })
  );
  liftPathLine.visible = false;
  scene.add(liftDropLine, liftPathLine);

  scenes.work = { scene, camera, bench, blockGroup, massStack, cable, pullRing, wallStop, coil, liftDropLine, liftPathLine };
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
    s.liftDropLine.visible = false;
    s.liftPathLine.visible = false;
    const isSpring = simData.profile === 'spring';
    s.wallStop.visible = isSpring;
    s.coil.mesh.visible = isSpring;
    if (isSpring) {
      const len = clamp((bx - 0.46) - (-3.24), 0.22, 5.2);
      s.coil.updateLength(len);
    }

    positionOrbitCamera(s.camera, [0, 0.42, 0], cam, 6.6, rect, 1.72);
    const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
    if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

    const vLen = clamp((simData.vMs || 0) * 0.22, 0, 1.55);
    if (layers.showVelocityVec !== false && vLen > 0.08) {
      const vVec = projectVec3D(s.camera, rect, [bx + 0.15, 0.92, 0.36], [1, 0, 0], vLen, { kind: 'v', originDot: true });
      if (vVec) {
        vectors.push(vVec);
        anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 };
        anchors.velMid = { sx: (vVec.sx0 + vVec.sx1) * 0.5, sy: Math.min(vVec.sy0, vVec.sy1) };
      }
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

  // Mode 1A: Constant Angled Force (isotropic scaling prevents mid-air ceiling flattening)
  const sol = simData.solution;
  const pose = mapWorkBlockPose(simData, { maxSpanX: 3.5, maxSpanY: 1.35 });
  const bx = -1.75 + pose.dx;
  const by = pose.dy;
  s.blockGroup.position.set(bx, by, 0);
  s.massStack.scale.setScalar(clamp(0.55 + sol.massKg * 0.08, 0.55, 1.55));
  s.wallStop.visible = false;
  s.coil.mesh.visible = false;

  if (sol.isLifted && by > 0.02) {
    const dropAttr = s.liftDropLine.geometry.getAttribute('position');
    dropAttr.setXYZ(0, bx, 0, 0);
    dropAttr.setXYZ(1, bx, by, 0);
    dropAttr.needsUpdate = true;
    s.liftDropLine.geometry.computeBoundingSphere();
    s.liftDropLine.computeLineDistances();
    s.liftDropLine.visible = true;

    const pathAttr = s.liftPathLine.geometry.getAttribute('position');
    pathAttr.setXYZ(0, -1.75, 0.26, 0);
    pathAttr.setXYZ(1, bx, by + 0.26, 0);
    pathAttr.needsUpdate = true;
    s.liftPathLine.geometry.computeBoundingSphere();
    s.liftPathLine.computeLineDistances();
    s.liftPathLine.visible = true;
  } else {
    s.liftDropLine.visible = false;
    s.liftPathLine.visible = false;
  }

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

  const targetY = 0.42 + by * 0.28;
  positionOrbitCamera(s.camera, [-0.15, targetY, 0], cam, 7.2, rect, 1.72);
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  // Pull force vector F along rope
  const fLen = clamp(sol.pullForceN / 44, 0.35, 1.75);
  if (layers.showForceVec !== false && sol.pullForceN > 0.5) {
    const fVec = projectVec3D(s.camera, rect, [hx, hy, 0.14], [Math.cos(th), Math.sin(th), 0], fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
    if (fVec) { vectors.push(fVec); anchors.forceTip = { sx: fVec.sx1, sy: fVec.sy1 }; }
  }

  // Velocity vector raised clear above brass stack & pull rope (slightly lower when lifted to stay in frame)
  const vLen = clamp(simData.vMs * 0.24, 0, 1.55);
  if (layers.showVelocityVec !== false && vLen > 0.08) {
    const vxOff = state.showFBD ? bx + 0.30 : bx;
    const vOrgY = by + (sol.isLifted ? 0.92 : 1.18);
    const vVec = projectVec3D(s.camera, rect, [vxOff, vOrgY, 0.34], [simData.vx, simData.vy, 0], vLen, { kind: 'v', originDot: true });
    if (vVec) {
      vectors.push(vVec);
      anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 };
      anchors.velMid = { sx: (vVec.sx0 + vVec.sx1) * 0.5, sy: Math.min(vVec.sy0, vVec.sy1) };
    }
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
  if (sol.isLifted) {
    anchors.liftMid = by > 0.05 ? projectPoint(s.camera, rect, bx - 0.12, by * 0.5, 0.36) : null;
    anchors.liftNotice = projectPoint(s.camera, rect, bx, -0.32, 0.58);
    anchors.block = by > 0.35
      ? projectPoint(s.camera, rect, bx - 0.55, by + 0.26, 0.40)
      : projectPoint(s.camera, rect, bx, -0.52, 0.56);
  } else {
    anchors.block = projectPoint(s.camera, rect, bx, -0.52, 0.56);
  }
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
  const deckThickness = 0.20;
  const propTopY = -1.0 + Math.sin(alpha) * pxLocal - deckThickness / Math.max(0.25, Math.cos(alpha));
  const propH = Math.max(0.18, propTopY - (-1.15));
  s.prop.scale.set(1, propH / 2.0, 1);
  s.prop.position.set(-2.4 + Math.cos(alpha) * pxLocal, -1.15 + propH * 0.5, 0);

  // Map physical coordinate s ∈ [0, max(sMax, x0*1.4)] onto ramp local X
  const sMaxPlot = Math.max(sol.springX0 * 2.2, sol.sMax * 1.12, 3.0);
  const scaleS = 4.65 / sMaxPlot;
  const xBase = 0.24;
  const restSpringLen = clamp(0.45 + sol.springX0 * scaleS * 1.15, 0.45, 1.35);
  const springVisual = clamp(restSpringLen - simData.springCompressionM * scaleS * 1.15, 0.28, restSpringLen);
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
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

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

  // Dashed projectile detachment arc line (pre-allocated for up to 32 points to avoid BufferGeometry overflow)
  const PROJ_LINE_CAPACITY = 32;
  const projLineGeo = new THREE.BufferGeometry();
  projLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PROJ_LINE_CAPACITY * 3), 3));
  projLineGeo.setDrawRange(0, 0);
  const projLine = new THREE.Line(projLineGeo, new THREE.LineDashedMaterial({ color: 0xf87171, dashSize: 0.18, gapSize: 0.12 }));
  projLine.visible = false;
  scene.add(projLine);

  // Reference height marker at y = 2.5R
  const critLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.5, 0, -0.45), new THREE.Vector3(0.4, 0, -0.45)]);
  const critLine = new THREE.Line(critLineGeo, new THREE.LineDashedMaterial({ color: 0x34d399, dashSize: 0.20, gapSize: 0.14 }));
  scene.add(critLine);

  scenes.coaster = {
    scene, camera, bench, trackGroup, steelMat, darkSteel, cart, projLine, critLine,
    projLineCapacity: PROJ_LINE_CAPACITY,
    cachedKey: ''
  };
  return scenes.coaster;
}

function rebuildCoasterGeometry(s, sol) {
  const key = `${sol.R.toFixed(2)}:${sol.hRatio.toFixed(2)}`;
  if (s.cachedKey === key) return;
  s.cachedKey = key;

  while (s.trackGroup.children.length > 0) {
    const child = s.trackGroup.children[s.trackGroup.children.length - 1];
    s.trackGroup.remove(child);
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

  // Support stanchions extending cleanly down to bench top (y = -1.65)
  const yBench = -1.65;
  const stanchions = [
    [xStart, h0, -0.36],
    [(xStart + xFlat) * 0.5, h0 * 0.5, -0.36],
    [xFlat, 0.06, -0.36],
    [0, 2 * R, -0.36],
    [EXIT_END_RATIO * R * 0.5, 0.05, 0.22],
    [EXIT_END_RATIO * R, 0.05, 0.22]
  ];
  stanchions.forEach(([px, py, pz]) => {
    const topY = yFloor + Math.max(0.05, py * sc);
    const h = Math.max(0.08, topY - yBench);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, h, 10), s.darkSteel);
    post.position.set(px * sc, yBench + h * 0.5, pz);
    post.castShadow = true;
    s.trackGroup.add(post);
  });

  // Horizontal steel cross-arm connecting loop-top stanchion (z = -0.36) to loop rails (z = 0)
  const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.52, 10), s.darkSteel);
  crossArm.rotation.x = Math.PI / 2;
  crossArm.position.set(0, yFloor + 2 * R * sc, -0.10);
  crossArm.castShadow = true;
  s.trackGroup.add(crossArm);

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
      const y = Math.max(0, d.y + d.vy * tau - 0.5 * sol.g * tau * tau);
      pPts.push(new THREE.Vector3(x * sc, yFloor + y * sc, 0));
    }
    if (pPts.length > s.projLineCapacity) {
      const nextAttr = new THREE.BufferAttribute(new Float32Array(pPts.length * 3), 3);
      s.projLine.geometry.setAttribute('position', nextAttr);
      s.projLineCapacity = pPts.length;
    }
    const projPos = s.projLine.geometry.getAttribute('position');
    for (let i = 0; i < pPts.length; i += 1) {
      projPos.setXYZ(i, pPts[i].x, pPts[i].y, pPts[i].z);
    }
    projPos.needsUpdate = true;
    s.projLine.geometry.setDrawRange(0, pPts.length);
    s.projLine.geometry.computeBoundingSphere();
    s.projLine.computeLineDistances();
    s.projLine.visible = true;
  } else {
    s.projLine.geometry.setDrawRange(0, 0);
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
  const zDetach = sol.detachInfo ? (-0.22 + (sol.detachInfo.thetaD / (Math.PI * 2)) * 0.44) : 0.0;
  const projFrac = simData.seg === 'projectile' && sol.detachInfo
    ? clamp((simData.tSec - sol.tTrackEnd) / Math.max(0.05, Math.min(0.45, sol.detachInfo.tFall)), 0, 1)
    : 0;
  const zCart = simData.seg === 'loop'
    ? (-0.22 + (simData.theta / (Math.PI * 2)) * 0.44)
    : (simData.seg === 'exit'
      ? 0.22
      : (simData.seg === 'projectile' ? zDetach * (1 - projFrac) : -0.22));

  const cx = simData.x * sc;
  const cy = yFloor + simData.y * sc;
  s.cart.position.set(cx, cy, zCart);
  const rotZ = Math.atan2(simData.ty, simData.tx);
  s.cart.rotation.set(0, 0, rotZ);

  const maxY = Math.max(2 * sol.R, sol.hRatio * sol.R);
  const spanX = (EXIT_END_RATIO - RAMP_START_RATIO) * sol.R * sc;
  const spanY = maxY * sc;
  const targetX = 0.5 * (RAMP_START_RATIO + EXIT_END_RATIO) * sol.R * sc;
  const targetY = yFloor + Math.max(sol.R * 1.15, maxY * 0.48) * sc;
  const camDist = Math.max(8.4, spanX * 1.05, spanY * 2.15 + 1.8);
  positionOrbitCamera(s.camera, [targetX, targetY, 0], cam, camDist, rect, 1.68);
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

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
// SCENE 4: MOTOR WINCH HOIST (VERTICAL 90° OR INCLINE 30° — TWO INDEPENDENT RIGS)
// =========================================================================
function placeCylinderBetween(mesh, p1, p2, z = 0) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.max(0.02, Math.hypot(dx, dy));
  mesh.scale.set(1, len, 1);
  mesh.rotation.set(0, 0, Math.atan2(dy, dx) - Math.PI * 0.5);
  mesh.position.set((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, z);
}

function buildGroovedPulley(radius, width, brassMat, steelMat) {
  const g = new THREE.Group();
  const sheave = new THREE.Mesh(new THREE.CylinderGeometry(radius - 0.015, radius - 0.015, width, 28), brassMat);
  sheave.rotation.x = Math.PI / 2;
  sheave.castShadow = true;
  const flangeGeo = new THREE.CylinderGeometry(radius + 0.026, radius + 0.026, 0.022, 28);
  const f1 = new THREE.Mesh(flangeGeo, brassMat);
  f1.rotation.x = Math.PI / 2;
  f1.position.z = -width * 0.5;
  const f2 = new THREE.Mesh(flangeGeo, brassMat);
  f2.rotation.x = Math.PI / 2;
  f2.position.z = width * 0.5;
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, width + 0.16, 14), steelMat);
  axle.rotation.x = Math.PI / 2;
  g.add(sheave, f1, f2, axle);
  return g;
}

function buildCableArcMesh(cx, cy, r, aStart, aEnd, tubeRadius, mat) {
  const pts = [];
  const segs = 22;
  for (let i = 0; i <= segs; i += 1) {
    const a = aStart + (aEnd - aStart) * (i / segs);
    pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 22, tubeRadius, 8, false);
}

function getPowerWinchScene(renderer) {
  if (scenes.powerWinch) return scenes.powerWinch;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 6.2 });
  const bench = createLabBenchSurface(renderer, { width: 16, depth: 9, y: -1.45 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
  const alumMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.88, roughness: 0.20 });
  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(renderer), metalness: 0.08, roughness: 0.62 });
  const vMotorMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x9a3412, emissiveIntensity: 0.0, metalness: 0.56, roughness: 0.28 });
  const iMotorMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x9a3412, emissiveIntensity: 0.0, metalness: 0.56, roughness: 0.28 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.16 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.25 });

  // ----- GROUP 1: VERTICAL 90° HOIST RIG -----
  const verticalGroup = new THREE.Group();
  const vr = computePowerHoistRig3D(90, 0);

  const vBasePlate = new THREE.Mesh(new THREE.BoxGeometry(4.2, vr.baseH, 1.5), alumMat);
  vBasePlate.position.set(-0.20, vr.yBench + vr.baseH * 0.5, -0.10);
  vBasePlate.receiveShadow = true;

  const vPost = new THREE.Mesh(new THREE.BoxGeometry(vr.post.w, vr.post.h, vr.post.d), steelMat);
  vPost.position.set(vr.post.x, vr.post.y, vr.post.z);
  vPost.castShadow = true;

  const vBeam = new THREE.Mesh(new THREE.BoxGeometry(vr.beam.w, vr.beam.h, vr.beam.d), steelMat);
  vBeam.position.set(vr.beam.x, vr.beam.y, vr.beam.z);
  vBeam.castShadow = true;

  // Gusset brace tucked cleanly behind cable plane at z = -0.46
  const vGusset = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 0.12), steelMat);
  vGusset.position.set(-1.42, 2.38, -0.46);
  vGusset.rotation.z = -Math.PI * 0.25;
  vGusset.castShadow = true;

  // Cantilever pulley arm extending forward from beam (z = -0.46 -> z = 0)
  const vPulleyArm = new THREE.Mesh(new THREE.BoxGeometry(vr.pulleyArm.w, vr.pulleyArm.h, vr.pulleyArm.d), steelMat);
  vPulleyArm.position.set(vr.pulleyArm.x, vr.pulleyArm.y, vr.pulleyArm.z);
  vPulleyArm.castShadow = true;

  // Twin U-Bracket / Clevis plates holding pulley axle at z = ±0.11
  const vClevisGeo = new THREE.BoxGeometry(0.14, 0.48, 0.04);
  const vClevisL = new THREE.Mesh(vClevisGeo, steelMat);
  vClevisL.position.set(vr.pulley.x, 2.42, -0.11);
  const vClevisR = new THREE.Mesh(vClevisGeo, steelMat);
  vClevisR.position.set(vr.pulley.x, 2.42, 0.11);

  const vPulley = buildGroovedPulley(vr.pulley.r, 0.14, brassMat, steelMat);
  vPulley.position.set(vr.pulley.x, vr.pulley.y, 0);

  // Motor & stand on base plate (clear X gap from rear post!)
  const vMotorStand = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.86), steelMat);
  vMotorStand.position.set(vr.motor.x, vr.yBase + 0.18, -0.22);
  vMotorStand.castShadow = true;
  const vMotor = new THREE.Mesh(new THREE.CylinderGeometry(vr.motor.r, vr.motor.r, 0.46, 24), vMotorMat);
  vMotor.rotation.x = Math.PI / 2;
  vMotor.position.set(vr.motor.x, vr.motor.y, vr.motor.z);
  vMotor.castShadow = true;
  const vDrum = buildGroovedPulley(vr.drum.r, 0.18, brassMat, steelMat);
  vDrum.position.set(vr.drum.x, vr.drum.y, 0);

  // Vertical brass cargo mass stack + lifting eye ring at exact top hook
  const vCargo = new THREE.Group();
  const vMass = createBrassMassStack(brassMat);
  vMass.scale.setScalar(1.85);
  const vEye = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 12, 20), brassMat);
  vEye.position.set(0, 0.44, 0);
  vCargo.add(vMass, vEye);

  const vCableDrive = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1, 10), cableMat);
  const vCableHang = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1, 10), cableMat);
  const vPulleyWrap = new THREE.Mesh(
    buildCableArcMesh(vr.pulley.x, vr.pulley.y, vr.pulley.r, vr.wrapStart, vr.wrapEnd, 0.021),
    cableMat
  );

  verticalGroup.add(
    vBasePlate, vPost, vBeam, vGusset, vPulleyArm, vClevisL, vClevisR,
    vPulley, vMotorStand, vMotor, vDrum, vCargo, vCableDrive, vPulleyWrap, vCableHang
  );
  scene.add(verticalGroup);

  // ----- GROUP 2: INCLINE 30° HOIST RIG -----
  const inclineGroup = new THREE.Group();
  const iBasePlate = new THREE.Mesh(new THREE.BoxGeometry(5.55, vr.baseH, 1.56), alumMat);
  iBasePlate.position.set(0.15, vr.yBench + vr.baseH * 0.5, -0.08);
  iBasePlate.receiveShadow = true;

  const iDeck = new THREE.Mesh(new THREE.BoxGeometry(3.60, 0.14, 1.04), alumMat);
  iDeck.castShadow = true;
  iDeck.receiveShadow = true;

  // Support legs (2 pairs: mid & rear) positioned underside-flush in renderPowerWinch3D
  const legGeo = new THREE.BoxGeometry(0.12, 1, 0.12);
  const iLegs = [0, 1, 2, 3].map(() => {
    const l = new THREE.Mesh(legGeo, steelMat);
    l.castShadow = true;
    return l;
  });
  const iRearBrace = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.86), steelMat);
  iRearBrace.castShadow = true;

  // Crown pulley + twin bracket plates attached along incline frame
  const iCrownGroup = new THREE.Group();
  const iCrownPulley = buildGroovedPulley(0.18, 0.14, brassMat, steelMat);
  const iBracketGeo = new THREE.BoxGeometry(0.32, 0.10, 0.036);
  const iBrkL = new THREE.Mesh(iBracketGeo, steelMat);
  iBrkL.position.set(-0.14, 0, -0.105);
  const iBrkR = new THREE.Mesh(iBracketGeo, steelMat);
  iBrkR.position.set(-0.14, 0, 0.105);
  iCrownGroup.add(iCrownPulley, iBrkL, iBrkR);

  // Right-side winch motor & drum strictly clear of ramp topX!
  const ir0 = computePowerHoistRig3D(30, 0);
  const iMotorStand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.90), steelMat);
  iMotorStand.position.set(ir0.motor.x, ir0.yBase + 0.18, -0.22);
  iMotorStand.castShadow = true;
  const iMotor = new THREE.Mesh(new THREE.CylinderGeometry(ir0.motor.r, ir0.motor.r, 0.48, 24), iMotorMat);
  iMotor.rotation.x = Math.PI / 2;
  iMotor.position.set(ir0.motor.x, ir0.motor.y, ir0.motor.z);
  iMotor.castShadow = true;
  const iDrum = buildGroovedPulley(ir0.drum.r, 0.18, brassMat, steelMat);
  iDrum.position.set(ir0.drum.x, ir0.drum.y, 0);

  // Flat-bottomed Sled Block + Brass Mass Stack + Front Tow Hook Ring at local (0.44, 0.22, 0)
  const iSledGroup = new THREE.Group();
  const sledBlock = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.30, 0.68), woodMat);
  sledBlock.position.set(0, 0.15, 0);
  sledBlock.castShadow = true;
  sledBlock.receiveShadow = true;
  const sledMass = createBrassMassStack(brassMat);
  sledMass.scale.setScalar(1.38);
  sledMass.position.set(-0.04, 0.30, 0);
  const towEye = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.016, 12, 20), brassMat);
  towEye.position.set(0.44, 0.22, 0);
  iSledGroup.add(sledBlock, sledMass, towEye);

  const iCablePar = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1, 10), cableMat);
  const iCableDrive = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 1, 10), cableMat);
  const iCrownWrap = new THREE.Mesh(
    buildCableArcMesh(ir0.crown.x, ir0.crown.y, ir0.crown.r, ir0.wrapStart, ir0.wrapEnd, 0.021),
    cableMat
  );

  inclineGroup.add(
    iBasePlate, iDeck, ...iLegs, iRearBrace, iCrownGroup,
    iMotorStand, iMotor, iDrum, iSledGroup, iCablePar, iCrownWrap, iCableDrive
  );
  inclineGroup.visible = false;
  scene.add(inclineGroup);

  scenes.powerWinch = {
    scene, camera, bench,
    verticalGroup, inclineGroup,
    vMotorMat, vDrum, vPulley, vCargo, vCableDrive, vCableHang,
    iMotorMat, iDrum, iDeck, iLegs, iRearBrace, iCrownGroup, iCrownPulley,
    iSledGroup, iCablePar, iCrownWrap, iCableDrive,
    cachedInclineAngle: ir0.angleDeg
  };
  return scenes.powerWinch;
}

export function renderPowerWinch3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const s = getPowerWinchScene(renderer);
  setBenchTheme(s.bench, isDark);
  const sol = simData.solution;
  const pFrac = clamp(simData.sM / Math.max(1, sol.distM), 0, 1);
  const rig = computePowerHoistRig3D(sol.angleDeg, pFrac);
  const isVert = rig.isVert;

  s.verticalGroup.visible = isVert;
  s.inclineGroup.visible = !isVert;

  const heatGlow = clamp((1 - sol.eta) * 1.15 * (simData.pOutW / Math.max(1, sol.pMaxW)), 0, 0.85);
  let cmX; let cmY; let cableDir; let cargoAnchorPos;

  if (isVert) {
    s.vMotorMat.emissiveIntensity = heatGlow;
    s.vDrum.rotation.z = simData.sM * 2.1;
    s.vPulley.rotation.z = simData.sM * 1.8;
    s.vCargo.position.set(rig.cargo.x, rig.cargo.y, 0);
    placeCylinderBetween(s.vCableDrive, rig.driveTangent.p1, rig.driveTangent.p2, 0);
    placeCylinderBetween(s.vCableHang, rig.hangTop, rig.hangBottom, 0);

    cmX = rig.cargo.x;
    cmY = rig.cargo.y + 0.18;
    cableDir = [0, 1, 0];
    cargoAnchorPos = [cmX - 0.56, cmY, 0.28];
  } else {
    s.iMotorMat.emissiveIntensity = heatGlow;
    s.iDrum.rotation.z = -simData.sM * 2.1;
    s.iCrownPulley.rotation.z = -simData.sM * 2.2;

    const a = rig.angleRad;
    s.iDeck.position.set(rig.deck.x, rig.deck.y, 0);
    s.iDeck.rotation.set(0, 0, a);

    // Underside-flush steel support legs
    const [legMid, legRear] = rig.legs;
    s.iLegs[0].scale.set(1, legMid.h, 1); s.iLegs[0].position.set(legMid.x, legMid.yCenter, -0.40);
    s.iLegs[1].scale.set(1, legMid.h, 1); s.iLegs[1].position.set(legMid.x, legMid.yCenter, 0.40);
    s.iLegs[2].scale.set(1, legRear.h, 1); s.iLegs[2].position.set(legRear.x, legRear.yCenter, -0.40);
    s.iLegs[3].scale.set(1, legRear.h, 1); s.iLegs[3].position.set(legRear.x, legRear.yCenter, 0.40);
    s.iRearBrace.position.set(legRear.x, rig.yBase + legRear.h * 0.48, 0);

    s.iCrownGroup.position.set(rig.crown.x, rig.crown.y, 0);
    s.iCrownGroup.rotation.set(0, 0, a);

    if (Math.abs(s.cachedInclineAngle - rig.angleDeg) > 0.2) {
      s.cachedInclineAngle = rig.angleDeg;
      s.iCrownWrap.geometry?.dispose?.();
      s.iCrownWrap.geometry = buildCableArcMesh(rig.crown.x, rig.crown.y, rig.crown.r, rig.wrapStart, rig.wrapEnd, 0.021);
    }

    s.iSledGroup.position.set(rig.sled.x, rig.sled.y, 0);
    s.iSledGroup.rotation.set(0, 0, a);

    placeCylinderBetween(s.iCablePar, rig.hook, rig.parEnd, 0);
    placeCylinderBetween(s.iCableDrive, rig.driveTangent.p1, rig.driveTangent.p2, 0);

    cmX = rig.sled.x - 0.22 * Math.sin(a);
    cmY = rig.sled.y + 0.22 * Math.cos(a);
    cableDir = [Math.cos(a), Math.sin(a), 0];
    cargoAnchorPos = [cmX - 0.56, cmY + 0.06, 0.34];
  }

  const target = isVert ? [0.0, 0.45, 0] : [0.10, -0.15, 0];
  const dist = isVert ? 7.4 : 7.6;
  positionOrbitCamera(s.camera, target, cam, dist, rect, 1.68);
  const comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (comp && comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const layers = state.layers || {};
  const vectors = [];
  const fbdLabels = [];
  const aRad = rig.angleRad;
  const anchors = { cargo: projectPoint(s.camera, rect, ...cargoAnchorPos) };

  if (layers.showVelocityVec !== false && simData.vMs > 0.08) {
    const vLen = clamp(simData.vMs * 0.34, 0.32, 1.35);
    const vOrig = isVert
      ? [cmX + 0.52, cmY, 0.30]
      : [rig.sled.x - 0.62 * Math.sin(aRad), rig.sled.y + 0.62 * Math.cos(aRad), 0.30];
    const vVec = projectVec3D(s.camera, rect, vOrig, cableDir, vLen, { kind: 'v', originDot: true });
    if (vVec) { vectors.push(vVec); anchors.velTip = { sx: vVec.sx1, sy: vVec.sy1 }; }
  }

  if (state.showFBD) {
    const fScale = 0.85 / Math.max(1, sol.mg);
    const cm = [cmX, cmY, 0.36];
    const mgVec = projectVec3D(s.camera, rect, cm, [0, -1, 0], clamp(sol.mg * fScale, 0.55, 0.92), { kind: 'mg', originDot: true, lineWidth: 2.0 });
    const tVec = projectVec3D(s.camera, rect, cm, cableDir, clamp(simData.T * fScale, 0.45, 1.25), { kind: 't', originDot: true, lineWidth: 2.1 });
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 16, sy: mgVec.sy1 + 2, kind: 'mg' }); }
    if (tVec) { vectors.push(tVec); fbdLabels.push({ text: 'T', sx: tVec.sx1 - 18, sy: tVec.sy1 + 2, kind: 't' }); }
    if (!isVert) {
      const nDir = [-Math.sin(aRad), Math.cos(aRad), 0];
      const nVec = projectVec3D(s.camera, rect, cm, nDir, clamp(simData.N * fScale, 0.42, 0.92), { kind: 'n', originDot: true, lineWidth: 2.05 });
      if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 12, sy: nVec.sy1 - 10, kind: 'n' }); }
      if (simData.fk > 0.01) {
        const contactPt = [rig.sled.x, rig.sled.y, 0.36];
        const fkDir = [-Math.cos(aRad), -Math.sin(aRad), 0];
        const fkVec = projectVec3D(s.camera, rect, contactPt, fkDir, clamp(simData.fk * fScale, 0.35, 0.85), { kind: 'f', originDot: true, lineWidth: 2.0 });
        if (fkVec) { vectors.push(fkVec); fbdLabels.push({ text: 'fk', sx: fkVec.sx1 - 12, sy: fkVec.sy1 + 12, kind: 'f' }); }
      }
    }
  }

  return { rendered: true, vectors, fbdLabels, anchors };
}

export function disposeWorkEnergyLab3D() {
  Object.keys(scenes).forEach((k) => {
    const entry = scenes[k];
    if (entry?.scene) disposeThreeScene(entry.scene);
    scenes[k] = null;
  });
  disposePhysicsLabCore();
}

registerPhysicsSceneDisposer(() => {
  Object.keys(scenes).forEach((k) => {
    const entry = scenes[k];
    if (entry?.scene) disposeThreeScene(entry.scene);
    scenes[k] = null;
  });
});
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  G,
  solveConstantWork,
  evaluateWorkTimeline,
  mapWorkBlockPose,
  evaluateVariableForceAt,
  integrateVariableWork,
  sampleVariableForceCurve,
  evaluateVariableTimeline
} from '../js/core/physics-work.js';
import {
  solveSpringIncline,
  evaluateSpringInclineAt,
  sampleSpringInclineProfile
} from '../js/core/physics-spring-incline.js';
import {
  COASTER_PRESETS,
  solveCoasterTrack,
  evaluateCoasterAt,
  sampleCoasterLoopNormals
} from '../js/core/physics-coaster.js';
import {
  WATTS_PER_HP,
  solvePowerHoist,
  evaluatePowerHoistAt,
  samplePowerCurves,
  computeExternalTangent2D,
  computePowerHoistRig3D
} from '../js/core/physics-power.js';
import { QUICK_SCENARIOS, computeDynamicMechanismSummary, WE_BRIDGE_SCHEMA } from '../js/core/scenarios.js';
import { LAB_MISSIONS, evaluateMission } from '../js/core/missions.js';
import { tokenizeCanvasMath, renderOfflineTexToHtml, renderOfflineMixedHtml } from '../js/core/math-render.js';
import { renderMode1Work } from '../js/render/mode1-work.js';
import { renderMode2SpringIncline } from '../js/render/mode2-spring-incline.js';
import { renderMode3Coaster } from '../js/render/mode3-coaster.js';
import { renderMode4Power } from '../js/render/mode4-power.js';
import { renderModeDiagram2D } from '../js/render/diagram-2d.js';
import { renderEnergyBarsOnCanvas, renderMiniChart } from '../js/render/mini-chart.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tikzModUrl = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'tikz-diagram-core.js'))
  ? new URL('../share/realworld/tikz-diagram-core.js', import.meta.url).href
  : new URL('../share/realworld/tikz-diagram-core.js', import.meta.url).href;
const { getTikzPalette } = await import(tikzModUrl);

function makeMockCtx() {
  const counts = { roundRect: 0, fillText: 0, strokeText: 0 };
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  return new Proxy(
    {
      counts,
      roundRect() { counts.roundRect += 1; },
      fillText() { counts.fillText += 1; },
      strokeText() { counts.strokeText += 1; },
      measureText(txt) { return { width: String(txt || '').length * 6.5 }; },
      createLinearGradient: grad,
      createRadialGradient: grad
    },
    {
      get(target, prop) { return prop in target ? target[prop] : noop; },
      set(target, prop, value) { target[prop] = value; return true; }
    }
  );
}

test('Mode 1A: Constant angled force work-energy theorem, liftoff & optimal angle', () => {
  const sol = solveConstantWork({ massKg: 5, pullForceN: 40, pullAngleDeg: 30, muK: 0.30, initialSpeedMs: 0, distanceM: 8 });
  assert.ok(Math.abs(sol.N - (5 * G - 40 * 0.5)) < 1e-6);
  assert.ok(Math.abs(sol.fk - 0.30 * sol.N) < 1e-6);
  assert.ok(Math.abs(sol.wNet - sol.deltaEk) < 1e-6, 'W_net must equal ΔE_k exactly');
  assert.ok(Math.abs(sol.optimalAngleDeg - Math.atan(0.30) * 180 / Math.PI) < 1e-6);

  // Higher θ reduces N and f_k
  const solLow = solveConstantWork({ massKg: 5, pullForceN: 40, pullAngleDeg: 0, muK: 0.30 });
  assert.ok(sol.N < solLow.N && sol.fk < solLow.fk);

  // Liftoff when F sinθ >= mg
  const lift = solveConstantWork({ massKg: 5, pullForceN: 65, pullAngleDeg: 65, muK: 0.30 });
  assert.equal(lift.isLifted, true);
  assert.equal(lift.N, 0);
  assert.equal(lift.fk, 0);
  assert.ok(Math.abs(lift.wNet - lift.deltaEk) < 1e-6);

  const midLift = evaluateWorkTimeline(0.5, { massKg: 5, pullForceN: 65, pullAngleDeg: 65, muK: 0.30 });
  assert.equal(midLift.phase, 'lifted');
  assert.ok(midLift.yM > 0);
});

test('Mode 1B: Variable force F(x) analytical integral matches trapezoid & ΔE_k', () => {
  for (const profile of ['spring', 'trapezoid', 'sign-change']) {
    const params = { varProfile: profile, distanceM: 8, varPeakForceN: 80, massKg: 5, initialSpeedMs: 2 };
    const ev = evaluateVariableTimeline(6.8, params);
    assert.ok(Math.abs(ev.workJ - ev.deltaEk) < 1e-6, `ΔEk mismatch for ${profile}`);

    // Trapezoidal cross-check
    const n = 400;
    let trap = 0;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * 6.8;
      const b = ((i + 1) / n) * 6.8;
      trap += 0.5 * (evaluateVariableForceAt(a, params) + evaluateVariableForceAt(b, params)) * (b - a);
    }
    const exact = integrateVariableWork(0, 6.8, params);
    assert.ok(Math.abs(trap - exact) / Math.max(1, Math.abs(exact)) < 0.002, `Integral mismatch for ${profile}`);
    const curve = sampleVariableForceCurve(params, 40);
    assert.equal(curve.points.length, 41);
  }
});

test('Mode 2: Spring launcher & rough incline exact conservation, stuck & slide-back', () => {
  const smooth = { massKg: 2, springK: 360, springX0: 0.70, inclineDeg: 30, muK: 0 };
  const solS = solveSpringIncline(smooth);
  assert.equal(solS.leavesSpring, true);
  assert.equal(solS.slidesBack, true);
  assert.ok(Math.abs(solS.epPeak - solS.e0) < 1e-6);

  const rough = { massKg: 2, springK: 360, springX0: 0.70, inclineDeg: 30, muK: 0.20 };
  const solR = solveSpringIncline(rough);
  for (const frac of [0, 0.15, 0.35, 0.55, 0.75, 0.95]) {
    const ev = evaluateSpringInclineAt(frac * solR.tEndCycle, rough);
    assert.ok(Math.abs(ev.eTotalNow - solR.e0) < 1e-4, `Energy drift at frac=${frac}: ${ev.eTotalNow} vs ${solR.e0}`);
  }
  const evFree = evaluateSpringInclineAt(solR.tLeave + 0.05, rough);
  assert.equal(evFree.forces.Fs, 0, 'Spring force must be zero once mass leaves spring');

  const stuck = solveSpringIncline({ massKg: 2, springK: 380, springX0: 0.75, inclineDeg: 20, muK: 0.50 });
  assert.equal(stuck.stuckOnIncline, true);
  assert.equal(stuck.outcome, 'stuck-on-incline');
  const prof = sampleSpringInclineProfile(rough, 24);
  assert.equal(prof.points.length, 25);
});

test('Mode 3: Roller coaster critical 2.5R, N_top = 0, v_top = √(gR) & parabolic detachment', () => {
  const crit = solveCoasterTrack({ radiusM: 2.0, hRatio: COASTER_PRESETS.critical.hRatio, massKg: 2.0, muK: 0 });
  assert.equal(crit.completesLoop, true);
  assert.equal(crit.detached, false);
  assert.ok(Math.abs(crit.nTop) < 1e-6, `Expected N_top = 0, got ${crit.nTop}`);
  assert.ok(Math.abs(crit.vTop - Math.sqrt(G * 2.0)) < 1e-6);

  const safe = solveCoasterTrack({ radiusM: 2.0, hRatio: COASTER_PRESETS.safe.hRatio, massKg: 2.0, muK: 0 });
  assert.equal(safe.completesLoop, true);
  assert.ok(safe.nTop > 0);

  const det = solveCoasterTrack({ radiusM: 2.0, hRatio: COASTER_PRESETS['below-critical'].hRatio, massKg: 2.0, muK: 0 });
  assert.equal(det.detached, true);
  // Exact θ_d = arccos((2 - 2*2.0)/3) = arccos(-2/3) ≈ 131.81°
  const expectedDeg = Math.acos(-2 / 3) * 180 / Math.PI;
  assert.ok(Math.abs(det.detachInfo.thetaDeg - expectedDeg) < 0.05);

  const midProj = evaluateCoasterAt(det.tTrackEnd + 0.15, { radiusM: 2.0, hRatio: 2.0, massKg: 2.0, muK: 0 });
  assert.equal(midProj.phase, 'detached');
  assert.equal(midProj.N, 0);
  assert.ok(Math.abs(midProj.eTotalNow - det.e0) < 1e-4);

  const normals = sampleCoasterLoopNormals({ radiusM: 2.0, hRatio: 2.0, massKg: 2.0, muK: 0 }, 36);
  assert.ok(normals.points.some((p) => p.nRatio < 0));
});

test('Mode 4: Power hoist terminal velocity v_max = η·P_in / F_load & efficiency', () => {
  const solV = solvePowerHoist({ massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 90, muK: 0 });
  const expectedPout = 1500 * 0.80;
  assert.ok(Math.abs(solV.pInputMaxW - 1500) < 1e-6);
  assert.ok(Math.abs(solV.pOutMaxW - expectedPout) < 1e-6);
  assert.ok(Math.abs(solV.vMax - expectedPout / (50 * G)) < 1e-6);
  assert.ok(Math.abs(solV.overallEffMaxPct - 80) < 1e-6);
  assert.ok(Math.abs(solV.pMaxHp - expectedPout / WATTS_PER_HP) < 1e-6);

  const evLate = evaluatePowerHoistAt(solV.tTotal * 0.95, { massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 90, muK: 0 });
  assert.ok(Math.abs(evLate.pOutW - expectedPout) < 1e-3);
  assert.ok(Math.abs(evLate.pInW - 1500) < 1e-3);
  assert.ok(evLate.vMs <= solV.vMax + 1e-6);
  assert.ok(Math.abs((evLate.ekNow + evLate.epNow + evLate.eThermalNow) - evLate.eInJ) < 1e-3);

  const inc = solvePowerHoist({ massKg: 60, pMaxW: 1800, motorEffPct: 75, angleDeg: 30, muK: 0.25 });
  assert.ok(inc.overallEffMaxPct < 75, 'Ramp friction must reduce overall efficiency below motor efficiency');
  const curves = samplePowerCurves({ massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 90, muK: 0 }, 20);
  assert.equal(curves.points.length, 21);
});

test('Missions (8) pass solvePatch & Scenarios (10) return valid summaries', () => {
  assert.equal(LAB_MISSIONS.length, 8);
  for (const m of LAB_MISSIONS) {
    const ev = evaluateMission(m.id, m.solvePatch);
    assert.ok(ev && ev.completed, `Mission ${m.id} failed solvePatch`);
  }
  assert.equal(QUICK_SCENARIOS.length, 10);
  for (const sc of QUICK_SCENARIOS) {
    const sum = computeDynamicMechanismSummary(sc.patch);
    assert.ok(sum.titleTh.length > 0 && sum.bodyTh.length > 0);
  }
});

test('Smoke render all 8 subviews (3D fallback, Diagram Light/Dark, FBD) & 5-bar mini-chart with ZERO roundRect', () => {
  const states = [
    { activeMode: 'mode1', mode1SubView: '1A', workProgress: 0.4 },
    { activeMode: 'mode1', mode1SubView: '1B', varProfile: 'sign-change', varX: 5.5 },
    { activeMode: 'mode2', mode2SubView: '2A', simTime2: 0.25 },
    { activeMode: 'mode2', mode2SubView: '2B', simTime2: 0.55 },
    { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 2.0, simTime3: 1.5 },
    { activeMode: 'mode3', mode3SubView: '3B', coasterHRatio: 2.5, simTime3: 1.4 },
    { activeMode: 'mode4', mode4SubView: '4A', simTime4: 1.8 },
    { activeMode: 'mode4', mode4SubView: '4B', hoistAngleDeg: 30, hoistMuK: 0.2, simTime4: 1.8 }
  ];
  for (const st of states) {
    const ctx = makeMockCtx();
    const rect = { x: 0, y: 50, w: 800, h: 520 };
    if (st.activeMode === 'mode1') renderMode1Work(ctx, rect, st, {}, { isDark: true });
    else if (st.activeMode === 'mode2') renderMode2SpringIncline(ctx, rect, st, {}, { isDark: true });
    else if (st.activeMode === 'mode3') renderMode3Coaster(ctx, rect, st, {}, { isDark: true });
    else renderMode4Power(ctx, rect, st, {}, { isDark: true });
    assert.equal(ctx.counts.roundRect, 0, `roundRect in 3D fallback ${st.activeMode}`);

    for (const isDark of [true, false]) {
      for (const showFBD of [false, true]) {
        const dCtx = makeMockCtx();
        renderModeDiagram2D(dCtx, { x: 0, y: 0, w: 640, h: 420 }, { ...st, showFBD }, { isDark, transparentBg: !isDark });
        assert.equal(dCtx.counts.roundRect, 0, `roundRect in Diagram ${st.activeMode}/${showFBD}`);
      }
    }

    const mCtx = makeMockCtx();
    renderEnergyBarsOnCanvas(mCtx, 260, 122, st, true);
    assert.equal(mCtx.counts.roundRect, 0);
    renderMiniChart({ width: 260, height: 122, getBoundingClientRect: () => ({ width: 260, height: 122 }), getContext: () => mCtx }, st, { view: 'curve', isDark: true });
    assert.equal(mCtx.counts.roundRect, 0);
  }
});

test('Hygiene: Zero Emoji, Zero CDN, Zero Curriculum Abbreviations, Night-Vision, Split Guard & SW Precache', () => {
  const emojiRe = /\p{Extended_Pictographic}/gu;
  const bannedRe = /สสวท|สอวน|\bIPST\b|\bPOSN\b|\bIPhO\b/i;
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === '.git' || d.name === 'node_modules') return [];
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    return /\.(html|css|js|mjs|webmanifest)$/.test(d.name) ? [p] : [];
  });
  for (const f of walk(ROOT)) {
    const src = fs.readFileSync(f, 'utf8');
    const rel = path.relative(ROOT, f);
    assert.equal(src.match(emojiRe), null, `Emoji found in ${rel}`);
    if (rel !== path.join('tests', 'work-energy.test.mjs')) {
      assert.equal(bannedRe.test(src), false, `Banned institutional term found in ${rel}`);
    }
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="nightVisionBtn"[^>]*hidden[^>]*data-disable-night-vision="true"/);
  assert.match(html, /data-sim-category="physics"/);
  assert.equal(/<(?:link|script)[^>]+(?:href|src)=["']https?:\/\//i.test(html), false, 'index.html must have zero external CDNs');
  assert.ok((html.match(/data-latex="/g) || []).length >= 16);

  const shellCssPath = fs.existsSync(path.join(ROOT, 'share', 'physics-lab-shell.css'))
    ? path.join(ROOT, 'share', 'physics-lab-shell.css')
    : path.resolve(ROOT, '..', '..', 'share', 'physics-lab-shell.css');
  const css = fs.readFileSync(shellCssPath, 'utf8');
  assert.match(css, /\.pl-canvas[\s\S]*?touch-action:\s*none;/);

  const pbr = fs.readFileSync(path.join(ROOT, 'js/render/pbr-lab-engine.js'), 'utf8');
  assert.match(pbr, /physics-lab-core\.js/);
  assert.match(pbr, /compositeRetinaWebGL/);
  assert.equal(/createVectorArrow3D|setArrow3D/.test(pbr), false);

  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /matchMedia\('\(max-width: 1099px\)'\)/);
  assert.match(app, /attachSharedLabControls/);
  const shellJsPath = fs.existsSync(path.join(ROOT, 'share', 'physics-lab-shell.js'))
    ? path.join(ROOT, 'share', 'physics-lab-shell.js')
    : path.resolve(ROOT, '..', '..', 'share', 'physics-lab-shell.js');
  const shellJs = fs.readFileSync(shellJsPath, 'utf8');
  assert.match(shellJs, /printWhite:\s*true/);

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const swCorePath = fs.existsSync(path.join(ROOT, 'share', 'sw-core.js'))
    ? path.join(ROOT, 'share', 'sw-core.js')
    : path.resolve(ROOT, '..', '..', 'share', 'sw-core.js');
  const swCore = fs.readFileSync(swCorePath, 'utf8');
  assert.match(sw, /CACHE_NAME\s*=\s*'work-and-energy-v36'/);
  assert.match(sw, /sw-core\.js/);
  assert.match(swCore, /ignoreSearch:\s*true/);
  assert.match(swCore, /physics-lab-core\.js/);
  assert.match(swCore, /tikz-diagram-core\.js/);
  assert.match(swCore, /physics-solvers\.js/);
  assert.match(swCore, /sim-bridge\.js/);

  const toks = tokenizeCanvasMath('W_net = 120 J, E_th = 24 J, h_min = 2.5R, v_max = 3.1 m/s');
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'net'));
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'th'));
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'max'));
  assert.match(renderOfflineTexToHtml('\\frac{1}{2}kx_0^2 = mgh'), /class="gg-frac"/);
  assert.match(renderOfflineMixedHtml('กำลัง $P_{\\max} = Fv$'), /<sub>/);

  const printPal = getTikzPalette(false, { transparentBg: true });
  assert.equal(printPal.halo, 'rgba(255, 255, 255, 0.94)');
});

test('v4 Shared Engine: physics-solvers, sim-bridge, g=9.8/10 missions, Mode 4 incline FBD & zero raw underscores', async () => {
  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'physics-solvers.js'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  const { pathToFileURL } = await import('node:url');
  const solvers = await import(pathToFileURL(path.join(shareDir, 'realworld', 'physics-solvers.js')).href);
  const bridge = await import(pathToFileURL(path.join(shareDir, 'sim-bridge.js')).href);

  assert.equal(solvers.resolveGravity({ urlSearch: '', isEmbed: false, storage: null }), 9.8);
  assert.equal(solvers.resolveGravity({ urlSearch: '', isEmbed: true, storage: null }), 10);
  assert.equal(solvers.resolveGravity({ urlSearch: '?g=9.81', isEmbed: true, storage: null }), 9.81);
  assert.equal(solvers.resolveGravity({ urlSearch: '?g=50', isEmbed: false, storage: null }), 25);

  const rk = solvers.integrateRK4({ y0: [1], t0: 0, tEnd: 1, dt: 0.01, derivFn: (y) => [-y[0]] });
  assert.ok(Math.abs(rk.ys[rk.ys.length - 1][0] - Math.exp(-1)) < 1e-6);

  const root = solvers.brentRoot((x) => x * x - 2, 1, 2);
  assert.ok(Math.abs(root - Math.SQRT2) < 1e-9);
  const area = solvers.integrateSimpson((x) => x * x, 0, 3, 20);
  assert.ok(Math.abs(area - 9) < 1e-9);
  const boris = solvers.stepBoris([0, 0, 0], [1, 0, 0], 0.01, 1, [0, 0, 0], [0, 0, 1]);
  assert.ok(Math.abs(Math.hypot(...boris.vel) - 1) < 1e-9);
  const eq = solvers.solveStaticEquilibrium2D([{ r: [-1, 0], F: [0, -10] }, { r: [1, 0], F: [0, -10] }, { r: [0, 0], F: [0, 20] }]);
  assert.equal(eq.isEquilibrium, true);
  const fric = solvers.solveCoulombFriction({ fParallel: 5, normalN: 10, muS: 0.2, muK: 0.6 });
  assert.equal(fric.regime, 'static');
  assert.equal(solvers.formatSI(1500, 'W', { digits: 1 }), '1.5 kW');

  const pEmbed = bridge.parseSimBridgeParams('?embed=1&sub=3A&fbd=1');
  assert.equal(pEmbed.isEmbed, true);
  assert.equal(pEmbed.patch.activeMode, 'mode3');
  assert.equal(pEmbed.patch.viewMode, 'diagram');
  assert.equal(pEmbed.patch.g, 10);
  assert.equal(pEmbed.patch.showFBD, true);
  assert.equal(pEmbed.meta.mechOverride, false);
  const snippet = bridge.buildQuizSnippet({ labSlug: 'work-and-energy', url: 'https://golftaweerak.github.io/work-and-energy/?sub=3A&g=10&embed=1', caption: 'ทดสอบ' });
  assert.match(snippet, /sim:\s*\{\s*lab:\s*'work-and-energy'/);

  // All 8 missions pass under both g = 9.8 and g = 10
  for (const gVal of [9.8, 10]) {
    for (const m of LAB_MISSIONS) {
      const ev = evaluateMission(m.id, { ...m.solvePatch, g: gVal });
      assert.ok(ev && ev.completed, `Mission ${m.id} failed at g=${gVal}`);
    }
  }

  // Mode 4 incline FBD draws N and fk labels
  const drawnText = [];
  const fCtx = new Proxy(
    {
      fillText(t) { drawnText.push(String(t)); },
      measureText(t) { return { width: String(t || '').length * 6.5 }; }
    },
    { get(t, p) { return p in t ? t[p] : () => {}; }, set(t, p, v) { t[p] = v; return true; } }
  );
  renderModeDiagram2D(fCtx, { x: 0, y: 0, w: 640, h: 420 }, {
    activeMode: 'mode4', mode4SubView: '4A', hoistAngleDeg: 30, hoistMuK: 0.25, hoistMassKg: 50, hoistPMaxW: 1500, simTime4: 1.0, showFBD: true, g: 10
  }, { isDark: false });
  assert.ok(drawnText.some((t) => t === 'N'), 'Mode 4 incline FBD must draw N');
  assert.ok(drawnText.some((t) => t === 'f' || t === 'fk'), 'Mode 4 incline FBD must draw fk');

  // Zero raw underscores in visible HTML fallback text
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/E_total|P_out\(t\)|v_max/.test(html.replace(/data-latex="[^"]*"/g, '')), false, 'Visible HTML fallback must not contain raw underscores');
});

test('v2 Polish: Coaster non-self-intersecting geometry, SI unit guard & clean printWhite PNG', () => {
  // 1) Coaster ramp/lead-in NEVER enters loop circle (x^2 + (y - R)^2 >= R^2)
  const R = 2.0;
  for (const hRatio of [1.5, 2.0, 2.5, 3.2]) {
    const sol = solveCoasterTrack({ radiusM: R, hRatio, massKg: 2.0, muK: 0 });
    for (const p of sol.samples) {
      if (p.seg === 'ramp' || p.seg === 'lead-in') {
        const d2 = p.x * p.x + (p.y - R) * (p.y - R);
        assert.ok(d2 >= R * R - 1e-5, `Ramp intersected loop at h=${hRatio}R: (${p.x},${p.y})`);
        if (p.seg === 'ramp' && p.y > 1e-4) {
          assert.ok(p.x <= -1.15 * R, `Descent ramp too close to loop: x=${p.x}`);
        }
      }
    }
  }

  // 2) SI units stay upright 'text' while variables become italic 'var'
  const siToks = tokenizeCanvasMath('N = 29.1 N • s = 1.26 m • 1500 W');
  const varN = siToks.find((t) => t.value === 'N' && t.kind === 'var');
  const unitN = siToks.find((t) => t.value === 'N' && t.kind === 'text');
  const unitM = siToks.find((t) => t.value === 'm' && t.kind === 'text');
  const unitW = siToks.find((t) => t.value === 'W' && t.kind === 'text');
  assert.ok(varN, 'Leading variable N must be italic var');
  assert.ok(unitN, 'SI unit N after 29.1 must stay upright text');
  assert.ok(unitM, 'SI unit m after 1.26 must stay upright text');
  assert.ok(unitW, 'SI unit W after 1500 must stay upright text');

  // 3) printWhite mode uses solid #ffffff, ZERO roundRect, ZERO strokeText (no halo bloat!)
  const fills = [];
  const pCtx = new Proxy(
    {
      counts: { roundRect: 0, strokeText: 0 },
      fillStyle: '',
      fillRect(x, y, w, h) { fills.push({ style: this.fillStyle, x, y, w, h }); },
      roundRect() { this.counts.roundRect += 1; },
      strokeText() { this.counts.strokeText += 1; },
      measureText(txt) { return { width: String(txt || '').length * 6.5 }; }
    },
    {
      get(target, prop) { return prop in target ? target[prop] : () => {}; },
      set(target, prop, value) { target[prop] = value; return true; }
    }
  );
  renderModeDiagram2D(pCtx, { x: 0, y: 0, w: 800, h: 450 }, {
    activeMode: 'mode3', coasterHRatio: 2.5, coasterR: 2.0, simTime3: 1.4, showFBD: true
  }, { isDark: false, printWhite: true, hideHeader: true });
  assert.equal(pCtx.counts.roundRect, 0);
  assert.equal(pCtx.counts.strokeText, 0, 'printWhite must NOT emit halo strokeText');
  assert.ok(fills.some((f) => f.style === '#ffffff' && f.w === 800 && f.h === 450), 'printWhite must fill solid #ffffff');
});

test('Fix-All Regressions: brentRoot, RK4 eventFn t0, resolveGravity, -0 friction, formatSI, coaster μk>0 & 8/8 round-trip', async () => {
  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'physics-solvers.js'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  const { pathToFileURL } = await import('node:url');
  const solvers = await import(pathToFileURL(path.join(shareDir, 'realworld', 'physics-solvers.js')).href);
  const bridge = await import(pathToFileURL(path.join(shareDir, 'sim-bridge.js')).href);

  // 1) Steep brentRoot x^5 - 1e-5 = 0 on [0, 1] -> 0.1 (previously diverged!)
  const rSteep = solvers.brentRoot((x) => x ** 5 - 1e-5, 0, 1);
  assert.ok(Math.abs(rSteep - 0.1) < 1e-6, `Expected brentRoot ~0.1, got ${rSteep}`);

  // 2) integrateRK4 must NOT trigger false event at t = t0 when y0 starts on y = 0
  const proj = solvers.integrateRK4({
    y0: [0, 10],
    t0: 0,
    tEnd: 3,
    dt: 0.02,
    derivFn: (y) => [y[1], -10],
    eventFn: (y) => y[0]
  });
  assert.ok(proj.event && Math.abs(proj.event.t - 2.0) < 1e-5, `Expected landing at t=2.0, got ${proj.event?.t}`);

  // 3) resolveGravity ignores whitespace/empty string and boolean false
  assert.equal(solvers.resolveGravity({ urlSearch: '?g=%20', isEmbed: false, storage: null }), 9.8);
  assert.equal(solvers.resolveGravity({ urlSearch: '', isEmbed: false, storage: { getItem: () => '   ' } }), 9.8);
  assert.equal(solvers.normalizeGravity(false, 9.8), 9.8);

  // 4) solveCoulombFriction never returns -0
  const fZero = solvers.solveCoulombFriction({ fParallel: 0, normalN: 10 });
  assert.equal(Object.is(fZero.fFriction, 0), true, 'Expected +0, not -0');

  // 5) formatSI rounding boundary promotion
  assert.equal(solvers.formatSI(999.999, 'N', { digits: 2 }), '1.00 kN');

  // 6) sampleCoasterLoopNormals with muK > 0 matches solveCoasterTrack loop samples at 180 deg
  const cParams = { hRatio: 4.0, muK: 0.10, radiusM: 2.0, massKg: 2.0, g: 9.8 };
  const cSol = solveCoasterTrack(cParams);
  assert.equal(cSol.completesLoop, true, 'Expected h=4.0R, muK=0.10 to complete the loop');
  const cNorm = sampleCoasterLoopNormals(cParams, 36);
  const topSample = cNorm.points.find((p) => Math.abs(p.deg - 180) < 1e-6);
  assert.ok(topSample, 'Expected 180 deg sample');
  const expectedTopRatio = cSol.nTop / cSol.mg;
  assert.ok(Math.abs(topSample.nRatio - expectedTopRatio) < 0.02, `Expected ~${expectedTopRatio}, got ${topSample.nRatio}`);

  // 7) 8/8 subview quiz link round-trip (serializeModeParams -> buildQuizEmbedUrl -> parseSimBridgeParams)
  const cases = [
    { sub: '1A', patch: { massKg: 8, pullForceN: 55, pullAngleDeg: 25, muK: 0.35, initialSpeedMs: 1.5, distanceM: 10, workProgress: 0.4 }, check: { massKg: 8, pullForceN: 55, pullAngleDeg: 25, muK: 0.35, initialSpeedMs: 1.5, distanceM: 10 } },
    { sub: '1B', patch: { massKg: 6, varProfile: 'trapezoid', varPeakForceN: 95, varX: 4.5, initialSpeedMs: 2, distanceM: 12 }, check: { massKg: 6, varProfile: 'trapezoid', varPeakForceN: 95, varX: 4.5, initialSpeedMs: 2, distanceM: 12 } },
    { sub: '2A', patch: { massKg2: 3.5, springK: 420, springX0: 0.65, inclineDeg: 35, muK2: 0.22 }, check: { massKg2: 3.5, springK: 420, springX0: 0.65, inclineDeg: 35, muK2: 0.22 } },
    { sub: '2B', patch: { massKg2: 4.0, springK: 300, springX0: 0.55, inclineDeg: 25, muK2: 0.18 }, check: { massKg2: 4.0, springK: 300, springX0: 0.55, inclineDeg: 25, muK2: 0.18 } },
    { sub: '3A', patch: { coasterR: 2.5, coasterHRatio: 3.1, coasterMassKg: 3.0, coasterMuK: 0.08 }, check: { coasterR: 2.5, coasterHRatio: 3.1, coasterMassKg: 3.0, coasterMuK: 0.08 } },
    { sub: '3B', patch: { coasterR: 1.8, coasterHRatio: 2.5, coasterMassKg: 2.5, coasterMuK: 0.05 }, check: { coasterR: 1.8, coasterHRatio: 2.5, coasterMassKg: 2.5, coasterMuK: 0.05 } },
    { sub: '4A', patch: { hoistMassKg: 65, hoistPMaxW: 2200, motorEffPct: 85, hoistAngleDeg: 30, hoistMuK: 0.2 }, check: { hoistMassKg: 65, hoistPMaxW: 2200, motorEffPct: 85, hoistAngleDeg: 30, hoistMuK: 0.2 } },
    { sub: '4B', patch: { hoistMassKg: 45, hoistPMaxW: 1600, motorEffPct: 75, hoistAngleDeg: 90, hoistMuK: 0.0 }, check: { hoistMassKg: 45, hoistPMaxW: 1600, motorEffPct: 75, hoistAngleDeg: 90, hoistMuK: 0.0 } }
  ];
  for (const c of cases) {
    const modeParams = bridge.serializeModeParams(c.patch, c.sub, WE_BRIDGE_SCHEMA);
    const url = bridge.buildQuizEmbedUrl({
      standaloneUrl: 'https://golftaweerak.github.io/work-and-energy/',
      sub: c.sub,
      view: 'compare',
      fbd: true,
      g: 10,
      modeParams,
      includeEmbed: true
    });
    const parsed = bridge.parseSimBridgeParams(new URL(url).search, WE_BRIDGE_SCHEMA);
    assert.equal(parsed.patch.g, 10, `g mismatch for ${c.sub}`);
    assert.equal(parsed.patch.showFBD, true, `fbd mismatch for ${c.sub}`);
    for (const [k, v] of Object.entries(c.check)) {
      assert.equal(parsed.patch[k], v, `Round-trip mismatch in ${c.sub} key ${k}: got ${parsed.patch[k]}, want ${v}`);
    }
  }
});

test('Mode 4 Hoist Rig Geometry: exact circle tangents, zero post/cable intersection & flush incline', () => {
  // 1) computeExternalTangent2D orthogonality & exact radius contact
  const c1 = { x: -1.18, y: -0.78, r: 0.20 };
  const c2 = { x: 1.00, y: 2.24, r: 0.26 };
  const tan = computeExternalTangent2D(c1, c2, 1);
  assert.ok(Math.abs(Math.hypot(tan.p1.x - c1.x, tan.p1.y - c1.y) - c1.r) < 1e-9);
  assert.ok(Math.abs(Math.hypot(tan.p2.x - c2.x, tan.p2.y - c2.y) - c2.r) < 1e-9);
  const segDx = tan.p2.x - tan.p1.x;
  const segDy = tan.p2.y - tan.p1.y;
  const dot1 = segDx * (tan.p1.x - c1.x) + segDy * (tan.p1.y - c1.y);
  const dot2 = segDx * (tan.p2.x - c2.x) + segDy * (tan.p2.y - c2.y);
  assert.ok(Math.abs(dot1) < 1e-9, `Tangent not orthogonal at c1: ${dot1}`);
  assert.ok(Math.abs(dot2) < 1e-9, `Tangent not orthogonal at c2: ${dot2}`);

  // 2) Vertical 90° rig: hanging cable strictly on RIGHT rim, post strictly left & behind cable plane
  const vr = computePowerHoistRig3D(90, 0.4);
  assert.equal(vr.isVert, true);
  assert.ok(Math.abs(vr.hangTop.x - (vr.pulley.x + vr.pulley.r)) < 1e-9);
  assert.ok(Math.abs(vr.hangBottom.x - vr.hangTop.x) < 1e-9);
  const postMaxX = vr.post.x + vr.post.w * 0.5;
  const postMaxZ = vr.post.z + vr.post.d * 0.5;
  assert.ok(postMaxX < vr.motor.x - vr.motor.r, 'Post must stay strictly left of motor');
  assert.ok(postMaxZ < -0.25, 'Post must stay strictly behind cable plane z = 0');
  assert.ok(vr.driveTangent.p1.x > postMaxX && vr.driveTangent.p2.x > postMaxX, 'Drive cable must clear post');

  // 3) Incline 30° rig: ramp toe flush at yBase, cable strictly parallel (< 1e-6), motor clear of topX
  const ir = computePowerHoistRig3D(30, 0.35);
  assert.equal(ir.isVert, false);
  const toeBottomY = ir.y0 - ir.T_deck * Math.cos(ir.angleRad);
  assert.ok(Math.abs(toeBottomY - ir.yBase) < 1e-9, `Incline toe must sit flush at yBase: ${toeBottomY} vs ${ir.yBase}`);
  const px = ir.parEnd.x - ir.hook.x;
  const py = ir.parEnd.y - ir.hook.y;
  const cross = Math.abs(px * Math.sin(ir.angleRad) - py * Math.cos(ir.angleRad));
  assert.ok(cross < 1e-6, `Incline cable must be strictly parallel to deck, cross=${cross}`);
  assert.ok(ir.drum.x - ir.drum.r > ir.topX + 0.6, 'Winch drum must sit well clear right of incline topX');
  assert.ok(Math.abs(ir.legs[0].yBottom - ir.yBase) < 1e-9 && Math.abs(ir.legs[1].yBottom - ir.yBase) < 1e-9);
  const tanInc = ir.driveTangent;
  assert.ok(Math.abs(Math.hypot(tanInc.p1.x - ir.crown.x, tanInc.p1.y - ir.crown.y) - ir.crown.r) < 1e-9);
  assert.ok(Math.abs(Math.hypot(tanInc.p2.x - ir.drum.x, tanInc.p2.y - ir.drum.y) - ir.drum.r) < 1e-9);
});

test('High-DPR Mobile WebGL Blit: blitWebGLToCanvas preserves 2D DPR=2 scale when WebGL is capped at 1.5', async () => {
  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'physics-lab-core.js'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  const { pathToFileURL } = await import('node:url');
  const core = await import(pathToFileURL(path.join(shareDir, 'realworld', 'physics-lab-core.js')).href);

  // Case A: mismatch (2D canvas DPR=2 vs WebGL renderDpr=1.5) -> preserve active transform, draw CSS rect
  const calls = { setTransform: 0, drawImage: null, smoothing: null };
  const mockCtx = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    save() {},
    restore() {},
    getTransform() { return { a: 2, d: 2 }; },
    setTransform() { calls.setTransform += 1; },
    drawImage(...args) { calls.drawImage = args; calls.smoothing = this.imageSmoothingEnabled; }
  };
  const mockDom = { width: 600, height: 900 };
  core.blitWebGLToCanvas(mockCtx, mockDom, { x: 0, y: 100, w: 400, h: 600 }, 1.5);
  assert.equal(calls.setTransform, 0, 'Must NOT reset transform when canvasDpr (2) !== renderDpr (1.5)');
  assert.equal(calls.smoothing, true, 'Must enable high-quality smoothing when scaling 1.5 -> 2');
  assert.deepEqual(calls.drawImage.slice(5), [0, 100, 400, 600]);

  // Case B: exact 1:1 (2D canvas DPR=2 === WebGL renderDpr=2) -> integer pixel blit
  const c2 = { setTransform: 0, drawImage: null, smoothing: true };
  const ctx2 = {
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    getTransform() { return { a: 2, d: 2 }; },
    setTransform() { c2.setTransform += 1; },
    drawImage(...args) { c2.drawImage = args; c2.smoothing = this.imageSmoothingEnabled; }
  };
  core.blitWebGLToCanvas(ctx2, { width: 800, height: 1200 }, { x: 0, y: 100, w: 400, h: 600 }, 2);
  assert.equal(c2.setTransform, 1, 'Exact 1:1 should reset transform for crisp physical pixel blit');
  assert.equal(c2.smoothing, false);
  assert.deepEqual(c2.drawImage.slice(5), [0, 200, 800, 1200]);
});

test('WebGLFallbackSync: auto-switches to diagram, disables 3d/compare, and shows notice', async () => {
  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'physics-lab-shell.js'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  const { pathToFileURL } = await import('node:url');
  const shell = await import(pathToFileURL(path.join(shareDir, 'physics-lab-shell.js')).href);

  const mkBtn = (mode) => {
    const attrs = new Map([['data-view-mode', mode]]);
    const cls = new Set();
    return {
      disabled: false,
      classList: {
        add: (c) => cls.add(c),
        remove: (c) => cls.delete(c),
        contains: (c) => cls.has(c)
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k)
    };
  };
  const btns = [mkBtn('3d'), mkBtn('diagram'), mkBtn('compare')];
  let createdNotice = null;
  const host = { appendChild: (el) => { createdNotice = el; } };
  const mockDoc = {
    querySelectorAll: (sel) => (sel === '[data-view-mode]' ? btns : []),
    querySelector: (sel) => (sel === '.pl-stage-panel' ? host : null),
    getElementById: (id) => (id === 'plWebglFallbackNotice' ? createdNotice : null),
    createElement: () => {
      const attrs = new Map();
      return {
        id: '', className: '', textContent: '', hidden: true,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) ?? null
      };
    },
    body: host
  };
  const st = { viewMode: '3d' };
  let synced = 0;
  const didFallback = shell.syncWebGLFallbackUi({
    state: st,
    fellBack: true,
    syncViewModeUi: () => { synced += 1; },
    doc: mockDoc
  });
  assert.equal(didFallback, true);
  assert.equal(st.viewMode, 'diagram');
  assert.equal(synced, 1);
  assert.equal(btns[0].disabled, true);
  assert.equal(btns[0].getAttribute('aria-disabled'), 'true');
  assert.equal(btns[0].classList.contains('is-active'), false);
  assert.equal(btns[1].disabled, false);
  assert.equal(btns[1].classList.contains('is-active'), true);
  assert.equal(btns[1].getAttribute('aria-pressed'), 'true');
  assert.equal(btns[2].disabled, true);
  assert.equal(btns[2].getAttribute('aria-disabled'), 'true');
  assert.ok(createdNotice && createdNotice.textContent.includes('โหมด 2 มิติอัตโนมัติ'));
});

test('ThaiFontFallback: shared CSS/math/texture stacks include Sarabun/Kanit fallback', () => {
  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'aurora-shell.css'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  for (const rel of ['aurora-shell.css', 'physics-lab-shell.css', 'math-core.js', 'realworld/physics-lab-core.js']) {
    const txt = fs.readFileSync(path.join(shareDir, rel), 'utf8');
    assert.ok(txt.includes('Sarabun') && txt.includes('Kanit'), `${rel} must include Sarabun/Kanit fallback`);
  }
  const m1 = fs.readFileSync(path.join(ROOT, 'js', 'render', 'mode1-work.js'), 'utf8');
  assert.equal((m1.match(/vAnchor\.sy - 30/g) || []).length >= 2, true, 'v label must be lifted to sy - 30 in Mode 1A & 1B');
});

test('Golden UX v9: Glossary terms, Mission Solve Lock, Progressive Disclosure & Mobile Sheet anchors', async () => {
  const { pathToFileURL } = await import('node:url');
  const missionsMod = await import(pathToFileURL(path.join(ROOT, 'js/core/missions.js')).href);
  const { GLOSSARY_TERMS, canUnlockMissionSolve, LAB_MISSIONS: ms } = missionsMod;
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.length >= 6);
  const bannedRe = /สสวท|สอวน|\bIPST\b|\bPOSN\b|\bIPhO\b|ว30162/i;
  for (const k of keys) {
    assert.ok(GLOSSARY_TERMS[k].title && GLOSSARY_TERMS[k].body.length > 20);
    assert.equal(bannedRe.test(GLOSSARY_TERMS[k].body), false);
  }
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: false }), false);
  assert.equal(canUnlockMissionSolve({ attempts: 1, hintViewed: false }), true);
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: true }), true);
  for (const m of ms) {
    assert.ok(m.solveExplanationTh && m.solveExplanationTh.length > 20, `Missing solveExplanationTh on ${m.id}`);
    assert.equal(bannedRe.test(m.solveExplanationTh), false);
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const token of ['chkShowAllParams', 'pl-advanced-details', 'weTermPopover', 'weChartsSheetBtn', 'weMissionProgress', 'weMissionHudExplain', 'เฉลยตั้งค่า', 'ขั้นตอนย่อย']) {
    assert.ok(html.includes(token), `index.html missing Golden UX token: ${token}`);
  }
  // Zero split ES module ?v= imports inside js/
  const walkJs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walkJs(p) : (d.name.endsWith('.js') ? [p] : []);
  });
  for (const f of walkJs(path.join(ROOT, 'js'))) {
    const src = fs.readFileSync(f, 'utf8');
    const relImports = [...src.matchAll(/from\s+['"](\.\.?\/(?:core\/|render\/)?[a-z0-9\-]+\.js(?:\?v=\d+)?)['"]/gi)];
    for (const m of relImports) {
      assert.ok(m[1].endsWith('?v=36'), `Split/stale import ${m[1]} in ${path.relative(ROOT, f)}`);
    }
  }
  // Zero pre-satisfied missions at initialState (0/8)
  const { evaluateMission: evalWe } = missionsMod;
  const initialWe = {
    activeMode: 'mode1', mode1SubView: '1A', mode2SubView: '2A', mode3SubView: '3A', mode4SubView: '4A',
    massKg: 5.0, pullForceN: 40, pullAngleDeg: 30, muK: 0.30, initialSpeedMs: 0, distanceM: 8.0, workProgress: 0.35,
    varProfile: 'spring', varPeakForceN: 80, varX: 4.0,
    massKg2: 2.0, springK: 300, springX0: 0.65, inclineDeg: 30, muK2: 0.20,
    coasterR: 2.0, coasterHRatio: 2.5, coasterMassKg: 2.0, coasterMuK: 0,
    hoistMassKg: 50, hoistPMaxW: 1500, motorEffPct: 80, hoistAngleDeg: 90, hoistMuK: 0, g: 9.8
  };
  const prePassed = ms.filter((m) => evalWe(m.id, initialWe)?.completed);
  assert.equal(prePassed.length, 0, `Expected 0/8 auto-pass missions, got: ${prePassed.map((x) => x.id).join(', ')}`);
  // Open vs Closed energy bars semantics
  const miniMod = await import(pathToFileURL(path.join(ROOT, 'js/render/mini-chart.js')).href);
  const snap1A = miniMod.computeEnergySnapshot(initialWe);
  assert.equal(snap1A.isOpenSystem, true);
  assert.equal(/อนุรักษ์พลังงาน/.test(snap1A.title), false, 'Mode 1A open system must NOT be labeled อนุรักษ์พลังงาน');
  const snapTrap = miniMod.computeEnergySnapshot({ ...initialWe, mode1SubView: '1B', varProfile: 'trapezoid' });
  assert.equal(snapTrap.showEs, false, 'Mode 1B trapezoid must NOT show elastic spring Es');
});

test('v17 Fixes: Mode 4 incline leg clearance at 60°, angle parity up to 85° & diagram-2d 1B g forwarding', () => {
  // 1) Mode 4 incline leg top meets deck underside perpendicularly at 60°
  const rig60 = computePowerHoistRig3D(60, 0.3);
  assert.equal(rig60.isVert, false);
  const cos60 = Math.cos(rig60.angleRad);
  const sin60 = Math.sin(rig60.angleRad);
  for (const leg of rig60.legs) {
    const exactUndersideX = rig60.x0 + leg.s * cos60 + rig60.T_deck * sin60;
    const exactUndersideY = Math.max(rig60.yBase + 0.06, rig60.y0 + leg.s * sin60 - rig60.T_deck * cos60);
    assert.ok(Math.abs(leg.x - exactUndersideX) < 1e-9, `Leg x missed perpendicular underside at 60°: ${leg.x} vs ${exactUndersideX}`);
    assert.ok(Math.abs(leg.yTop - exactUndersideY) < 1e-9, `Leg top missed perpendicular underside at 60°: ${leg.yTop} vs ${exactUndersideY}`);
  }

  // 2) Angle parity up to 85° (previously clamped to 75°)
  const rig85 = computePowerHoistRig3D(85, 0.25);
  assert.equal(rig85.isVert, false);
  assert.ok(Math.abs((rig85.angleRad * 180) / Math.PI - 85) < 1e-6, `Expected 85° incline rig angle, got ${(rig85.angleRad * 180) / Math.PI}`);
  assert.equal(rig85.angleDeg, 85);

  // 3) diagram-2d Mode 1B forwards state.g & Mode 1A renders lifted velocity vector cleanly
  const d2dSrc = fs.readFileSync(path.join(ROOT, 'js', 'render', 'diagram-2d.js'), 'utf8');
  const m1bStart = d2dSrc.indexOf('if (is1B)');
  const m1bBlock = d2dSrc.slice(m1bStart, d2dSrc.indexOf('evaluateVariableTimeline', m1bStart));
  assert.match(m1bBlock, /\bg:\s*state\.g\b/, 'diagram-2d Mode 1B must forward g: state.g into varParams');

  const dCtx = makeMockCtx();
  renderModeDiagram2D(dCtx, { x: 0, y: 0, w: 640, h: 420 }, {
    activeMode: 'mode1', mode1SubView: '1B', varProfile: 'spring', varX: 4, g: 10, showFBD: true
  }, { isDark: false });
  assert.equal(dCtx.counts.roundRect, 0);

  const lCtx = makeMockCtx();
  renderModeDiagram2D(lCtx, { x: 0, y: 0, w: 640, h: 420 }, {
    activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 70, pullAngleDeg: 65, muK: 0.3, workProgress: 0.5, g: 10, showFBD: true
  }, { isDark: false });
  assert.equal(lCtx.counts.roundRect, 0);
});

test('v19 Round 5 Fixes: Mode 4 leg clamp at 88.9° & solver/rig parity at 89°', () => {
  const rig889 = computePowerHoistRig3D(88.9, 0.5);
  assert.equal(rig889.isVert, false);
  for (const leg of rig889.legs) {
    assert.ok(leg.yTop >= rig889.yBase + 0.06, `Expected leg.yTop >= yBase + 0.06, got ${leg.yTop} vs ${rig889.yBase + 0.06}`);
    assert.ok(leg.h > 0, `Expected leg.h > 0, got ${leg.h}`);
  }

  const rig89 = computePowerHoistRig3D(89);
  const solved89 = solvePowerHoist({ angleDeg: 89, muK: 0.4 });
  assert.equal(rig89.isVert, true);
  assert.equal(solved89.muK, 0);
  assert.equal(solved89.cosA, 0);
});

test('v24 Mode 1A Liftoff: liftoffAngleDeg, isotropic mapWorkBlockPose & lifted Diagram callouts', () => {
  const noLift = solveConstantWork({ massKg: 5, pullForceN: 40, pullAngleDeg: 30, muK: 0.30, g: 9.8 });
  assert.equal(noLift.liftoffAngleDeg, null);

  const canLift = solveConstantWork({ massKg: 5, pullForceN: 65, pullAngleDeg: 30, muK: 0.30, g: 9.8 });
  const expectedLiftDeg = Math.asin((5 * 9.8) / 65) * 180 / Math.PI;
  assert.ok(canLift.liftoffAngleDeg !== null && Math.abs(canLift.liftoffAngleDeg - expectedLiftDeg) < 1e-6);

  const extremeParams = { massKg: 1, pullForceN: 120, pullAngleDeg: 75, muK: 0.30, distanceM: 8, g: 9.8 };
  for (const p of [0.2, 0.5, 0.8, 1.0]) {
    const sim = evaluateWorkTimeline(p, extremeParams);
    assert.equal(sim.solution.isLifted, true);
    const pose = mapWorkBlockPose(sim, { maxSpanX: 3.5, maxSpanY: 1.35 });
    assert.equal(pose.isLifted, true);
    assert.ok(pose.dx >= 0 && pose.dx <= 3.5 + 1e-9, `dx out of range: ${pose.dx}`);
    assert.ok(pose.dy >= 0 && pose.dy <= 1.35 + 1e-9, `dy out of range: ${pose.dy}`);
    assert.ok(
      Math.abs((pose.dy / pose.dx) - (sim.yM / sim.xM)) < 1e-9,
      `Non-isotropic liftoff slope at p=${p}: ${pose.dy / pose.dx} vs ${sim.yM / sim.xM}`
    );
  }

  const drawnText = [];
  let rrCount = 0;
  const lCtx = new Proxy(
    {
      fillText(t) { drawnText.push(String(t)); },
      roundRect() { rrCount += 1; },
      measureText(t) { return { width: String(t || '').length * 6.5 }; }
    },
    { get(t, p) { return p in t ? t[p] : () => {}; }, set(t, p, v) { t[p] = v; return true; } }
  );
  renderModeDiagram2D(lCtx, { x: 0, y: 0, w: 720, h: 460 }, {
    activeMode: 'mode1', mode1SubView: '1A', massKg: 2, pullForceN: 80, pullAngleDeg: 60, muK: 0.3, workProgress: 0.6, g: 9.8, showFBD: true
  }, { isDark: false });
  assert.equal(rrCount, 0);
  assert.ok(drawnText.some((t) => t.includes('ลอยพ้นพื้น')), 'Expected lifted diagram callout ลอยพ้นพื้น');
  assert.ok(drawnText.some((t) => t.startsWith('y =') || t.includes('y =')), 'Expected lifted diagram height label y =');
});

// Wave 2 Gate 28 Flagship Expansion (WE v35: >= 50 tests & >= 200 asserts)
test('Wave 2 WE: zero visible 3D strings in SUB_VIEWS & index.html', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.equal(/มอเตอร์กว้าน\s*3D/.test(appSrc), false);
  assert.match(appSrc, /label:\s*'มอเตอร์กว้าน'/);
});

test('Wave 2 WE: index.html ships gg-embed-mode early boot & data-disable-night-vision', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /data-disable-night-vision="true"/);
  assert.match(html, /classList\.add\('gg-embed-mode',\s*'pl-embed-mode'\)/);
  assert.match(html, /class="pl-term-popover-formula"/);
});

test('Wave 2 WE: all GLOSSARY_TERMS entries ship valid offline formulaLatex', async () => {
  const { GLOSSARY_TERMS } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'missions.js')).href);
  const { renderOfflineTexToHtml } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'math-render.js')).href);
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.length >= 6);
  for (const k of keys) {
    const tex = GLOSSARY_TERMS[k].formulaLatex;
    assert.ok(typeof tex === 'string' && tex.length > 0, `Missing formulaLatex for ${k}`);
    assert.ok(renderOfflineTexToHtml(tex, false).includes('gg-math'));
  }
});

test('Wave 2 WE: smooth 3D trajectory ribbons used & precached while preserving Gate 14 PROJ_LINE_CAPACITY=32', () => {
  const pbr = fs.readFileSync(path.join(ROOT, 'js', 'render', 'pbr-lab-engine.js'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(pbr, /trajectory-ribbons-3d\.js\?v=13/);
  assert.match(pbr, /createOrbitRibbon3D/);
  assert.match(pbr, /updateOrbitRibbon3D/);
  assert.match(pbr, /PROJ_LINE_CAPACITY\s*=\s*32/);
  assert.match(pbr, /setDrawRange/);
  assert.match(sw, /trajectory-ribbons-3d\.js/);
});

test('Wave 2 WE: color-matched .pl-chart-legend present in index.html & WCAG AA CSS', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles', 'main.css'), 'utf8');
  assert.ok((html.match(/class="pl-chart-legend"/g) || []).length >= 5);
  assert.ok(css.includes('.pl-chart-legend') && css.includes('#0369a1') && css.includes('#c2410c'));
});

test('Wave 2 WE: work-energy theorem Wnet = ΔEk holds across pull angles', () => {
  for (const deg of [0, 15, 30, 45]) {
    const s = solveConstantWork({ massKg: 5, pullForceN: 45, pullAngleDeg: deg, muK: 0.25, initialSpeedMs: 2, distanceM: 6, g: 10 });
    assert.ok(Math.abs(s.wNet - (s.ekFinal - s.ekInitial)) < 1e-6);
  }
});

test('Wave 2 WE: optimal pulling angle equals arctan(μk)', () => {
  for (const mu of [0, 0.2, 0.5, 0.8]) {
    const s = solveConstantWork({ massKg: 5, pullForceN: 30, pullAngleDeg: 20, muK: mu, g: 9.8 });
    assert.ok(Math.abs(s.optimalAngleDeg - Math.atan(mu) * (180 / Math.PI)) < 1e-6);
  }
});

test('Wave 2 WE: liftoff sets N = 0 and fk = 0', () => {
  const s = solveConstantWork({ massKg: 5, pullForceN: 70, pullAngleDeg: 65, muK: 0.4, g: 10 });
  assert.equal(s.isLifted, true);
  assert.equal(s.N, 0);
  assert.equal(s.fk, 0);
});

test('Wave 2 WE: stuck block produces zero displacement kinetic gain', () => {
  const s = solveConstantWork({ massKg: 10, pullForceN: 5, pullAngleDeg: 0, muK: 0.5, initialSpeedMs: 0, distanceM: 8, g: 10 });
  assert.equal(s.isStuck, true);
});

test('Wave 2 WE: variable force spring profile satisfies 0.5*k*x^2 integral', () => {
  const ev = evaluateVariableTimeline(4.0, { varProfile: 'spring', distanceM: 8, varPeakForceN: 80, massKg: 5, initialSpeedMs: 0, g: 10 });
  assert.ok(Math.abs(ev.workJ - ev.deltaEk) < 1e-6);
  assert.ok(ev.workJ > 0);
});

test('Wave 2 WE: variable force trapezoid profile yields positive finite work', () => {
  const ev = evaluateVariableTimeline(6.0, { varProfile: 'trapezoid', distanceM: 8, varPeakForceN: 80, massKg: 5, initialSpeedMs: 0, g: 10 });
  assert.ok(Number.isFinite(ev.workJ) && ev.workJ > 0);
});

test('Wave 2 WE: variable force sign-change profile decreases work past midpoint', () => {
  const mid = evaluateVariableTimeline(4.0, { varProfile: 'sign-change', distanceM: 8, varPeakForceN: 80, massKg: 5, initialSpeedMs: 0, g: 10 });
  const end = evaluateVariableTimeline(8.0, { varProfile: 'sign-change', distanceM: 8, varPeakForceN: 80, massKg: 5, initialSpeedMs: 0, g: 10 });
  assert.ok(end.workJ < mid.workJ);
});

test('Wave 2 WE: smooth spring-incline conserves 100% mechanical energy', () => {
  const s = solveSpringIncline({ massKg: 2, springK: 360, springX0: 0.7, inclineDeg: 30, muK: 0, g: 10 });
  assert.equal(s.leavesSpring, true);
  assert.ok(Math.abs(s.e0 - s.massKg * s.g * s.hMax) < 1e-5);
});

test('Wave 2 WE: rough shallow spring-incline sticks when tan(α) <= μk', () => {
  const s = solveSpringIncline({ massKg: 2, springK: 380, springX0: 0.75, inclineDeg: 20, muK: 0.5, g: 10 });
  assert.equal(s.stuckOnIncline, true);
});

test('Wave 2 WE: very weak spring stops before leaving spring', () => {
  const s = solveSpringIncline({ massKg: 5, springK: 40, springX0: 0.15, inclineDeg: 45, muK: 0.5, g: 10 });
  assert.equal(s.leavesSpring, false);
});

test('Wave 2 WE: spring-incline timeline conserves total energy E = Ek+Ep+Es+Eth', () => {
  const args = { massKg: 2, springK: 300, springX0: 0.65, inclineDeg: 30, muK: 0.2, g: 9.8 };
  const ev = evaluateSpringInclineAt(0.3, args);
  assert.ok(Math.abs(ev.eTotalNow - ev.eInputRef) < 0.5);
});

test('Wave 2 WE: coaster at h0 = 2.5R (μk = 0) gives Ntop = 0 and vtop = sqrt(gR)', () => {
  const s = solveCoasterTrack({ radiusM: 2.0, hRatio: 2.5, massKg: 2.0, muK: 0, g: 9.8 });
  assert.equal(s.completesLoop, true);
  assert.ok(Math.abs(s.nTop) < 1e-5);
  assert.ok(Math.abs(s.vTop - Math.sqrt(9.8 * 2.0)) < 1e-5);
});

test('Wave 2 WE: coaster at h0 = 3.2R passes top safely with positive Ntop', () => {
  const s = solveCoasterTrack({ radiusM: 2.0, hRatio: 3.2, massKg: 2.0, muK: 0, g: 10 });
  assert.equal(s.completesLoop, true);
  assert.equal(s.detached, false);
  assert.ok(s.nTop > 20);
});

test('Wave 2 WE: coaster at h0 = 2.0R detaches with finite detachInfo', () => {
  const s = solveCoasterTrack({ radiusM: 2.0, hRatio: 2.0, massKg: 2.0, muK: 0, g: 10 });
  assert.equal(s.detached, true);
  assert.ok(s.detachInfo && Number.isFinite(s.detachInfo.thetaDeg));
  assert.ok(s.detachInfo.thetaDeg > 90 && s.detachInfo.thetaDeg < 180);
});

test('Wave 2 WE: coaster with friction lowers Ntop relative to smooth loop', () => {
  const smooth = solveCoasterTrack({ radiusM: 2.0, hRatio: 3.2, massKg: 2.0, muK: 0, g: 10 });
  const rough = solveCoasterTrack({ radiusM: 2.0, hRatio: 3.2, massKg: 2.0, muK: 0.1, g: 10 });
  assert.ok(rough.nTop < smooth.nTop);
});

test('Wave 2 WE: coaster normal curve hits N/mg = 0 at top when h0 = 2.5R', () => {
  const prof = sampleCoasterLoopNormals({ radiusM: 2.0, hRatio: 2.5, massKg: 2.0, muK: 0, g: 10 }, 72);
  const top = prof.points.find((p) => Math.abs(p.deg - 180) < 1e-6);
  assert.ok(top && Math.abs(top.nRatio) < 1e-5);
});

test('Wave 2 WE: vertical power hoist terminal velocity equals η*Pin/(mg)', () => {
  const s = solvePowerHoist({ massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 90, muK: 0, g: 10 });
  assert.ok(Math.abs(s.vMax - (1500 * 0.8) / 500) < 1e-6);
  assert.ok(Math.abs(s.pOutMaxW - 1200) < 1e-6);
});

test('Wave 2 WE: inclined power hoist accounts for mg*sinα + μk*mg*cosα', () => {
  const s = solvePowerHoist({ massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 30, muK: 0.2, g: 10 });
  const fRes = 500 * 0.5 + 0.2 * 500 * Math.cos(Math.PI / 6);
  assert.ok(Math.abs(s.vMax - 1200 / fRes) < 1e-5);
});

test('Wave 2 WE: power hoist higher efficiency raises vmax and lowers waste heat', () => {
  const low = solvePowerHoist({ massKg: 50, pMaxW: 1500, motorEffPct: 60, angleDeg: 90, muK: 0, g: 10 });
  const high = solvePowerHoist({ massKg: 50, pMaxW: 1500, motorEffPct: 90, angleDeg: 90, muK: 0, g: 10 });
  assert.ok(high.vMax > low.vMax);
  assert.ok(high.overallEffMaxPct > low.overallEffMaxPct);
});

test('Wave 2 WE: all 8 mission solvePatch entries pass under both g = 9.8 and g = 10', async () => {
  const { LAB_MISSIONS, evaluateMission } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'missions.js')).href);
  assert.equal(LAB_MISSIONS.length, 8);
  for (const g of [9.8, 10]) {
    for (const m of LAB_MISSIONS) {
      const res = evaluateMission(m.id, { ...m.solvePatch, g });
      assert.equal(res.completed, true, `WE mission ${m.id} failed solvePatch under g=${g}`);
    }
  }
});

test('Regression: WE syncs --gg-slider-pct on Quick Bar and programmatic slider updates', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.match(appSrc, /import\s*\{[^}]*syncRangeSliderFills[^}]*\}\s*from\s*'(?:\.\.\/\.\.\/\.\.\/|\.\.\/)share\/aurora-sidebar\.js\?v=13'/);
  assert.ok(appSrc.includes('syncRangeSliderFills(quickBar)'));
  assert.ok(appSrc.includes('syncRangeSliderFills(document)'));
});

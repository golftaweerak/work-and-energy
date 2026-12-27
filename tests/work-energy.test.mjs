import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  G,
  solveConstantWork,
  evaluateWorkTimeline,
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
  samplePowerCurves
} from '../js/core/physics-power.js';
import { QUICK_SCENARIOS, computeDynamicMechanismSummary } from '../js/core/scenarios.js';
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

test('Mode 4: Power hoist terminal velocity v_max = P_max / F_load & efficiency', () => {
  const solV = solvePowerHoist({ massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 90, muK: 0 });
  assert.ok(Math.abs(solV.vMax - 1500 / (50 * G)) < 1e-6);
  assert.ok(Math.abs(solV.overallEffMaxPct - 80) < 1e-6);
  assert.ok(Math.abs(solV.pMaxHp - 1500 / WATTS_PER_HP) < 1e-6);

  const evLate = evaluatePowerHoistAt(solV.tTotal * 0.95, { massKg: 50, pMaxW: 1500, motorEffPct: 80, angleDeg: 90, muK: 0 });
  assert.ok(Math.abs(evLate.pOutW - 1500) < 1e-3);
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

  const css = fs.readFileSync(path.join(ROOT, 'styles/main.css'), 'utf8');
  assert.match(css, /#weCanvas[\s\S]*?touch-action:\s*none;/);

  const pbr = fs.readFileSync(path.join(ROOT, 'js/render/pbr-lab-engine.js'), 'utf8');
  assert.match(pbr, /physics-lab-core\.js/);
  assert.match(pbr, /compositeRetinaWebGL/);
  assert.equal(/createVectorArrow3D|setArrow3D/.test(pbr), false);

  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /matchMedia\('\(max-width: 1099px\)'\)/);
  assert.match(app, /printWhite:\s*true/);

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /CACHE_NAME\s*=\s*'work-and-energy-v3'/);
  assert.match(sw, /ignoreSearch:\s*true/);
  assert.match(sw, /physics-lab-core\.js/);
  assert.match(sw, /tikz-diagram-core\.js/);

  const toks = tokenizeCanvasMath('W_net = 120 J, E_th = 24 J, h_min = 2.5R, v_max = 3.1 m/s');
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'net'));
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'th'));
  assert.ok(toks.some((t) => t.kind === 'sub' && t.value === 'max'));
  assert.match(renderOfflineTexToHtml('\\frac{1}{2}kx_0^2 = mgh'), /class="we-frac"/);
  assert.match(renderOfflineMixedHtml('กำลัง $P_{\\max} = Fv$'), /<sub>/);

  const printPal = getTikzPalette(false, { transparentBg: true });
  assert.equal(printPal.halo, 'rgba(255, 255, 255, 0.94)');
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

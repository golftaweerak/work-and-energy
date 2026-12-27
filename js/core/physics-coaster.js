/**
 * Pure Physics Engine — Mode 3: Roller Coaster Track & Critical Loop-the-Loop (2.5R)
 * Zero DOM / Canvas imports. Analytical exact loop dynamics + true parabolic
 * projectile detachment whenever N <= 0 on the upper half of the loop!
 *
 * Track Geometry (2D vertical plane):
 *   - Cosine entry ramp: x ∈ [-2.6R, 0], y(u) = h0 * (1 + cos(πu)) / 2
 *   - Circular loop: center (0, R), radius R, θ ∈ [0, 2π]
 *     x(θ) = R sin θ, y(θ) = R(1 - cos θ)
 *   - Exit straightaway: x ∈ [0, 2.4R], y = 0
 *
 * Critical frictionless height:
 *   h_min = 2.5R  ⇒  v_top = √(gR),  N_top = 0
 */

import { G_DEFAULT, clampNum, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=10';

export const G = G_DEFAULT;
const clamp = (v, lo, hi) => clampNum(v, lo, hi, lo);

export const COASTER_PRESETS = {
  'below-critical': { id: 'below-critical', hRatio: 2.0, muK: 0, labelTh: 'ต่ำกว่าวิกฤต h = 2.0R (หลุดโค้ง)' },
  critical: { id: 'critical', hRatio: 2.5, muK: 0, labelTh: 'ค่าวิกฤตพอดี h = 2.5R (N = 0)' },
  safe: { id: 'safe', hRatio: 3.2, muK: 0, labelTh: 'ปลอดภัย h = 3.2R' }
};

export const RAMP_START_RATIO = -3.4;
export const RAMP_FLAT_RATIO = -1.25;
export const EXIT_END_RATIO = 1.8;

function buildRampArc(h0, R, n = 96) {
  const xStart = RAMP_START_RATIO * R;
  const xFlat = RAMP_FLAT_RATIO * R;
  const L = xFlat - xStart;
  const pts = [];
  let s = 0;

  // C1-smooth cosine descent strictly outside the loop circle (x <= -1.25R)
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const x = xStart + L * u;
    const y = h0 * 0.5 * (1 + Math.cos(Math.PI * u));
    const dxdu = L;
    const dydu = -h0 * 0.5 * Math.PI * Math.sin(Math.PI * u);
    const tLen = Math.hypot(dxdu, dydu) || 1;
    if (i > 0) {
      s += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    }
    pts.push({
      s, x, y,
      tx: dxdu / tLen,
      ty: dydu / tLen,
      nx: -dydu / tLen,
      ny: dxdu / tLen,
      seg: 'ramp',
      theta: 0
    });
  }

  // Horizontal lead-in segment y = 0 from x = -1.25R to x = 0 (C1 join to loop bottom)
  const leadSteps = 24;
  for (let i = 1; i <= leadSteps; i += 1) {
    const x = xFlat + (0 - xFlat) * (i / leadSteps);
    s += Math.hypot(x - pts[pts.length - 1].x, 0 - pts[pts.length - 1].y);
    pts.push({
      s, x, y: 0,
      tx: 1, ty: 0,
      nx: 0, ny: 1,
      seg: 'lead-in',
      theta: 0
    });
  }
  return pts;
}

export function solveCoasterTrack(params = {}) {
  const R = clamp(Number(params.radiusM) || 2.0, 1.0, 4.0);
  const hRatio = clamp(Number(params.hRatio ?? 2.5), 0.6, 4.2);
  const m = Math.max(0.5, Number(params.massKg) || 2.0);
  const muK = clamp(Number(params.muK ?? 0), 0, 0.25);

  const g = normalizeGravity(params.g, G_DEFAULT);
  const h0 = hRatio * R;
  const mg = m * g;
  const e0 = mg * h0;
  const hCritical = 2.5 * R;
  const vTopCritical = Math.sqrt(g * R);

  const rampPts = buildRampArc(h0, R, 96);
  const rampLen = rampPts[rampPts.length - 1].s;
  const loopLen = 2 * Math.PI * R;
  const exitLen = EXIT_END_RATIO * R;

  // Build full arc-length profile with exact frictionless formulas OR fine 400-step integration when μ_k > 0
  const samples = [];
  let eth = 0;
  let detached = false;
  let detachInfo = null;
  let turnedBack = false;
  let turnBackAngle = 0;
  let nTop = NaN;
  let vTop = 0;

  const pushSample = (s, x, y, tx, ty, nx, ny, seg, theta, v, N, eTherm) => {
    samples.push({
      s, x, y, tx, ty, nx, ny, seg, theta, v, N, eTherm,
      ek: 0.5 * m * v * v,
      ep: mg * y
    });
  };

  // 1) Ramp
  for (let i = 0; i < rampPts.length; i += 1) {
    const p = rampPts[i];
    let v2 = 2 * g * Math.max(0, h0 - p.y) - (2 * eth) / m;
    const v = Math.sqrt(Math.max(0, v2));
    // Approximate curvature for ramp normal force (gentle cosine)
    const nVal = Math.max(0, mg * p.ny);
    if (i > 0 && muK > 0) {
      const ds = p.s - rampPts[i - 1].s;
      eth += muK * nVal * ds;
    }
    pushSample(p.s, p.x, p.y, p.tx, p.ty, p.nx, p.ny, p.seg, 0, v, nVal, eth);
  }

  // 2) Circular loop (240 steps)
  const loopSteps = 240;
  let tCur = 0;
  let tAtLoopTop = 0;
  const dtLoopStep = [];

  for (let i = 1; i <= loopSteps; i += 1) {
    const theta = (i / loopSteps) * Math.PI * 2;
    const prevTheta = ((i - 1) / loopSteps) * Math.PI * 2;
    const ds = (theta - prevTheta) * R;
    const s = rampLen + theta * R;
    const x = R * Math.sin(theta);
    const y = R * (1 - Math.cos(theta));
    const tx = Math.cos(theta);
    const ty = Math.sin(theta);
    // Inward radial normal points toward center (0, R)
    const nx = -Math.sin(theta);
    const ny = Math.cos(theta);

    let v2;
    let N;
    if (muK === 0) {
      v2 = 2 * g * (h0 - y);
      // Exact: N(θ) = mg(2 h0/R - 2 + 3 cos θ)
      N = mg * (2 * hRatio - 2 + 3 * Math.cos(theta));
    } else {
      v2 = 2 * g * (h0 - y) - (2 * eth) / m;
      N = mg * Math.cos(theta) + (m * Math.max(0, v2)) / R;
    }

    // Check turn-around on lower half (θ <= π/2) when v^2 <= 0
    if (theta <= Math.PI * 0.5 + 1e-4 && v2 <= 1e-6) {
      turnedBack = true;
      turnBackAngle = prevTheta;
      break;
    }

    // Check detachment on upper half (π/2 < θ < 3π/2) when N < 0 (exact critical h=2.5R has N_top=0 and completes loop!)
    if (theta > Math.PI * 0.5 && theta < Math.PI * 1.5 && N < -1e-5) {
      if (muK === 0 && hRatio > 1.0 && hRatio < 2.5) {
        // Exact analytical detachment point!
        const cosTd = clamp((2 - 2 * hRatio) / 3, -1, 0);
        const thetaD = Math.acos(cosTd);
        const xd = R * Math.sin(thetaD);
        const yd = R * (1 - cosTd);
        const vd = Math.sqrt(Math.max(0, g * R * (-cosTd)));
        const txd = Math.cos(thetaD);
        const tyd = Math.sin(thetaD);
        const tFall = (vd * tyd + Math.sqrt((vd * tyd) ** 2 + 2 * g * Math.max(0, yd))) / g;
        detached = true;
        detachInfo = {
          thetaD,
          thetaDeg: (thetaD * 180) / Math.PI,
          x: xd,
          y: yd,
          v: vd,
          vx: vd * txd,
          vy: vd * tyd,
          tx: txd,
          ty: tyd,
          s: rampLen + thetaD * R,
          eTherm: eth,
          tFall
        };
        pushSample(detachInfo.s, xd, yd, txd, tyd, -Math.sin(thetaD), cosTd, 'loop', thetaD, vd, 0, eth);
        break;
      } else {
        const v = Math.sqrt(Math.max(0, v2));
        const tFall = (v * ty + Math.sqrt((v * ty) ** 2 + 2 * g * Math.max(0, y))) / g;
        detached = true;
        detachInfo = {
          thetaD: theta,
          thetaDeg: (theta * 180) / Math.PI,
          x, y, v,
          vx: v * tx,
          vy: v * ty,
          tx, ty,
          s, eTherm: eth, tFall
        };
        pushSample(s, x, y, tx, ty, nx, ny, 'loop', theta, v, 0, eth);
        break;
      }
    }

    const v = Math.sqrt(Math.max(0, v2));
    if (muK > 0) eth += muK * Math.max(0, N) * ds;
    if (Math.abs(theta - Math.PI) < (Math.PI / loopSteps) * 0.6) {
      nTop = Math.max(0, N);
      vTop = v;
    }
    pushSample(s, x, y, tx, ty, nx, ny, 'loop', theta, v, Math.max(0, N), eth);
  }

  // Exact frictionless values at top if completes loop
  if (!detached && !turnedBack && muK === 0) {
    nTop = Math.max(0, mg * (2 * hRatio - 5));
    vTop = Math.sqrt(Math.max(0, 2 * g * (h0 - 2 * R)));
  }

  // 3) Exit straightaway if loop completed
  if (!detached && !turnedBack) {
    const exitSteps = 32;
    const sLoopEnd = rampLen + loopLen;
    for (let i = 1; i <= exitSteps; i += 1) {
      const frac = i / exitSteps;
      const x = frac * exitLen;
      const s = sLoopEnd + x;
      const v2 = Math.max(0, 2 * g * h0 - (2 * eth) / m);
      const v = Math.sqrt(v2);
      if (muK > 0) eth += muK * mg * (exitLen / exitSteps);
      pushSample(s, x, 0, 1, 0, 0, 1, 'exit', Math.PI * 2, v, mg, eth);
    }
  }

  // Compute cumulative exact time t(s) using average segment speed
  const times = new Array(samples.length).fill(0);
  tCur = 0;
  let topIdx = -1;
  let bestTopDiff = Infinity;
  for (let i = 1; i < samples.length; i += 1) {
    const ds = Math.max(0, samples[i].s - samples[i - 1].s);
    const vAvg = Math.max(0.35, 0.5 * (samples[i].v + samples[i - 1].v));
    tCur += ds / vAvg;
    times[i] = tCur;
    if (samples[i].seg === 'loop') {
      const d = Math.abs(samples[i].theta - Math.PI);
      if (d < bestTopDiff) {
        bestTopDiff = d;
        topIdx = i;
      }
    }
  }

  const tTrackEnd = tCur;
  tAtLoopTop = detached
    ? tTrackEnd + Math.min(0.18, (detachInfo?.tFall ?? 0.5) * 0.25)
    : (topIdx >= 0 ? times[topIdx] : tTrackEnd * 0.5);

  const tTotal = detached
    ? tTrackEnd + (detachInfo?.tFall ?? 0.6)
    : (turnedBack ? tTrackEnd * 2 : tTrackEnd);

  const completesLoop = !detached && !turnedBack;
  const nBottom = mg * (2 * hRatio + 1);
  const vBottom = Math.sqrt(Math.max(0, 2 * g * h0));

  return {
    R, hRatio, h0, hCritical, massKg: m, muK, g, mg, e0,
    vTopCritical,
    vBottom,
    nBottom,
    vTop: completesLoop ? vTop : 0,
    nTop: completesLoop ? nTop : 0,
    completesLoop,
    detached,
    turnedBack,
    turnBackAngle,
    detachInfo,
    rampLen,
    loopLen,
    exitLen,
    samples,
    times,
    tTrackEnd,
    tAtLoopTop,
    tTotal,
    loopPeriodSec: Math.max(1.8, tTotal + 0.45),
    dtLoopStep
  };
}

export function evaluateCoasterAt(tSec = 0, params = {}) {
  const sol = solveCoasterTrack(params);
  const tRaw = Math.max(0, Number(tSec) || 0);
  const t = Math.min(tRaw, sol.tTotal);

  // Turned back on lower ascending loop
  if (sol.turnedBack && t > sol.tTrackEnd) {
    const tRev = Math.max(0, sol.tTrackEnd - (t - sol.tTrackEnd));
    return sampleAtTime(sol, tRev, t, 'rollback');
  }

  // Parabolic free-fall projectile after detachment (N === 0!)
  if (sol.detached && t > sol.tTrackEnd && sol.detachInfo) {
    const d = sol.detachInfo;
    const tau = Math.min(d.tFall, t - sol.tTrackEnd);
    const x = d.x + d.vx * tau;
    const y = Math.max(0, d.y + d.vy * tau - 0.5 * sol.g * tau * tau);
    const vx = d.vx;
    const vy = d.vy - sol.g * tau;
    const v = Math.hypot(vx, vy);
    const vNorm = v > 1e-6 ? v : 1;
    const ek = 0.5 * sol.massKg * v * v;
    const ep = sol.mg * y;
    return {
      solution: sol,
      tSec: t,
      x, y,
      vx, vy,
      vMs: v,
      tx: vx / vNorm,
      ty: vy / vNorm,
      nx: -vy / vNorm,
      ny: vx / vNorm,
      theta: d.thetaD,
      N: 0,
      mg: sol.mg,
      seg: 'projectile',
      phase: 'detached',
      ekNow: ek,
      epNow: ep,
      esNow: 0,
      eThermalNow: d.eTherm,
      eTotalNow: ek + ep + d.eTherm,
      eInputRef: sol.e0
    };
  }

  return sampleAtTime(sol, t, t, null);
}

function sampleAtTime(sol, tLookup, tDisplay, forcePhase) {
  const { samples, times } = sol;
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < tLookup) lo = mid + 1;
    else hi = mid;
  }
  const idx = Math.max(1, lo);
  const s0 = samples[idx - 1];
  const s1 = samples[idx];
  const span = Math.max(1e-6, times[idx] - times[idx - 1]);
  const a = clamp((tLookup - times[idx - 1]) / span, 0, 1);

  const lerp = (u, v) => u + (v - u) * a;
  const x = lerp(s0.x, s1.x);
  const y = lerp(s0.y, s1.y);
  const tx = lerp(s0.tx, s1.tx);
  const ty = lerp(s0.ty, s1.ty);
  const tL = Math.hypot(tx, ty) || 1;
  const nx = lerp(s0.nx, s1.nx);
  const ny = lerp(s0.ny, s1.ny);
  const nL = Math.hypot(nx, ny) || 1;
  const v = lerp(s0.v, s1.v);
  const N = Math.max(0, lerp(s0.N, s1.N));
  const eTherm = lerp(s0.eTherm, s1.eTherm);
  const ek = 0.5 * sol.massKg * v * v;
  const ep = sol.mg * y;
  const seg = a < 0.5 ? s0.seg : s1.seg;

  return {
    solution: sol,
    tSec: tDisplay,
    x, y,
    vx: (tx / tL) * v,
    vy: (ty / tL) * v,
    vMs: v,
    tx: tx / tL,
    ty: ty / tL,
    nx: nx / nL,
    ny: ny / nL,
    theta: lerp(s0.theta, s1.theta),
    N,
    mg: sol.mg,
    seg,
    phase: forcePhase || seg,
    ekNow: ek,
    epNow: ep,
    esNow: 0,
    eThermalNow: eTherm,
    eTotalNow: ek + ep + eTherm,
    eInputRef: sol.e0
  };
}

export function sampleCoasterLoopNormals(params = {}, steps = 72) {
  const sol = solveCoasterTrack(params);
  const points = [];
  const loopSamples = sol.muK > 0 ? sol.samples.filter((s) => s.seg === 'loop') : [];
  const lastLoop = loopSamples.length > 0 ? loopSamples[loopSamples.length - 1] : null;
  const lastNRatio = lastLoop ? (lastLoop.N / Math.max(1e-9, sol.mg)) : (2 * sol.hRatio - 2 + 3);

  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * Math.PI * 2;
    const deg = (theta * 180) / Math.PI;
    let nRatio;
    if (sol.muK === 0 || loopSamples.length < 2) {
      nRatio = 2 * sol.hRatio - 2 + 3 * Math.cos(theta);
    } else if (theta <= lastLoop.theta + 1e-6) {
      let lo = 0;
      let hi = loopSamples.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (loopSamples[mid].theta <= theta) lo = mid;
        else hi = mid;
      }
      const a = loopSamples[lo];
      const b = loopSamples[hi];
      const span = Math.max(1e-9, b.theta - a.theta);
      const frac = Math.max(0, Math.min(1, (theta - a.theta) / span));
      nRatio = ((a.N + (b.N - a.N) * frac) / Math.max(1e-9, sol.mg));
    } else {
      nRatio = lastNRatio + 3 * (Math.cos(theta) - Math.cos(lastLoop.theta)) - 2 * sol.muK * (theta - lastLoop.theta);
    }
    points.push({ deg, theta, nRatio, nClamped: Math.max(0, nRatio) });
  }
  return { points, sol };
}

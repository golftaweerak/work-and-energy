/**
 * Pure Physics Engine — Mode 1: Work of Constant Angled Force & Variable Force F(x)
 * Zero DOM / Canvas imports. Analytical exact calculations.
 *
 * Mode 1A: Pull block of mass m with force F at angle θ across rough table (μ_k)
 *   - N = max(0, mg - F sin θ), lifted when F sin θ >= mg
 *   - W_F = F s cos θ, W_f = -f_k s, W_net = ΔE_k = 1/2 m (v^2 - u^2)
 *   - Optimal pulling angle θ_opt = arctan(μ_k)
 *
 * Mode 1B: Variable force F(x) along frictionless rail x ∈ [0, L]
 *   - Exact closed-form antiderivative Φ(x): W_{x1→x2} = Φ(x2) - Φ(x1) ≡ ΔE_k
 */

import { G_DEFAULT, DEG2RAD, RAD2DEG, clampNum, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=11';

export const G = G_DEFAULT;
const clamp = (v, lo, hi) => clampNum(v, lo, hi, lo);

export const VARIABLE_PROFILES = {
  spring: {
    id: 'spring',
    labelTh: 'แรงสปริงเชิงเส้น F(x) = k(L − x)',
    shortTh: 'สปริงเชิงเส้น'
  },
  trapezoid: {
    id: 'trapezoid',
    labelTh: 'โปรไฟล์คางหมู (เร่ง → คงที่ → ผ่อน)',
    shortTh: 'คางหมู'
  },
  'sign-change': {
    id: 'sign-change',
    labelTh: 'แรงเปลี่ยนทิศ (งานบวก → งานลบ)',
    shortTh: 'งานบวก/ลบ'
  }
};

export function solveConstantWork(params = {}) {
  const m = Math.max(0.5, Number(params.massKg) || 5.0);
  const F = Math.max(0, Number(params.pullForceN) || 40);
  const thetaDeg = clamp(Number(params.pullAngleDeg ?? 30), 0, 85);
  const thetaRad = thetaDeg * DEG2RAD;
  const muK = clamp(Number(params.muK ?? 0.30), 0, 1.0);
  const u = Math.max(0, Number(params.initialSpeedMs ?? 0));
  const targetDist = Math.max(0.5, Number(params.distanceM) || 8.0);

  const g = normalizeGravity(params.g, G_DEFAULT);
  const mg = m * g;
  const Fx = F * Math.cos(thetaRad);
  const Fy = F * Math.sin(thetaRad);
  const isLifted = Fy >= mg - 1e-9;
  const N = isLifted ? 0 : Math.max(0, mg - Fy);
  const fkMax = muK * N;

  const optimalAngleDeg = Math.atan(muK) * RAD2DEG;
  const liftoffAngleDeg = F > mg + 1e-9 ? Math.asin(clamp(mg / F, 0, 1)) * RAD2DEG : null;
  const ekInitial = 0.5 * m * u * u;

  if (isLifted) {
    const ax = Fx / m;
    const ay = (Fy - mg) / m;
    // Track up to targetDist horizontally (or 2.4 s max if Fx ≈ 0)
    let tTotal = 1.6;
    if (ax > 1e-6) {
      tTotal = (-u + Math.sqrt(u * u + 2 * ax * targetDist)) / ax;
    } else if (u > 1e-6) {
      tTotal = targetDist / u;
    }
    tTotal = clamp(tTotal, 0.25, 3.0);
    const sEffX = u * tTotal + 0.5 * ax * tTotal * tTotal;
    const deltaY = 0.5 * ay * tTotal * tTotal;
    const vx = u + ax * tTotal;
    const vy = ay * tTotal;
    const vFinal = Math.hypot(vx, vy);
    const wf = Fx * sEffX + Fy * deltaY;
    const wGravity = -mg * deltaY;
    const wNet = wf + wGravity;
    const ekFinal = 0.5 * m * vFinal * vFinal;
    return {
      massKg: m,
      pullForceN: F,
      pullAngleDeg: thetaDeg,
      muK,
      g,
      u,
      targetDist,
      mg,
      Fx,
      Fy,
      N: 0,
      fk: 0,
      fNet: Fx,
      ax,
      ay,
      isLifted: true,
      isStuck: false,
      sEff: sEffX,
      deltaY,
      tTotal,
      vxFinal: vx,
      vyFinal: vy,
      vFinal,
      wForce: wf,
      wFriction: 0,
      wGravity,
      eThermal: 0,
      wNet,
      ekInitial,
      ekFinal,
      deltaEk: ekFinal - ekInitial,
      optimalAngleDeg,
      liftoffAngleDeg
    };
  }

  // On surface (not lifted)
  const isStuck = u <= 1e-9 && Fx <= fkMax + 1e-9;
  if (isStuck) {
    return {
      massKg: m,
      pullForceN: F,
      pullAngleDeg: thetaDeg,
      muK,
      g,
      u: 0,
      targetDist,
      mg,
      Fx,
      Fy,
      N,
      fk: Fx,
      fNet: 0,
      ax: 0,
      ay: 0,
      isLifted: false,
      isStuck: true,
      sEff: 0,
      deltaY: 0,
      tTotal: 2.0,
      vxFinal: 0,
      vyFinal: 0,
      vFinal: 0,
      wForce: 0,
      wFriction: 0,
      wGravity: 0,
      eThermal: 0,
      wNet: 0,
      ekInitial: 0,
      ekFinal: 0,
      deltaEk: 0,
      optimalAngleDeg,
      liftoffAngleDeg
    };
  }

  const fk = fkMax;
  const fNet = Fx - fk;
  const ax = fNet / m;
  let sEff = targetDist;
  let stoppedEarly = false;
  if (ax < -1e-9) {
    const sStop = (u * u) / (2 * Math.abs(ax));
    if (sStop < targetDist) {
      sEff = sStop;
      stoppedEarly = true;
    }
  }

  let tTotal = 2.0;
  if (Math.abs(ax) < 1e-9) {
    tTotal = u > 1e-9 ? sEff / u : 2.0;
  } else if (stoppedEarly) {
    tTotal = u / Math.abs(ax);
  } else {
    const disc = Math.max(0, u * u + 2 * ax * sEff);
    tTotal = (-u + Math.sqrt(disc)) / ax;
  }
  tTotal = Math.max(1e-4, tTotal);

  const vFinal = stoppedEarly ? 0 : Math.sqrt(Math.max(0, u * u + 2 * ax * sEff));
  const wForce = Fx * sEff;
  const wFriction = -fk * sEff;
  const eThermal = fk * sEff;
  const wNet = wForce + wFriction;
  const ekFinal = 0.5 * m * vFinal * vFinal;

  return {
    massKg: m,
    pullForceN: F,
    pullAngleDeg: thetaDeg,
    muK,
    g,
    u,
    targetDist,
    mg,
    Fx,
    Fy,
    N,
    fk,
    fNet,
    ax,
    ay: 0,
    isLifted: false,
    isStuck: false,
    stoppedEarly,
    sEff,
    deltaY: 0,
    tTotal,
    vxFinal: vFinal,
    vyFinal: 0,
    vFinal,
    wForce,
    wFriction,
    wGravity: 0,
    eThermal,
    wNet,
    ekInitial,
    ekFinal,
    deltaEk: ekFinal - ekInitial,
    optimalAngleDeg,
    liftoffAngleDeg
  };
}

/**
 * Pure isotropic trajectory mapper for Mode 1A (zero DOM/Canvas/Three.js imports).
 * Uses a single uniform scale so lifted trajectories (dx, dy) NEVER flatten against
 * an artificial Y ceiling while still staying inside [0, maxSpanX] x [0, maxSpanY].
 */
export function mapWorkBlockPose(simData, { maxSpanX = 3.5, maxSpanY = 1.35 } = {}) {
  const sol = simData?.solution || {};
  if (!sol.isLifted) {
    const target = Math.max(1, sol.targetDist || 8);
    const scale = maxSpanX / target;
    const dx = clamp((simData?.xM || 0) / target, 0, 1) * maxSpanX;
    return { dx, dy: 0, scale, isLifted: false };
  }
  const maxX = Math.max(1, sol.targetDist || 8, sol.sEff || 0);
  const scaleX = maxSpanX / maxX;
  const scaleY = (sol.deltaY || 0) > 1e-6 ? maxSpanY / sol.deltaY : scaleX;
  const scale = Math.min(scaleX, scaleY);
  const dx = Math.max(0, simData?.xM || 0) * scale;
  const dy = Math.max(0, simData?.yM || 0) * scale;
  return { dx, dy, scale, isLifted: true };
}

export function evaluateWorkTimeline(progress = 0, params = {}) {
  const sol = solveConstantWork(params);
  const p = clamp(Number(progress) || 0, 0, 1);
  const tSec = p * sol.tTotal;

  if (sol.isStuck) {
    return {
      solution: sol,
      progress: p,
      tSec,
      xM: 0,
      yM: 0,
      vx: 0,
      vy: 0,
      vMs: 0,
      ekNow: 0,
      epNow: 0,
      eThermalNow: 0,
      wForceNow: 0,
      wFrictionNow: 0,
      wNetNow: 0,
      eTotalNow: 0,
      eInputRef: Math.max(1, sol.mg * 0.5),
      phase: 'stuck'
    };
  }

  const xM = sol.u * tSec + 0.5 * sol.ax * tSec * tSec;
  const yM = sol.isLifted ? 0.5 * sol.ay * tSec * tSec : 0;
  const vx = Math.max(0, sol.u + sol.ax * tSec);
  const vy = sol.isLifted ? sol.ay * tSec : 0;
  const vMs = Math.hypot(vx, vy);

  const ekNow = 0.5 * sol.massKg * vMs * vMs;
  const epNow = sol.isLifted ? sol.mg * yM : 0;
  const eThermalNow = sol.fk * xM;
  const wForceNow = sol.Fx * xM + (sol.isLifted ? sol.Fy * yM : 0);
  const wFrictionNow = -eThermalNow;
  const wNetNow = ekNow - sol.ekInitial;
  const eInputRef = Math.max(1e-6, sol.ekInitial + Math.max(0, sol.wForce));

  return {
    solution: sol,
    progress: p,
    tSec,
    xM,
    yM,
    vx,
    vy,
    vMs,
    ekNow,
    epNow,
    eThermalNow,
    wForceNow,
    wFrictionNow,
    wNetNow,
    eTotalNow: ekNow + epNow + eThermalNow,
    eInputRef,
    phase: sol.isLifted ? 'lifted' : (p >= 0.999 && sol.stoppedEarly ? 'stopped' : 'sliding')
  };
}

// =========================================================================
// MODE 1B: VARIABLE FORCE F(x) WITH EXACT ANALYTICAL INTEGRAL ∫ F(x) dx
// =========================================================================

function resolveVarParams(params = {}) {
  const profile = Object.prototype.hasOwnProperty.call(VARIABLE_PROFILES, params.varProfile)
    ? params.varProfile
    : 'spring';
  const L = Math.max(2, Number(params.distanceM) || 8.0);
  const peakF = Math.max(10, Number(params.varPeakForceN) || 80);
  const massKg = Math.max(0.5, Number(params.massKg) || 5.0);
  const u = Math.max(0, Number(params.initialSpeedMs ?? 0));
  const xStart = clamp(Number(params.varX1 ?? 0), 0, L - 0.5);
  return { profile, L, peakF, massKg, u, xStart };
}

export function evaluateVariableForceAt(x, params = {}) {
  const { profile, L, peakF } = resolveVarParams(params);
  const xc = clamp(Number(x) || 0, 0, L);

  if (profile === 'spring') {
    const kEff = peakF / L;
    return kEff * (L - xc);
  }
  if (profile === 'trapezoid') {
    const a = 0.25 * L;
    const b = 0.70 * L;
    if (xc <= a) return peakF * (xc / a);
    if (xc <= b) return peakF;
    return peakF * ((L - xc) / (L - b));
  }
  // 'sign-change': F(x) = peakF * (1 - 1.5 x / L), crosses 0 at x = 2L/3
  return peakF * (1 - (1.5 * xc) / L);
}

/**
 * Closed-form antiderivative Φ(x) such that Φ(0) = 0 and Φ'(x) = F(x).
 */
function variableAntiderivative(x, params = {}) {
  const { profile, L, peakF } = resolveVarParams(params);
  const xc = clamp(Number(x) || 0, 0, L);

  if (profile === 'spring') {
    const kEff = peakF / L;
    return kEff * (L * xc - 0.5 * xc * xc);
  }
  if (profile === 'trapezoid') {
    const a = 0.25 * L;
    const b = 0.70 * L;
    if (xc <= a) {
      return 0.5 * (peakF / a) * xc * xc;
    }
    const area1 = 0.5 * peakF * a;
    if (xc <= b) {
      return area1 + peakF * (xc - a);
    }
    const area2 = area1 + peakF * (b - a);
    const rem = xc - b;
    const fAtX = peakF * ((L - xc) / (L - b));
    return area2 + 0.5 * (peakF + fAtX) * rem;
  }
  // 'sign-change': ∫ peakF * (1 - 1.5 x / L) dx
  return peakF * (xc - (0.75 * xc * xc) / L);
}

export function integrateVariableWork(x1, x2, params = {}) {
  const { L } = resolveVarParams(params);
  const a = clamp(Number(x1) || 0, 0, L);
  const b = clamp(Number(x2) || 0, 0, L);
  return variableAntiderivative(b, params) - variableAntiderivative(a, params);
}

export function sampleVariableForceCurve(params = {}, steps = 96) {
  const vp = resolveVarParams(params);
  const points = [];
  let minF = 0;
  let maxF = 0;
  for (let i = 0; i <= steps; i += 1) {
    const x = (i / steps) * vp.L;
    const f = evaluateVariableForceAt(x, params);
    if (f < minF) minF = f;
    if (f > maxF) maxF = f;
    points.push({ x, f });
  }
  const totalWork = integrateVariableWork(0, vp.L, params);
  return { points, minF, maxF, totalWork, L: vp.L, profile: vp.profile };
}

export function evaluateVariableTimeline(xCur, params = {}) {
  const vp = resolveVarParams(params);
  const x = clamp(Number(xCur) || 0, vp.xStart, vp.L);
  const fNow = evaluateVariableForceAt(x, params);
  const workJ = integrateVariableWork(vp.xStart, x, params);
  const ekInitial = 0.5 * vp.massKg * vp.u * vp.u;
  const ekNow = Math.max(0, ekInitial + workJ);
  const vMs = Math.sqrt((2 * ekNow) / vp.massKg);
  const totalPossible = Math.max(1e-6, ekInitial + Math.max(1, integrateVariableWork(vp.xStart, vp.profile === 'sign-change' ? (2 * vp.L) / 3 : vp.L, params)));
  const eSpringLeft = vp.profile === 'spring'
    ? Math.max(0, integrateVariableWork(x, vp.L, params))
    : 0;

  return {
    profile: vp.profile,
    L: vp.L,
    massKg: vp.massKg,
    u: vp.u,
    x1: vp.xStart,
    x,
    fNow,
    workJ,
    deltaEk: ekNow - ekInitial,
    ekInitial,
    ekNow,
    eSpringLeft,
    eTotalNow: ekNow + eSpringLeft,
    eInputRef: vp.profile === 'spring' ? Math.max(1e-6, ekInitial + integrateVariableWork(vp.xStart, vp.L, params)) : totalPossible,
    vMs,
    N: vp.massKg * normalizeGravity(params.g, G_DEFAULT),
    mg: vp.massKg * normalizeGravity(params.g, G_DEFAULT),
    g: normalizeGravity(params.g, G_DEFAULT)
  };
}

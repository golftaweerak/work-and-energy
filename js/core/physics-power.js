/**
 * Pure Physics Engine — Mode 4: Mechanical Power & Winch Hoist Efficiency
 * Zero DOM / Canvas imports. Analytical 2-phase dynamics:
 *   Phase 1: Torque-limited acceleration (T_max = 1.6 F_load)
 *   Phase 2: Power-limited ascent P_out(t) = T(t) * v(t) ≡ η·P_in -> v approaches v_max = η·P_in / F_load
 */

import { G_DEFAULT, PHYS_CONST, DEG2RAD, clampNum, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=11';

export const G = G_DEFAULT;
export const WATTS_PER_HP = PHYS_CONST.WATTS_PER_HP;
const clamp = (v, lo, hi) => clampNum(v, lo, hi, lo);

export const HOIST_PRESETS = {
  vertical: { id: 'vertical', angleDeg: 90, muK: 0, labelTh: 'ยกแนวดิ่ง 90°' },
  incline: { id: 'incline', angleDeg: 30, muK: 0.20, labelTh: 'ดึงขึ้นพื้นเอียง 30°' }
};

export function solvePowerHoist(params = {}) {
  const m = Math.max(1, Number(params.massKg) || 50);
  const pInMax = Math.max(100, Number(params.pMaxW) || 1500);
  const effPct = clamp(Number(params.motorEffPct ?? 80), 30, 100);
  const eta = effPct / 100;
  const pMax = pInMax * eta; // Mechanical output power P_out,max = η · P_in
  const angleDeg = clamp(Number(params.angleDeg ?? 90), 15, 90);
  const angleRad = angleDeg * DEG2RAD;
  const muK = angleDeg >= 89 ? 0 : clamp(Number(params.muK ?? 0.20), 0, 0.8);
  const distM = clamp(Number(params.distanceM ?? 10), 4, 20);

  const g = normalizeGravity(params.g, G_DEFAULT);
  const sinA = Math.sin(angleRad);
  const cosA = angleDeg >= 89 ? 0 : Math.cos(angleRad);
  const mg = m * g;
  const N = mg * cosA;
  const fk = muK * N;
  const fLoad = mg * sinA + fk;

  const vMax = pMax / fLoad;
  const tMax = 1.6 * fLoad;
  const a0 = (tMax - fLoad) / m; // 0.6 * fLoad / m
  const v1 = vMax / 1.6;
  const t1 = v1 / a0;
  const s1 = 0.5 * a0 * t1 * t1;
  const wCable1 = tMax * s1;

  // Phase 2 exact time-from-velocity: t(v) = t1 + (m * vMax / fLoad) * (ln((vMax - v1)/(vMax - v)) - (v - v1)/vMax)
  const tauP = (m * vMax) / fLoad;
  const tFromV = (v) => {
    const vc = clamp(v, v1, vMax * 0.999999);
    return t1 + tauP * (Math.log((vMax - v1) / (vMax - vc)) - (vc - v1) / vMax);
  };

  // Compute exact duration to travel distM (or 6 s min)
  const sFromV = (v) => {
    const tt = tFromV(v);
    const wCable = wCable1 + pMax * (tt - t1);
    return (wCable - 0.5 * m * v * v) / fLoad;
  };

  let tTotal;
  if (distM <= s1) {
    tTotal = Math.sqrt((2 * distM) / a0);
  } else {
    let lo = v1;
    let hi = vMax * 0.99995;
    for (let i = 0; i < 48; i += 1) {
      const mid = 0.5 * (lo + hi);
      if (sFromV(mid) < distM) lo = mid;
      else hi = mid;
    }
    tTotal = tFromV(0.5 * (lo + hi));
  }
  tTotal = clamp(tTotal, 1.2, 20);

  const wUsefulMax = mg * distM * sinA;
  const eRampHeatMax = fk * distM;
  const pInputMaxW = pInMax;
  const overallEffMaxPct = ((mg * sinA) / fLoad) * effPct;

  return {
    massKg: m,
    pMaxW: pMax,
    pOutMaxW: pMax,
    pMaxHp: pMax / WATTS_PER_HP,
    pInputMaxW,
    motorEffPct: effPct,
    eta,
    angleDeg,
    angleRad,
    sinA,
    cosA,
    muK,
    distM,
    g,
    mg,
    N,
    fk,
    fLoad,
    vMax,
    tMax,
    a0,
    v1,
    t1,
    s1,
    wCable1,
    tauP,
    tTotal,
    wUsefulMax,
    eRampHeatMax,
    overallEffMaxPct
  };
}

export function evaluatePowerHoistAt(tSec = 0, params = {}) {
  const sol = solvePowerHoist(params);
  const t = clamp(Number(tSec) || 0, 0, sol.tTotal);

  let s;
  let v;
  let T;
  let pOut;
  let wCable;
  let phase;

  if (t <= sol.t1) {
    v = sol.a0 * t;
    s = 0.5 * sol.a0 * t * t;
    T = sol.tMax;
    pOut = T * v;
    wCable = sol.tMax * s;
    phase = 'torque-limit';
  } else {
    // Invert t(v) via 48-step bisection
    let lo = sol.v1;
    let hi = sol.vMax * 0.999995;
    for (let i = 0; i < 48; i += 1) {
      const mid = 0.5 * (lo + hi);
      const tm = sol.t1 + sol.tauP * (Math.log((sol.vMax - sol.v1) / (sol.vMax - mid)) - (mid - sol.v1) / sol.vMax);
      if (tm < t) lo = mid;
      else hi = mid;
    }
    v = 0.5 * (lo + hi);
    wCable = sol.wCable1 + sol.pMaxW * (t - sol.t1);
    s = Math.max(sol.s1, (wCable - 0.5 * sol.massKg * v * v) / sol.fLoad);
    T = sol.pMaxW / Math.max(1e-6, v);
    pOut = sol.pMaxW;
    phase = v >= sol.vMax * 0.97 ? 'terminal-speed' : 'power-limit';
  }

  const h = s * sol.sinA;
  const pIn = pOut / sol.eta;
  const eIn = wCable / sol.eta;
  const eMotorLoss = Math.max(0, eIn - wCable);
  const eRampHeat = sol.fk * s;
  const epNow = sol.mg * h;
  const ekNow = 0.5 * sol.massKg * v * v;
  const eThermalNow = eMotorLoss + eRampHeat;
  const etaOverallPct = eIn > 1e-6 ? (epNow / eIn) * 100 : sol.overallEffMaxPct;

  return {
    solution: sol,
    tSec: t,
    sM: s,
    hM: h,
    vMs: v,
    T,
    N: sol.N,
    mg: sol.mg,
    fk: sol.fk,
    pOutW: pOut,
    pInW: pIn,
    pOutHp: pOut / WATTS_PER_HP,
    wCableJ: wCable,
    eInJ: eIn,
    eMotorLossJ: eMotorLoss,
    eRampHeatJ: eRampHeat,
    ekNow,
    epNow,
    esNow: 0,
    eThermalNow,
    eTotalNow: ekNow + epNow + eThermalNow,
    eInputRef: Math.max(1, eIn),
    etaOverallPct,
    phase
  };
}

export function samplePowerCurves(params = {}, steps = 72) {
  const sol = solvePowerHoist(params);
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * sol.tTotal;
    const ev = evaluatePowerHoistAt(t, params);
    points.push({
      t,
      v: ev.vMs,
      pOut: ev.pOutW,
      pIn: ev.pInW,
      T: ev.T
    });
  }
  return { points, sol };
}

/**
 * Exact external common tangent between two coplanar circles c1, c2 ({ x, y, r }).
 * In 3D Y-up coordinates, side = +1 picks the upper tangent when c2.x > c1.x.
 * In 2D Canvas Y-down coordinates, side = -1 picks the upper tangent when c2.x > c1.x.
 */
export function computeExternalTangent2D(c1, c2, side = 1) {
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  const safeD = Math.max(1e-6, d);
  const ux = dx / safeD;
  const uy = dy / safeD;
  const vx = -uy;
  const vy = ux;
  const cosB = clamp((c1.r - c2.r) / safeD, -1, 1);
  const sinB = Math.sqrt(Math.max(0, 1 - cosB * cosB));
  const nx = ux * cosB + side * vx * sinB;
  const ny = uy * cosB + side * vy * sinB;
  const p1 = { x: c1.x + c1.r * nx, y: c1.y + c1.r * ny };
  const p2 = { x: c2.x + c2.r * nx, y: c2.y + c2.r * ny };
  return {
    p1,
    p2,
    nx,
    ny,
    angle: Math.atan2(ny, nx),
    length: Math.hypot(p2.x - p1.x, p2.y - p1.y)
  };
}

/**
 * Pure 3D rig geometry for Mode 4 Power Winch Hoist (zero DOM / Three.js imports).
 * Separates Vertical (90°) and Incline (< 89°) rigs with zero mesh intersection
 * and exact circle-tangent cable routing.
 */
export function computePowerHoistRig3D(angleDeg = 90, pFrac = 0) {
  const yBench = -1.45;
  const baseH = 0.14;
  const yBase = yBench + baseH; // -1.31
  const pf = clamp(Number(pFrac) || 0, 0, 1);
  const isVert = Number(angleDeg) >= 89;

  if (isVert) {
    const post = { x: -1.72, y: -1.31 + 4.02 * 0.5, z: -0.46, w: 0.18, h: 4.02, d: 0.18 };
    const beam = { x: -0.32, y: 2.66, z: -0.46, w: 3.00, h: 0.18, d: 0.22 };
    const pulleyArm = { x: 1.00, y: 2.66, z: -0.22, w: 0.20, h: 0.14, d: 0.62 };
    const pulley = { x: 1.00, y: 2.24, z: 0, r: 0.26 };
    const drum = { x: -1.18, y: -0.78, z: 0, r: 0.20 };
    const motor = { x: -1.18, y: -0.78, z: -0.34, r: 0.28 };
    const driveTangent = computeExternalTangent2D(drum, pulley, 1);
    const wrapStart = driveTangent.angle;
    const wrapEnd = 0;
    const hangTop = { x: pulley.x + pulley.r, y: pulley.y };
    const cargo = { x: hangTop.x, y: -1.24 + pf * 2.55, z: 0 };
    const hookY = cargo.y + 0.44;
    const hangBottom = { x: hangTop.x, y: hookY };
    return {
      isVert: true,
      angleDeg: 90,
      angleRad: Math.PI * 0.5,
      yBench,
      baseH,
      yBase,
      post,
      beam,
      pulleyArm,
      pulley,
      drum,
      motor,
      driveTangent,
      wrapStart,
      wrapEnd,
      hangTop,
      hangBottom,
      cargo,
      hook: hangBottom
    };
  }

  const a = (clamp(Number(angleDeg) || 30, 10, 89) * Math.PI) / 180;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const T_deck = 0.14;
  const L_ramp = 3.60;
  const x0 = -2.25;
  const y0 = yBase + T_deck * cosA;
  const topX = x0 + L_ramp * cosA;
  const topY = y0 + L_ramp * sinA;
  const deckX = x0 + (L_ramp * 0.5) * cosA + (T_deck * 0.5) * sinA;
  const deckY = y0 + (L_ramp * 0.5) * sinA - (T_deck * 0.5) * cosA;

  const legAt = (s) => {
    const lx = x0 + s * cosA + T_deck * sinA;
    const yBot = Math.max(yBase + 0.06, y0 + s * sinA - T_deck * cosA);
    const h = Math.max(0.06, yBot - yBase);
    return { s, x: lx, yBottom: yBase, yTop: yBot, yCenter: yBase + h * 0.5, h };
  };
  const legs = [legAt(L_ramp * 0.50), legAt(L_ramp - 0.14)];

  const sPos = 0.58 + pf * (L_ramp - 1.25);
  const cx = x0 + sPos * cosA;
  const cy = y0 + sPos * sinA;
  const hook = {
    x: cx + 0.44 * cosA - 0.22 * sinA,
    y: cy + 0.44 * sinA + 0.22 * cosA
  };

  const rCrown = 0.18;
  const sCrown = L_ramp + 0.22;
  const nCrown = 0.04; // nCrown + rCrown === 0.22 === hookLocalY
  const crown = {
    x: x0 + sCrown * cosA - nCrown * sinA,
    y: y0 + sCrown * sinA + nCrown * cosA,
    z: 0,
    r: rCrown
  };
  const parEnd = {
    x: crown.x - crown.r * sinA,
    y: crown.y + crown.r * cosA
  };

  const drum = { x: 1.98, y: -0.78, z: 0, r: 0.20 };
  const motor = { x: 1.98, y: -0.78, z: -0.34, r: 0.28 };
  const driveTangent = computeExternalTangent2D(crown, drum, 1);
  const wrapStart = Math.PI * 0.5 + a;
  const wrapEnd = driveTangent.angle;

  return {
    isVert: false,
    angleDeg: Number(angleDeg) || 30,
    angleRad: a,
    yBench,
    baseH,
    yBase,
    T_deck,
    L_ramp,
    x0,
    y0,
    topX,
    topY,
    deck: { x: deckX, y: deckY, len: L_ramp, thick: T_deck },
    legs,
    sled: { x: cx, y: cy, z: 0, sPos },
    cargo: { x: cx, y: cy, z: 0 },
    hook,
    crown,
    parEnd,
    drum,
    motor,
    driveTangent,
    wrapStart,
    wrapEnd
  };
}

/**
 * Pure Physics Engine — Mode 2: Elastic Potential Energy & Rough Incline
 * Zero DOM / Canvas imports. Analytical exact conservation:
 *   E0 = 1/2 k x0^2 = E_k(t) + E_p(t) + E_s(t) + E_th(t)
 *
 * Coordinate s along incline (s = 0 at compressed launch, s = x0 when spring relaxed):
 *   - Height h(s) = s sin α
 *   - N = mg cos α, f_k = μ_k mg cos α
 *   - Resistance up-ramp R_up = mg(sin α + μ_k cos α)
 *   - Exact SHM on spring, exact constant-acceleration free ascent,
 *     stuck check (tan α <= μ_k), and exact slide-back + spring recompression.
 */

import { G_DEFAULT, DEG2RAD, clampNum, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=11';

export const G = G_DEFAULT;
const clamp = (v, lo, hi) => clampNum(v, lo, hi, lo);

export function solveSpringIncline(params = {}) {
  const m = Math.max(0.5, Number(params.massKg) || 2.0);
  const k = Math.max(20, Number(params.springK) || 300);
  const x0 = clamp(Number(params.springX0 ?? 0.65), 0.15, 1.2);
  const alphaDeg = clamp(Number(params.inclineDeg ?? 30), 5, 60);
  const alphaRad = alphaDeg * DEG2RAD;
  const muK = clamp(Number(params.muK ?? 0.20), 0, 0.9);

  const g = normalizeGravity(params.g, G_DEFAULT);
  const sinA = Math.sin(alphaRad);
  const cosA = Math.cos(alphaRad);
  const tanA = Math.tan(alphaRad);
  const mg = m * g;
  const mgSin = mg * sinA;
  const mgCos = mg * cosA;
  const N = mgCos;
  const fk = muK * N;
  const rUp = mgSin + fk;
  const e0 = 0.5 * k * x0 * x0;
  const omega = Math.sqrt(k / m);

  const stuckAtLaunch = k * x0 <= rUp + 1e-9;
  if (stuckAtLaunch) {
    return {
      massKg: m, springK: k, springX0: x0, inclineDeg: alphaDeg, alphaRad, muK, g,
      sinA, cosA, tanA, mg, mgSin, mgCos, N, fk, rUp, e0, omega,
      stuckAtLaunch: true, stopsOnSpring: true, leavesSpring: false,
      sMax: 0, hMax: 0, vLeave: 0, sEq: 0,
      tLeave: 0, tPeak: 0, tReturnSpring: 0, tEndCycle: 2.0,
      outcome: 'stuck-at-launch',
      slidesBack: false,
      stuckOnIncline: false,
      eThermalPeak: 0,
      epPeak: 0,
      esPeak: e0,
      sRebound: 0
    };
  }

  const sEq = x0 - rUp / k;
  const stopsOnSpring = k * x0 <= 2 * rUp + 1e-9;
  const leavesSpring = !stopsOnSpring;

  let sMax = 0;
  let vLeave = 0;
  let tLeave = 0;
  let tPeak = 0;

  if (stopsOnSpring) {
    sMax = 2 * sEq;
    tLeave = Math.PI / omega;
    tPeak = tLeave;
    vLeave = 0;
  } else {
    const arg = clamp(1 - x0 / sEq, -1, 1);
    tLeave = Math.acos(arg) / omega;
    vLeave = omega * sEq * Math.sin(omega * tLeave);
    const aUp = -rUp / m;
    const tFree = vLeave / Math.abs(aUp);
    tPeak = tLeave + tFree;
    sMax = e0 / rUp; // Exact: 1/2 k x0^2 = mg(sinα + μ_k cosα) * s_max
  }

  const hMax = sMax * sinA;
  const eThermalPeak = fk * sMax;
  const epPeak = mg * hMax;
  const esPeak = sMax < x0 ? 0.5 * k * (x0 - sMax) ** 2 : 0;

  const stuckOnIncline = leavesSpring && tanA <= muK + 1e-9;
  const slidesBack = leavesSpring && !stuckOnIncline;
  const outcome = stopsOnSpring
    ? 'stops-on-spring'
    : (stuckOnIncline ? 'stuck-on-incline' : 'slides-back');

  let tReturnSpring = tPeak;
  let tRebound = tPeak;
  let sRebound = sMax;
  let aDown = 0;
  let vHitSpring = 0;

  if (slidesBack) {
    aDown = g * (sinA - muK * cosA);
    const distDown = sMax - x0;
    const tFreeDown = Math.sqrt((2 * distDown) / Math.max(1e-9, aDown));
    tReturnSpring = tPeak + tFreeDown;
    vHitSpring = aDown * tFreeDown;

    // On-spring downward motion (compression from s = x0 -> s = sRebound)
    // E_avail = 1/2 m vHitSpring^2; friction opposes down motion so net down force = mg(sinα - μ_k cosα)
    const rDown = m * aDown;
    // Solve: 1/2 k u^2 - rDown * u = 1/2 m vHitSpring^2, where u = x0 - s >= 0
    const disc = Math.max(0, rDown * rDown + k * m * vHitSpring * vHitSpring);
    const uMax = (rDown + Math.sqrt(disc)) / k;
    sRebound = Math.max(0, x0 - uMax);
    const uCenter = rDown / k;
    const amp = Math.hypot(uCenter, vHitSpring / omega);
    const phi0 = Math.atan2(-uCenter, vHitSpring / omega);
    const tCompress = (Math.PI * 0.5 - phi0) / omega;
    tRebound = tReturnSpring + Math.max(0.05, tCompress);
  }

  const tEndCycle = slidesBack ? (tRebound + 0.35) : (tPeak + 0.85);

  return {
    massKg: m, springK: k, springX0: x0, inclineDeg: alphaDeg, alphaRad, muK, g,
    sinA, cosA, tanA, mg, mgSin, mgCos, N, fk, rUp, e0, omega,
    stuckAtLaunch: false, stopsOnSpring, leavesSpring,
    sMax, hMax, vLeave, sEq,
    tLeave, tPeak, tReturnSpring, tRebound, tEndCycle,
    aDown, vHitSpring, sRebound,
    outcome, slidesBack, stuckOnIncline,
    eThermalPeak, epPeak, esPeak
  };
}

export function evaluateSpringInclineAt(tSec = 0, params = {}) {
  const sol = solveSpringIncline(params);
  const t = clamp(Number(tSec) || 0, 0, sol.tEndCycle);

  const mk = (s, v, phase, eThermal, fs, fkVal, fkDir) => {
    const sc = Math.max(0, s);
    const h = sc * sol.sinA;
    const ep = sol.mg * h;
    const es = sc < sol.springX0 ? 0.5 * sol.springK * (sol.springX0 - sc) ** 2 : 0;
    const ek = Math.max(0, 0.5 * sol.massKg * v * v);
    return {
      solution: sol,
      tSec: t,
      sM: sc,
      hM: h,
      vMs: v,
      phase,
      springCompressionM: Math.max(0, sol.springX0 - sc),
      ekNow: ek,
      epNow: ep,
      esNow: es,
      eThermalNow: Math.max(0, eThermal),
      eTotalNow: ek + ep + es + Math.max(0, eThermal),
      eInputRef: sol.e0,
      forces: {
        N: sol.N,
        mg: sol.mg,
        mgSin: sol.mgSin,
        mgCos: sol.mgCos,
        Fs: fs,
        fk: fkVal,
        fkDir // -1 down-ramp, +1 up-ramp, 0 none
      }
    };
  };

  if (sol.stuckAtLaunch) {
    return mk(0, 0, 'stuck-at-launch', 0, sol.springK * sol.springX0, Math.max(0, sol.springK * sol.springX0 - sol.mgSin), -1);
  }

  // Stage 1: On spring moving up
  if (t <= sol.tLeave) {
    const s = sol.sEq * (1 - Math.cos(sol.omega * t));
    const v = sol.omega * sol.sEq * Math.sin(sol.omega * t);
    const fs = sol.springK * Math.max(0, sol.springX0 - s);
    return mk(s, v, 'spring-launch', sol.fk * s, fs, sol.fk, -1);
  }

  // Stage 2: Free ascent (above spring)
  if (sol.leavesSpring && t <= sol.tPeak) {
    const dt = t - sol.tLeave;
    const aUp = -sol.rUp / sol.massKg;
    const s = sol.springX0 + sol.vLeave * dt + 0.5 * aUp * dt * dt;
    const v = Math.max(0, sol.vLeave + aUp * dt);
    return mk(s, v, 'ascent', sol.fk * s, 0, sol.fk, -1);
  }

  // Stage 3a: Stops on spring or stuck on incline
  if (!sol.slidesBack) {
    const eth = sol.fk * sol.sMax;
    const fs = sol.sMax < sol.springX0 ? sol.springK * (sol.springX0 - sol.sMax) : 0;
    const fStatic = sol.stuckOnIncline ? sol.mgSin : Math.max(0, fs - sol.mgSin);
    const fkDir = sol.stuckOnIncline ? 1 : -1;
    return mk(sol.sMax, 0, sol.stuckOnIncline ? 'stuck-on-incline' : 'stopped-on-spring', eth, fs, fStatic, fkDir);
  }

  // Stage 3b: Free slide back down toward spring
  if (t <= sol.tReturnSpring) {
    const dt = t - sol.tPeak;
    const s = sol.sMax - 0.5 * sol.aDown * dt * dt;
    const v = -sol.aDown * dt;
    const eth = sol.fk * sol.sMax + sol.fk * (sol.sMax - s);
    return mk(s, v, 'slide-back', eth, 0, sol.fk, 1);
  }

  // Stage 3c: Recompressing spring on descent
  if (t <= sol.tRebound) {
    const dt = t - sol.tReturnSpring;
    const rDown = sol.massKg * sol.aDown;
    const uCenter = rDown / sol.springK;
    const amp = Math.hypot(uCenter, sol.vHitSpring / sol.omega);
    const phi0 = Math.atan2(-uCenter, sol.vHitSpring / sol.omega);
    const u = clamp(uCenter + amp * Math.sin(sol.omega * dt + phi0), 0, sol.springX0 - sol.sRebound);
    const v = -amp * sol.omega * Math.cos(sol.omega * dt + phi0);
    const s = sol.springX0 - u;
    const eth = sol.fk * sol.sMax + sol.fk * (sol.sMax - s);
    const fs = sol.springK * u;
    return mk(s, Math.min(0, v), 'recompress', eth, fs, sol.fk, 1);
  }

  // Rest at rebound compression
  const ethEnd = sol.fk * sol.sMax + sol.fk * (sol.sMax - sol.sRebound);
  const fsEnd = sol.springK * (sol.springX0 - sol.sRebound);
  return mk(sol.sRebound, 0, 'rebound-rest', ethEnd, fsEnd, sol.fk, 1);
}

export function sampleSpringInclineProfile(params = {}, steps = 60) {
  const sol = solveSpringIncline(params);
  const sEnd = Math.max(sol.springX0 * 1.1, sol.sMax);
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = (i / steps) * sEnd;
    const ep = sol.mg * s * sol.sinA;
    const es = s < sol.springX0 ? 0.5 * sol.springK * (sol.springX0 - s) ** 2 : 0;
    const eth = sol.fk * s;
    const ek = Math.max(0, sol.e0 - ep - es - eth);
    points.push({ s, ek, ep, es, eth, eTotal: ek + ep + es + eth });
  }
  return { points, sEnd, e0: sol.e0, sol };
}

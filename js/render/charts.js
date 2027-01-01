/**
 * Live Analytical Charts Panel (5 charts) for Work & Energy 3D Lab
 * Pure Canvas 2D — ZERO roundRect() calls, full numeric X/Y ticks, dual Y-axis & live markers.
 */

import { solveConstantWork } from '../core/physics-work.js?v=35';
import { evaluateSpringInclineAt, sampleSpringInclineProfile } from '../core/physics-spring-incline.js?v=35';
import { evaluateCoasterAt, sampleCoasterLoopNormals } from '../core/physics-coaster.js?v=35';
import { evaluatePowerHoistAt, samplePowerCurves } from '../core/physics-power.js?v=35';
import { renderEnergyBarsOnCanvas } from './mini-chart.js?v=35';
import { tokenizeCanvasMath, drawWeMathTokens } from '../core/math-render.js?v=35';
import { prepChartCanvas, getChartPalette } from '../../share/physics-charts-core.js?v=13';

const GROUP_TO_MODE = {
  '1A': 'mode1',
  '1B': 'mode1',
  '2A': 'mode2',
  '2B': 'mode2',
  '2': 'mode2',
  '3A': 'mode3',
  '3B': 'mode3',
  '3': 'mode3',
  '4A': 'mode4',
  '4B': 'mode4',
  '4': 'mode4'
};

function prep(id) {
  return prepChartCanvas(id, 40, 40);
}

function getPal(isDark) {
  const p = getChartPalette(isDark);
  return { ...p, text: p.ink };
}

function drawGridFrame(ctx, w, h, pad, pal, xLabel, yLabel, xTicks = [], yTicks = [], rightAxis = null) {
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal gridlines
  ctx.strokeStyle = pal.grid || 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  yTicks.forEach((tk) => {
    const gy = h - pad.b - tk.frac * ph;
    ctx.beginPath();
    ctx.moveTo(pad.l, gy);
    ctx.lineTo(w - pad.r, gy);
    ctx.stroke();
  });

  // Primary axes
  ctx.strokeStyle = pal.axis;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, h - pad.b);
  if (rightAxis) {
    ctx.moveTo(w - pad.r, pad.t);
    ctx.lineTo(w - pad.r, h - pad.b);
  }
  ctx.stroke();

  // Numeric Y ticks (left)
  ctx.fillStyle = rightAxis?.leftColor || pal.muted;
  ctx.font = '500 9.5px Sarabun, Kanit, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  yTicks.forEach((tk) => {
    const gy = h - pad.b - tk.frac * ph;
    ctx.fillText(tk.label, pad.l - 5, gy);
  });

  // Numeric Y ticks (right, optional dual axis)
  if (rightAxis) {
    ctx.fillStyle = rightAxis.rightColor || pal.muted;
    ctx.textAlign = 'left';
    rightAxis.ticks.forEach((tk) => {
      const gy = h - pad.b - tk.frac * ph;
      ctx.fillText(tk.label, w - pad.r + 5, gy);
    });
  }

  // Numeric X ticks
  ctx.fillStyle = pal.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  xTicks.forEach((tk) => {
    const gx = pad.l + tk.frac * pw;
    ctx.fillText(tk.label, gx, h - pad.b + 4);
  });

  // Axis titles
  ctx.font = '600 10px Sarabun, Kanit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = pal.muted;
  ctx.fillText(xLabel, pad.l + pw * 0.5, h - 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = rightAxis?.leftColor || pal.muted;
  ctx.fillText(yLabel, 6, 4);
  if (rightAxis) {
    ctx.textAlign = 'right';
    ctx.fillStyle = rightAxis.rightColor || pal.muted;
    ctx.fillText(rightAxis.label, w - 6, 4);
  }
  return { pw, ph };
}

export function renderLiveCharts(state = {}, isDark = true) {
  const pal = getPal(isDark);
  const effectiveMode = state.activeMode === 'charts'
    ? (GROUP_TO_MODE[state.chartsParamGroup] || 'mode1')
    : (state.activeMode || 'mode1');
  const effState = { ...state, activeMode: effectiveMode };

  // 1) 5-bar live energy chart synced to active sidebar group
  const p1 = prep('weChartConservation');
  if (p1) renderEnergyBarsOnCanvas(p1.ctx, p1.w, p1.h, effState, isDark);

  // 2) W_net vs pulling angle θ (always bound to Mode 1A F, m, μk, s)
  const p2 = prep('weChartWorkAngle');
  if (p2) {
    const { ctx, w, h } = p2;
    const pad = { l: 48, r: 16, t: 24, b: 36 };
    const muK = state.muK ?? 0.30;
    const pts = [];
    let maxW = 20;
    for (let deg = 0; deg <= 80; deg += 2) {
      const sol = solveConstantWork({ massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40, pullAngleDeg: deg, muK, initialSpeedMs: 0, distanceM: state.distanceM ?? 8, g: state.g });
      if (sol.wNet > maxW) maxW = sol.wNet;
      pts.push({ deg, w: Math.max(0, sol.wNet) });
    }
    const yMax = Math.ceil((maxW * 1.18) / 20) * 20;
    const { pw, ph } = drawGridFrame(
      ctx, w, h, pad, pal,
      'มุมดึง θ (องศา)', '',
      [{ frac: 0, label: '0°' }, { frac: 0.25, label: '20°' }, { frac: 0.5, label: '40°' }, { frac: 0.75, label: '60°' }, { frac: 1, label: '80°' }],
      [{ frac: 0, label: '0' }, { frac: 0.5, label: `${Math.round(yMax * 0.5)}` }, { frac: 1, label: `${Math.round(yMax)}` }]
    );
    drawWeMathTokens(ctx, tokenizeCanvasMath('Wnet (J)'), 6, 9.5, pal.muted, 10, '600', 'Sarabun, Kanit, sans-serif', 'left', null);

    // Optimal angle vertical dashed reference line θ_opt = arctan(μ_k)
    const thetaOptDeg = Math.atan(Math.max(0, muK)) * (180 / Math.PI);
    const xOpt = pad.l + (Math.min(80, thetaOptDeg) / 80) * pw;
    ctx.save();
    ctx.strokeStyle = isDark ? '#34d399' : '#047857';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(xOpt, pad.t);
    ctx.lineTo(xOpt, h - pad.b);
    ctx.stroke();
    ctx.restore();
    const drawChartNote = (txt, x, y, color, align) => {
      drawWeMathTokens(
        ctx,
        tokenizeCanvasMath(txt),
        x, y + 6,
        color,
        9.5, '600', 'Sarabun, Kanit, sans-serif',
        align,
        { color: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)', width: 3.2 }
      );
    };
    drawChartNote(`θopt = ${thetaOptDeg.toFixed(1)}°`, xOpt + (thetaOptDeg > 52 ? -4 : 4), pad.t + 2, isDark ? '#34d399' : '#047857', thetaOptDeg > 52 ? 'right' : 'left');

    // Liftoff threshold regime shading & vertical dashed line (F sinθ >= mg)
    const baseSol = solveConstantWork({ massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40, pullAngleDeg: 0, muK, initialSpeedMs: 0, distanceM: state.distanceM ?? 8, g: state.g });
    const thetaLiftDeg = baseSol.liftoffAngleDeg;
    const liftColor = isDark ? '#fbbf24' : '#b45309';
    if (thetaLiftDeg !== null && thetaLiftDeg <= 80) {
      const xLift = pad.l + (thetaLiftDeg / 80) * pw;
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(251, 191, 36, 0.10)' : 'rgba(217, 119, 6, 0.08)';
      ctx.fillRect(xLift, pad.t, w - pad.r - xLift, ph);
      ctx.strokeStyle = liftColor;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(xLift, pad.t);
      ctx.lineTo(xLift, h - pad.b);
      ctx.stroke();
      ctx.restore();
      const liftAlign = thetaLiftDeg > 45 ? 'right' : 'left';
      drawChartNote(`ลอยตัว θ ≥ ${thetaLiftDeg.toFixed(1)}°`, xLift + (liftAlign === 'right' ? -4 : 4), pad.t + 16, liftColor, liftAlign);
    }

    const toPtX = (deg) => pad.l + (deg / 80) * pw;
    const toPtY = (wv) => h - pad.b - (wv / yMax) * ph;
    if (thetaLiftDeg !== null && thetaLiftDeg <= 80) {
      const groundPts = pts.filter((p) => p.deg < thetaLiftDeg);
      const liftSol = solveConstantWork({ massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40, pullAngleDeg: thetaLiftDeg, muK, initialSpeedMs: 0, distanceM: state.distanceM ?? 8, g: state.g });
      const bPt = { deg: thetaLiftDeg, w: Math.max(0, liftSol.wNet) };
      const liftedPts = pts.filter((p) => p.deg > thetaLiftDeg);

      if (groundPts.length) {
        ctx.strokeStyle = isDark ? '#fb923c' : '#c2410c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        [...groundPts, bPt].forEach((p, i) => {
          const x = toPtX(p.deg);
          const y = toPtY(p.w);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      ctx.save();
      ctx.strokeStyle = liftColor;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      [bPt, ...liftedPts].forEach((p, i) => {
        const x = toPtX(p.deg);
        const y = toPtY(p.w);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.strokeStyle = isDark ? '#fb923c' : '#c2410c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = toPtX(p.deg);
        const y = toPtY(p.w);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    const curSol = solveConstantWork({ massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40, pullAngleDeg: state.pullAngleDeg ?? 30, muK, initialSpeedMs: 0, distanceM: state.distanceM ?? 8, g: state.g });
    const cx = pad.l + ((state.pullAngleDeg ?? 30) / 80) * pw;
    const cy = h - pad.b - (Math.max(0, curSol.wNet) / yMax) * ph;
    ctx.fillStyle = isDark ? '#38bdf8' : '#0369a1';
    ctx.beginPath(); ctx.arc(cx, cy, 4.8, 0, Math.PI * 2); ctx.fill();
  }

  // 3) Spring-incline energy transformation vs s
  const p3 = prep('weChartSpringIncline');
  if (p3) {
    const { ctx, w, h } = p3;
    const pad = { l: 48, r: 16, t: 24, b: 36 };
    const spArgs = { massKg: state.massKg2 ?? 2, springK: state.springK ?? 300, springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20, g: state.g };
    const prof = sampleSpringInclineProfile(spArgs, 60);
    const eMax = Math.max(10, Math.ceil((prof.e0 * 1.18) / 10) * 10);
    const sMax = Math.max(0.5, prof.sEnd);
    const { pw, ph } = drawGridFrame(
      ctx, w, h, pad, pal,
      'ระยะตามพื้นเอียง s (m)', 'พลังงาน E (J)',
      [{ frac: 0, label: '0' }, { frac: 0.5, label: (sMax * 0.5).toFixed(1) }, { frac: 1, label: sMax.toFixed(1) }],
      [{ frac: 0, label: '0' }, { frac: 0.5, label: `${Math.round(eMax * 0.5)}` }, { frac: 1, label: `${Math.round(eMax)}` }]
    );

    const drawLine = (key, color, dash = []) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash);
      ctx.beginPath();
      prof.points.forEach((p, i) => {
        const x = pad.l + (p.s / sMax) * pw;
        const y = h - pad.b - (p[key] / eMax) * ph;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.restore();
    };
    drawLine('eTotal', pal.axis, [5, 4]);
    drawWeMathTokens(ctx, tokenizeCanvasMath(`Etotal = ${prof.e0.toFixed(1)} J`), w - pad.r - 2, h - pad.b - (prof.e0 / eMax) * ph - 8, pal.muted, 9.5, '600', 'Sarabun, Kanit, sans-serif', 'right', null);

    drawLine('es', isDark ? '#38bdf8' : '#0369a1');
    drawLine('ep', isDark ? '#34d399' : '#047857');
    drawLine('ek', isDark ? '#fbbf24' : '#b45309');
    drawLine('eth', isDark ? '#fb923c' : '#c2410c');

    // Live position marker dot at current simTime2
    const ev2 = evaluateSpringInclineAt(state.simTime2 ?? 0, spArgs);
    const sx = pad.l + Math.min(1, Math.max(0, ev2.sNow / sMax)) * pw;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(sx, pad.t); ctx.lineTo(sx, h - pad.b); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(sx, h - pad.b - (ev2.ekNow / eMax) * ph, 4.4, 0, Math.PI * 2); ctx.fill();
  }

  // 4) Coaster N(θ)/mg vs angle around loop
  const p4 = prep('weChartCoaster');
  if (p4) {
    const { ctx, w, h } = p4;
    const pad = { l: 48, r: 16, t: 24, b: 36 };
    const cArgs = { radiusM: state.coasterR ?? 2, hRatio: state.coasterHRatio ?? 2.5, massKg: state.coasterMassKg ?? 2, muK: state.coasterMuK ?? 0, g: state.g };
    const cur = sampleCoasterLoopNormals(cArgs, 72);
    const crit = sampleCoasterLoopNormals({ ...cArgs, hRatio: 2.5, muK: 0 }, 72);
    const minN = Math.floor(Math.min(-1.0, ...cur.points.map((p) => p.nRatio)) - 0.3);
    const maxN = Math.ceil(Math.max(6.5, ...cur.points.map((p) => p.nRatio)) + 0.5);
    const toY = (v) => h - pad.b - ((v - minN) / (maxN - minN)) * (h - pad.t - pad.b);
    const { pw } = drawGridFrame(
      ctx, w, h, pad, pal,
      'มุมรอบห่วง θ (0°–360°)', 'N / mg',
      [{ frac: 0, label: '0°' }, { frac: 0.25, label: '90°' }, { frac: 0.5, label: '180°' }, { frac: 0.75, label: '270°' }, { frac: 1, label: '360°' }],
      [{ frac: (0 - minN) / (maxN - minN), label: '0' }, { frac: (3 - minN) / (maxN - minN), label: '3' }, { frac: (6 - minN) / (maxN - minN), label: '6' }]
    );

    // N = 0 detachment threshold
    ctx.save(); ctx.strokeStyle = 'rgba(248,113,113,0.75)'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(pad.l, toY(0)); ctx.lineTo(w - pad.r, toY(0)); ctx.stroke(); ctx.restore();

    // Active curve FIRST
    ctx.strokeStyle = isDark ? '#c084fc' : '#7c3aed';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    cur.points.forEach((p, i) => {
      const x = pad.l + (p.deg / 360) * pw;
      if (i === 0) ctx.moveTo(x, toY(p.nRatio)); else ctx.lineTo(x, toY(p.nRatio));
    });
    ctx.stroke();

    // Reference h0 = 2.5R curve drawn ON TOP with bright dashed stroke so it is never hidden when h0 = 2.5R!
    ctx.save();
    ctx.strokeStyle = isDark ? '#34d399' : '#047857';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    crit.points.forEach((p, i) => {
      const x = pad.l + (p.deg / 360) * pw;
      if (i === 0) ctx.moveTo(x, toY(p.nRatio)); else ctx.lineTo(x, toY(p.nRatio));
    });
    ctx.stroke();
    ctx.restore();
    drawWeMathTokens(ctx, tokenizeCanvasMath('เกณฑ์ไร้ความเสียดทาน (h0 = 2.5R, μk = 0)'), w - pad.r - 2, pad.t + 7, isDark ? '#34d399' : '#047857', 9.5, '600', 'Sarabun, Kanit, sans-serif', 'right', null);

    // Live loop angle marker dot
    const ev3 = evaluateCoasterAt(state.simTime3 ?? 0, cArgs);
    if (ev3.onLoop && Number.isFinite(ev3.loopDeg)) {
      const lx = pad.l + ((ev3.loopDeg % 360) / 360) * pw;
      const ly = toY(ev3.nRatio);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(lx, ly, 4.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 5) Power P(t) & terminal velocity v(t) with DUAL Y-axes
  const p5 = prep('weChartPower');
  if (p5) {
    const { ctx, w, h } = p5;
    const pad = { l: 48, r: 46, t: 24, b: 36 };
    const hArgs = { massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500, motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0, g: state.g };
    const { points, sol } = samplePowerCurves(hArgs, 64);
    const tMax = Math.max(1, sol.tTotal);
    const pMax = Math.max(100, Math.ceil((sol.pInputMaxW * 1.15) / 200) * 200);
    const vMax = Math.max(0.5, Math.ceil(sol.vMax * 1.25 * 2) / 2);
    const pColor = isDark ? '#fb923c' : '#ea580c';
    const vColor = isDark ? '#34d399' : '#047857';

    const { pw, ph } = drawGridFrame(
      ctx, w, h, pad, pal,
      `เวลา t (s)`, 'P (W)',
      [{ frac: 0, label: '0' }, { frac: 0.5, label: (tMax * 0.5).toFixed(1) }, { frac: 1, label: tMax.toFixed(1) }],
      [{ frac: 0, label: '0' }, { frac: 0.5, label: `${Math.round(pMax * 0.5)}` }, { frac: 1, label: `${Math.round(pMax)}` }],
      {
        label: 'v (m/s)',
        leftColor: pColor,
        rightColor: vColor,
        ticks: [{ frac: 0, label: '0' }, { frac: 0.5, label: (vMax * 0.5).toFixed(1) }, { frac: 1, label: vMax.toFixed(1) }]
      }
    );

    ctx.strokeStyle = pColor; ctx.lineWidth = 2.1;
    ctx.beginPath();
    points.forEach((pt, i) => {
      const x = pad.l + (pt.t / tMax) * pw;
      const y = h - pad.b - (pt.pOut / pMax) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = vColor; ctx.lineWidth = 2.1;
    ctx.beginPath();
    points.forEach((pt, i) => {
      const x = pad.l + (pt.t / tMax) * pw;
      const y = h - pad.b - (pt.v / vMax) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Live markers at current simTime4
    const ev4 = evaluatePowerHoistAt(state.simTime4 ?? 0, hArgs);
    const tx = pad.l + Math.min(1, Math.max(0, (state.simTime4 ?? 0) / tMax)) * pw;
    ctx.fillStyle = pColor;
    ctx.beginPath(); ctx.arc(tx, h - pad.b - (ev4.pOutW / pMax) * ph, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = vColor;
    ctx.beginPath(); ctx.arc(tx, h - pad.b - (ev4.vMs / vMax) * ph, 4.4, 0, Math.PI * 2); ctx.fill();
  }
}
